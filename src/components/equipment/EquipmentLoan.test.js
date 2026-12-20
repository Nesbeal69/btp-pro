import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let EquipmentTab;
let UnitRow;
let model;
let describeEvent;
let translations;
let UnitSheet;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: EquipmentTab, UnitRow } = await server.ssrLoadModule('/src/components/equipment/EquipmentTab.jsx'));
  model = await server.ssrLoadModule('/src/components/equipment/equipmentModel.js');
  ({ describeEvent } = await server.ssrLoadModule('/src/components/equipment/equipmentDisplay.js'));
  ({ translations } = await server.ssrLoadModule('/src/i18n/translations.js'));
  ({ UnitSheet } = await server.ssrLoadModule('/src/components/equipment/EquipmentSheets.jsx'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const loan = { active: true, fromProjectCode: 'CHT-A', toProjectCode: 'CHT-B', toUid: 'bor', dueAt: '2026-12-31' };
const tool = (id, extra = {}) => ({
  firestoreId: id, id: id.toUpperCase(), projectCode: 'CHT-A', brand: 'Marque', name: 'Perforateur',
  teamId: null, assignedUid: null, assignedTo: 'Dépôt Central', condition: 'ok', notes: [], ...extra,
});
const manager = { canManageAll: true, isAdmin: true, isTeamLead: false, teamId: null, uid: 'mgr', lendTargets: [{ code: 'CHT-B', name: 'Chantier B' }], projectName: code => (code === 'CHT-B' ? 'Chantier B' : code) };
const worker = { canManageAll: false, isAdmin: false, isTeamLead: false, teamId: null, uid: 'bor' };
const render = (context, tools, loanedIn = []) => renderToStaticMarkup(React.createElement(EquipmentTab, {
  t, locale: 'fr-FR', tools, models: [], members: [], assignees: [], teams: [], context, actions: {}, loanedIn,
}));
const unit = data => model.describeTool(data, model.buildDirectory({}));
const permissions = (data, context) => ({
  assign: model.canAssignTool(data, context), report: model.canReportTool(data, context), edit: model.canEditTool(data, context),
  note: false, lend: model.canLendTool(data, context), lendNoTarget: model.lendWithoutTarget(data, context), loanReturn: model.canReturnLoan(data, context),
});
const row = (data, context) => renderToStaticMarkup(React.createElement(UnitRow, {
  t, locale: 'fr-FR', unit: data, selectable: false, selected: false, onToggle() {}, onAction() {},
  permissions: permissions(data, context), projectName: manager.projectName,
}));
const q = text => text.replace(/"/g, '&quot;');

test('modèle : un outil en prêt est verrouillé côté navigateur, prêt et retour réservés au gestionnaire', () => {
  const free = unit(tool('free'));
  const lent = unit(tool('lent', { loan }));
  const returned = unit(tool('back', { loan: { ...loan, active: false } }));
  assert.equal(free.loan, null);
  assert.deepEqual(lent.loan, loan);
  assert.equal(returned.loan, null, 'un prêt clos ne verrouille plus');
  for (const check of [model.canAssignTool, model.canReportTool, model.canEditTool]) {
    assert.equal(check(lent, manager), false);
    assert.equal(check(free, manager), true);
  }
  assert.equal(model.canLendTool(free, manager), true);
  assert.equal(model.canLendTool(lent, manager), false);
  assert.equal(model.canLendTool(free, { ...manager, lendTargets: [] }), false, 'aucun autre chantier de l\'entreprise');
  assert.equal(model.canLendTool(free, worker), false);
  assert.equal(model.canReturnLoan(lent, manager), true);
  assert.equal(model.canReturnLoan(lent, worker), false, 'l\'emprunteur ne confirme pas seul le retour');
  assert.equal(model.canReturnLoan(free, manager), false);
  assert.equal(model.loanOverdue(loan, '2027-01-01'), true);
  assert.equal(model.loanOverdue(loan, '2026-12-31'), false);
  assert.equal(model.loanOverdue({ ...loan, dueAt: null }, '2027-01-01'), false);
});

test('onglet (chantier d\'origine) : badge « Prêté à », retour de prêt, ni attribution ni signalement', () => {
  const lent = row(unit(tool('lent', { loan })), manager);
  assert.match(lent, /data-loan="out"/);
  assert.ok(lent.includes(q('tools.loan.badgeOut:{"project":"Chantier B"}')));
  assert.match(lent, /tools\.loan\.returnLoan/);
  for (const hidden of ['tools.loan.lend<', 'tools.actions.assign', 'tools.actions.report']) assert.ok(!lent.includes(hidden), hidden);
  const free = row(unit(tool('free')), manager);
  assert.match(free, /tools\.loan\.lend</);
  assert.doesNotMatch(free, /tools\.loan\.returnLoan|data-loan=/);
  // Groupe replié : le compteur « prêté(s) » signale le prêt sans ouvrir le groupe.
  assert.match(render(manager, [tool('lent', { loan }), tool('free')]), /tools\.loan\.counter/);
  assert.doesNotMatch(render(manager, [tool('free')]), /tools\.loan\.counter/);
});

test('onglet (chantier emprunteur) : section « Prêtés à ce chantier », retour pour le gestionnaire seulement', () => {
  const managerHtml = render(manager, [], [tool('lent', { loan })]);
  assert.match(managerHtml, /data-loaned-in="lent"/);
  assert.ok(managerHtml.includes(q('tools.loan.section:{"count":1}')));
  assert.match(managerHtml, /data-loan="in"/);
  assert.match(managerHtml, /tools\.loan\.returnLoan/);
  const borrowerHtml = render(worker, [], [tool('lent', { loan })]);
  assert.match(borrowerHtml, /data-loaned-in="lent"/);
  assert.doesNotMatch(borrowerHtml, /tools\.loan\.returnLoan/);
  assert.doesNotMatch(render(manager, [tool('free')]), /data-loaned-in/);
});

test('historique et traductions du prêt en FR / EN / PT / RO', () => {
  assert.equal(describeEvent(t, { type: 'loan', from: 'CHT-A', to: 'CHT-B' }), 'tools.event.loan:{"from":"CHT-A","to":"CHT-B"}');
  assert.equal(describeEvent(t, { type: 'loanReturn', from: 'CHT-B', to: 'CHT-A' }), 'tools.event.loanReturn:{"from":"CHT-B","to":"CHT-A"}');
  const leaves = (node, prefix = '') => Object.entries(node).flatMap(([key, value]) => (
    value && typeof value === 'object' ? leaves(value, `${prefix}${key}.`) : [`${prefix}${key}`]
  ));
  const reference = leaves(translations.fr.tools.loan).sort();
  for (const language of ['en', 'pt', 'ro']) {
    assert.deepEqual(leaves(translations[language].tools.loan).sort(), reference, language);
    for (const key of ['loan', 'loanReturn']) assert.ok(translations[language].tools.event[key], `${language}: event.${key}`);
  }
});

test('prêt sans autre chantier de l’entreprise : « Prêter » grisé et expliqué (ligne et fiche), rien pour le compagnon', () => {
  const alone = { ...manager, lendTargets: [] };
  const free = unit(tool('solo'));
  assert.equal(model.canLendTool(free, alone), false);
  assert.equal(model.lendWithoutTarget(free, alone), true);
  assert.equal(model.lendWithoutTarget(free, manager), false, 'un chantier cible : bouton actif');
  assert.equal(model.lendWithoutTarget(free, worker), false);
  assert.equal(model.lendWithoutTarget(unit(tool('lent', { loan })), alone), false, 'déjà en prêt : retour seulement');

  const html = row(free, alone);
  assert.match(html, /<button[^>]*disabled=""[^>]*data-lend-disabled[^>]*title="tools.loan.noTarget"/);
  assert.doesNotMatch(row(free, manager), /data-lend-disabled/);
  assert.doesNotMatch(row(free, worker), /tools.loan.lend/);

  const sheet = context => renderToStaticMarkup(React.createElement(UnitSheet, {
    t, locale: 'fr-FR', unit: free, permissions: permissions(free, context), onClose() {}, onAction() {}, onAddNote() {},
  }));
  assert.match(sheet(alone), /data-lend-hint[^>]*>tools.loan.noTarget/);
  assert.match(sheet(manager), /tools.loan.lend/);
  assert.doesNotMatch(sheet(manager), /data-lend-hint/);
  for (const language of ['fr', 'en', 'pt', 'ro']) assert.ok(translations[language].tools.loan.noTarget, language);
});
