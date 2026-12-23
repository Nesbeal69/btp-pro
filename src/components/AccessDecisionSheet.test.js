import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { EMPTY_DECISION, accessErrorKey, administeredProjects, decisionErrors, decisionPayload, missionBadge } from '../utils/accessDecision.js';

let server;
let mod;
let CompanyProjectPage;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  mod = await server.ssrLoadModule('/src/components/AccessDecisionSheet.jsx');
  ({ default: CompanyProjectPage } = await server.ssrLoadModule('/src/components/CompanyProjectPage.jsx'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const projects = [{ code: 'CHT-BBBBBB', name: 'Second chantier' }];

test('décision : salarié par défaut, autres chantiers proposés, pas de date de fin', () => {
  const html = renderToStaticMarkup(React.createElement(mod.AccessDecisionFields, { t, value: EMPTY_DECISION, onChange() {}, projects }));
  for (const type of ['permanent', 'interim', 'external']) assert.match(html, new RegExp(`access.type.${type}`));
  assert.match(html, /checked="" value="permanent"/);
  assert.match(html, /access.extraProjects/);
  assert.match(html, /Second chantier/);
  assert.doesNotMatch(html, /type="date"/);
});

test('décision : mission → date de fin obligatoire, pas d\'autres chantiers', () => {
  const value = { type: 'interim', endAt: '', extraProjectCodes: [] };
  const html = renderToStaticMarkup(React.createElement(mod.AccessDecisionFields, { t, value, onChange() {}, projects, showErrors: true }));
  assert.match(html, /type="date"/);
  assert.match(html, /access.endAtRequired/);
  assert.doesNotMatch(html, /access.extraProjects/);
});

test('décision : rôle et équipe, équipe obligatoire pour un chef, options grisées avec leur motif', () => {
  const roles = [
    { terrainRole: 'compagnon', label: 'companion' },
    { terrainRole: 'chef_equipe', label: 'lead', needsTeam: true, disabled: true },
    { terrainRole: 'bureau_coordination', label: 'office', proOnly: true, disabled: true },
  ];
  const teams = [{ firestoreId: 'team-a', name: 'Gros œuvre' }];
  const render = value => renderToStaticMarkup(React.createElement(mod.AccessDecisionFields, {
    t, value: { ...EMPTY_DECISION, ...value }, onChange() {}, roles, teams, showErrors: true,
  }));
  const lead = render({ terrainRole: 'chef_equipe' });
  assert.match(lead, /Gros œuvre/);
  assert.match(lead, /access.teamRequired/);
  assert.match(lead, /disabled=""[^>]*>lead · access.needsTeam/);
  assert.match(lead, /disabled=""[^>]*>office · billing.proOnly/);
  assert.doesNotMatch(render({ terrainRole: 'compagnon' }), /access.teamRequired/);
  assert.doesNotMatch(render({ terrainRole: 'bureau_coordination' }), /access-team/);
});

test('fenêtre de décision : origine, date, trois issues (salarié, mission, refus)', () => {
  const html = renderToStaticMarkup(React.createElement(mod.default, {
    t, request: { name: 'Compte Fictif', projectCode: 'CHT-AAAAAA', requestedAt: '2026-03-02' }, projects,
    onConfirm() {}, onReject() {}, onClose() {},
  }));
  assert.match(html, /CHT-AAAAAA/);
  assert.match(html, /2026-03-02/);
  assert.match(html, /access.reject/);
  assert.match(html, /access.confirmEmployee/);
});

test('mission : ajout / transfert, clôture, passage salarié ; sans autre chantier → message', () => {
  const member = { name: 'Compte Fictif', type: 'interim', endAt: '2026-04-30' };
  const html = renderToStaticMarkup(React.createElement(mod.MissionSheet, { t, member, projects, onAssign() {}, onEnd() {}, onPromote() {}, onClose() {} }));
  for (const key of ['access.mode.add', 'access.mode.transfer', 'access.endMission', 'access.promote']) assert.match(html, new RegExp(key));
  const empty = renderToStaticMarkup(React.createElement(mod.MissionSheet, { t, member, projects: [], onAssign() {}, onEnd() {}, onPromote() {}, onClose() {} }));
  assert.match(empty, /access.noOtherProject/);
});

test('intérim d\'office : interrupteur désactivé par défaut dans le projet actif', () => {
  const base = {
    t, company: { name: 'Démo' }, canEditCompany: true, onSaveCompany() {}, canEditProject: true, onEditProject() {},
    projects: [], onSwitchProject() {}, onCreateChantier() {}, onUpgrade() {}, onNotify() {}, onChangeEntryPolicy() {},
    plan: { id: 'pro', used: 1, limit: null, locked: false, canCreate: true },
  };
  const off = renderToStaticMarkup(React.createElement(CompanyProjectPage, { ...base, project: { code: 'CUR', name: 'Test' } }));
  assert.match(off, /role="switch" aria-checked="false"/);
  assert.match(off, /access.autoInterim.off/);
  const on = renderToStaticMarkup(React.createElement(CompanyProjectPage, { ...base, project: { code: 'CUR', name: 'Test', autoInterim: true } }));
  assert.match(on, /aria-checked="true"/);
  const readOnly = renderToStaticMarkup(React.createElement(CompanyProjectPage, { ...base, canEditProject: false, project: { code: 'CUR', name: 'Test' } }));
  assert.doesNotMatch(readOnly, /role="switch"/);
});

test('charge utile envoyée au serveur', () => {
  assert.deepEqual(decisionPayload('m1'), { membershipId: 'm1', type: 'permanent', terrainRole: 'compagnon' });
  assert.deepEqual(decisionPayload('m1', { type: 'permanent', endAt: '', extraProjectCodes: ['cht-bbbbbb'] }),
    { membershipId: 'm1', type: 'permanent', terrainRole: 'compagnon', extraProjectCodes: ['CHT-BBBBBB'] });
  assert.deepEqual(decisionPayload('m1', { type: 'interim', endAt: '2026-04-30', extraProjectCodes: [] }, { role: 'Compagnon' }),
    { membershipId: 'm1', type: 'interim', terrainRole: 'compagnon', endAt: '2026-04-30', profile: { role: 'Compagnon' } });
  // Rôle et équipe choisis transmis ; pas d'équipe pour la direction ou le bureau.
  assert.deepEqual(decisionPayload('m1', { ...EMPTY_DECISION, terrainRole: 'chef_equipe', teamId: 'team-a' }),
    { membershipId: 'm1', type: 'permanent', terrainRole: 'chef_equipe', teamId: 'team-a' });
  assert.deepEqual(decisionPayload('m1', { ...EMPTY_DECISION, terrainRole: 'bureau_coordination', teamId: 'team-a' }),
    { membershipId: 'm1', type: 'permanent', terrainRole: 'bureau_coordination' });
  assert.deepEqual(decisionErrors({ ...EMPTY_DECISION, terrainRole: 'chef_equipe' }), ['teamId:required']);
  assert.equal(accessErrorKey({ details: { reason: 'last-admin' } }, 'x'), 'access.error.lastAdmin');
  assert.equal(accessErrorKey(new Error('réseau'), 'x'), 'x');
  assert.deepEqual(decisionErrors({ type: 'interim', endAt: '', extraProjectCodes: [] }), ['endAt:required']);
});

test('chantiers cibles : actifs, administrés, hors chantier courant ; étiquette de mission', () => {
  const mine = [
    { projectCode: 'CUR', status: 'approved', chantierRole: 'admin' },
    { projectCode: 'B', status: 'approved', chantierRole: 'admin' },
    { projectCode: 'C', status: 'approved', chantierRole: 'member' },
    { projectCode: 'D', status: 'approved', chantierRole: 'admin' },
    { projectCode: 'E', status: 'approved', chantierRole: 'member', terrainRole: 'direction_chantier' },
  ];
  const list = [{ code: 'CUR' }, { code: 'B', name: 'Beta' }, { code: 'C' }, { code: 'D', status: 'archived' }, { code: 'E', name: 'Alpha' }];
  assert.deepEqual(administeredProjects(list, mine, 'cur'), [{ code: 'E', name: 'Alpha' }, { code: 'B', name: 'Beta' }]);
  assert.equal(missionBadge({ status: 'approved', chantierRole: 'member' }), null);
  assert.deepEqual(missionBadge({ status: 'approved', assignmentType: 'interim', endAt: '2026-03-01' }, '2026-03-02'),
    { type: 'interim', endAt: '2026-03-01', overdue: true });
});
