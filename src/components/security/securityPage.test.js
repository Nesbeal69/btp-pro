import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { securityTalkIdsToWatch } from '../../utils/securityTalks.js';

let server;
let AccessRightFields;
let SecurityPage;
let SecurityTalkCreateSheet;
before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  ({ default: SecurityPage } = await server.ssrLoadModule('/src/components/security/SecurityPage.jsx'));
  ({ default: SecurityTalkCreateSheet } = await server.ssrLoadModule('/src/components/security/SecurityTalkCreateSheet.jsx'));
  ({ AccessRightFields } = await server.ssrLoadModule('/src/components/access/MemberRights.jsx'));
});
after(async () => { await server?.close(); });

const t = (key, params) => (params ? `${key}:${Object.values(params).join()}` : key);
const talk = { firestoreId: 'c1', title: 'Port du casque', summary: 'Zone B', meetingDate: '2026-12-26', projectCode: 'SITE', shareScope: 'all', teamId: null, authorName: 'Ana', attendees: [{ uid: 'u', name: 'Bob' }] };
const render = (props, Component = SecurityPage) => renderToStaticMarkup(React.createElement(Component, {
  t, dateLocale: 'fr-FR', myProjectCode: 'SITE', authUserUid: 'u', currentUser: { name: 'Bob' }, reportFirebaseError() {},
  projectRoster: [
    { uid: 'u', name: 'Bob', isFieldWorker: true, membershipStatus: 'approved', membershipId: 'u_SITE' },
    { uid: 'x', name: 'Refusé', isFieldWorker: true, membershipStatus: 'rejected', membershipId: 'x_SITE' },
  ],
  securityTalks: [talk], securityTalksLoading: false, securityTalksError: '', securitySignaturesByTalkId: {},
  securitySignatureContext: { uid: 'u', projectCode: 'SITE', hasProjectAccess: true }, securityTalkTeamOptions: [],
  securityTalkScope: { shareScope: 'all', teamId: '' }, canPublishSecurityToProject: true, securityTalkFilter: 'all', setSecurityTalkFilter() {},
  securityTalkTeamFilter: 'all', setSecurityTalkTeamFilter() {}, setSecurityTalkForm() {},
  securityTalkForm: { title: 'Brouillon', meetingDate: '2026-12-26', summary: '', shareScope: 'all', teamId: '', attendeeUids: ['u'] }, ...props,
}));

test('onglet Sécurité : causerie, signature à faire et bouton de création (formulaire fermé par défaut)', () => {
  const html = render();
  assert.match(html, /Port du casque/);
  assert.match(html, /security\.sign</);
  assert.match(html, /security\.create</);
  assert.doesNotMatch(html, /<form/);
  const signed = render({ securitySignaturesByTalkId: { c1: [{ firestoreId: 'u', signerUid: 'u', signerName: 'Bob', signatureData: 'data:image/png;base64,AA==' }] } });
  assert.match(signed, /security\.signatureSigned/);
  assert.doesNotMatch(signed, /security\.sign</);
  assert.match(render({ securityTalks: [], securityTalksLoading: true }), /security\.loading/);
});

test('fenêtre « Nouvelle causerie » : brouillon gardé, participants validés seulement, envoi relié au formulaire', () => {
  const securityTalkForm = { title: 'Brouillon', meetingDate: '2026-12-26', summary: '', shareScope: 'all', teamId: '', attendeeUids: ['u', 'x'] };
  const html = render({ onClose() {}, securityTalkForm }, SecurityTalkCreateSheet);
  assert.match(html, /role="combobox"/);
  assert.match(html, /common\.removePerson:Bob/);
  assert.match(html, /role="dialog"/);
  assert.match(html, /value="Brouillon"/);
  assert.match(html, />Bob</);
  assert.doesNotMatch(html, /Refusé/);
  assert.match(html, /<form id="security-talk-form"/);
  assert.match(html, /form="security-talk-form"/);
});

test('signatures : une causerie en cours d’envoi n’est écoutée qu’après confirmation du serveur', () => {
  const talks = [{ firestoreId: 'b' }, { firestoreId: 'neuve', pendingWrite: true }, { firestoreId: 'a', pendingWrite: false }];
  assert.deepEqual(securityTalkIdsToWatch(talks), ['a', 'b']);
});

test('P3-14 : la case Pointage n’est pas proposée à un membre du bureau', () => {
  const rights = props => renderToStaticMarkup(React.createElement(AccessRightFields, { t, value: { canViewPointage: true }, onPatch() {}, ...props }));
  assert.match(rights({}), /nav\.attendance/);
  assert.doesNotMatch(rights({ office: true }), /nav\.attendance/);
  assert.match(rights({ office: true }), /nav\.planning/);
});
