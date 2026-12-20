import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let company;
let CompanyToolRow;
let EquipmentModeGate;
let rememberEquipmentSetup;
let translations;
let settings;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  company = await server.ssrLoadModule('/src/components/equipment/companyEquipment.js');
  ({ CompanyToolRow } = await server.ssrLoadModule('/src/components/equipment/CompanyEquipmentView.jsx'));
  ({ default: EquipmentModeGate } = await server.ssrLoadModule('/src/components/equipment/EquipmentModeGate.jsx'));
  ({ rememberEquipmentSetup } = await server.ssrLoadModule('/src/components/equipment/equipmentMode.js'));
  ({ translations } = await server.ssrLoadModule('/src/i18n/translations.js'));
  settings = await server.ssrLoadModule('/src/components/equipment/EquipmentSettings.jsx');
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const setup = extra => ({ companyId: 'co-x', canManageCompany: false, heldCompanyIds: [], effectiveMode: 'assignee', mode: 'assignee', ...extra });
const tool = (id, extra = {}) => ({ firestoreId: id, id: id.toUpperCase(), brand: 'Marque', name: 'Outil', companyId: 'co-x', projectCode: 'CHT-A', condition: 'ok', ...extra });
const tools = [
  tool('held-w1', { assignedUid: 'w1', assignedTo: 'W Un', teamId: 't1', teamProjectCode: 'CHT-A' }),
  tool('held-w2', { assignedUid: 'w2', assignedTo: 'W Deux', teamId: 't2', teamProjectCode: 'CHT-B', projectCode: 'CHT-B' }),
  tool('held-gone', { assignedUid: 'gone', assignedTo: 'Ex Intérim' }),
  tool('depot', { projectCode: 'DEPOT-co-x', locationType: 'depot', assignedUid: null }),
  tool('lent', { assignedUid: null, loan: { active: true, toUid: 'w1', toProjectCode: 'CHT-B', fromProjectCode: 'CHT-A' } }),
  tool('archived', { assignedUid: 'w1', archivedAt: '2026-12-01' }),
];

test('requêtes : exactement les branches des règles (gestionnaire, chef d\'équipe, détenteur)', () => {
  assert.deepEqual(company.companyQuerySpecs({ setup: setup({ canManageCompany: true }), uid: 'mgr' }), [
    [['companyId', '==', 'co-x']],
    [['loan.toUid', '==', 'mgr'], ['loan.active', '==', true]],
  ]);
  assert.deepEqual(company.companyQuerySpecs({ setup: setup({ heldCompanyIds: ['co-x', 'co-y'] }), uid: 'w1' }), [
    [['companyId', '==', 'co-x'], ['assignedUid', '==', 'w1']],
    [['companyId', '==', 'co-y'], ['assignedUid', '==', 'w1']],
    [['loan.toUid', '==', 'w1'], ['loan.active', '==', true]],
  ]);
  const lead = company.companyQuerySpecs({ setup: setup(), uid: 'lead', teamLead: { projectCode: 'CHT-A', teamId: 't1' } });
  assert.deepEqual(lead.slice(-2), [
    [['companyId', '==', 'co-x'], ['teamProjectCode', '==', 'CHT-A'], ['teamId', '==', 't1']],
    [['loan.toProjectCode', '==', 'CHT-A'], ['loan.toTeamId', '==', 't1'], ['loan.active', '==', true]],
  ]);
  assert.deepEqual(company.companyQuerySpecs({ setup: setup({ companyId: null }), uid: 'w1' }), []);
  // Aucune requête sans companyId borné (refusée en bloc par les règles).
  for (const spec of [...lead, ...company.companyQuerySpecs({ setup: setup(), uid: 'w1' })]) {
    assert.ok(spec.some(([field]) => ['companyId', 'loan.toUid', 'loan.toProjectCode'].includes(field)));
  }
});

test('sous-vues : par compagnon (à récupérer en tête), dépôt, prêts actifs, mes outils ; archivés exclus', () => {
  assert.deepEqual(company.availableViews({ manager: true }), ['people', 'depot', 'loans', 'mine']);
  assert.deepEqual(company.availableViews({ teamLead: { projectCode: 'CHT-A', teamId: 't1' } }), ['people', 'loans', 'mine']);
  assert.deepEqual(company.availableViews({}), ['mine']);
  const ids = list => list.map(item => item.firestoreId).sort();
  assert.deepEqual(ids(company.companyViewTools('depot', tools, { uid: 'mgr' })), ['depot']);
  assert.deepEqual(ids(company.companyViewTools('loans', tools, { uid: 'mgr' })), ['lent']);
  assert.deepEqual(ids(company.companyViewTools('mine', tools, { uid: 'w1' })), ['held-w1', 'lent']);
  assert.deepEqual(ids(company.companyViewTools('people', tools, { uid: 'lead', teamLead: { projectCode: 'CHT-A', teamId: 't1' } })), ['held-w1']);
  const groups = company.groupByHolder(company.companyViewTools('people', tools, { uid: 'mgr' }), {
    activeUids: new Set(['w1', 'w2']), names: new Map([['w1', 'Prénom Un']]),
  });
  assert.deepEqual(groups.map(group => [group.uid, group.name, group.toRecover]), [
    ['gone', 'Ex Intérim', true], ['w1', 'Prénom Un', false], ['w2', 'W Deux', false],
  ]);
  assert.ok(company.groupByHolder(tools).every(group => !group.toRecover), 'sans liste des personnes : aucun badge');
  assert.equal(company.companyErrorKey({ details: { reason: 'holder-not-member' } }), 'tools.company.errors.holderNotMember');
});

test('ligne : actions du gestionnaire (confier, restitution), badge « à récupérer », rien pour le compagnon', () => {
  const row = (data, extra = {}) => renderToStaticMarkup(React.createElement(CompanyToolRow, {
    t, locale: 'fr-FR', tool: data, uid: 'mgr', manager: true, projectName: code => code, onAction() {}, ...extra,
  }));
  const gone = row(tools[2], { toRecover: true });
  assert.match(gone, /data-to-recover="true"/);
  assert.match(gone, /tools\.company\.actions\.assign/);
  assert.match(gone, /tools\.company\.actions\.restitution/);
  const depot = row(tools[3]);
  assert.match(depot, /tools\.company\.atDepot/);
  assert.doesNotMatch(depot, /tools\.company\.actions\.restitution/);
  const lent = row(tools[4]);
  assert.match(lent, /data-loan=/);
  assert.doesNotMatch(lent, /tools\.company\.actions\./, 'outil en prêt : retour d\'abord');
  assert.doesNotMatch(row(tools[0], { manager: false, uid: 'w1' }), /tools\.company\.actions\./);
});

test('passerelle : mode « assignee » → vue entreprise à la place de l\'onglet par chantier', () => {
  rememberEquipmentSetup('CHT-ASSIGNEE', setup());
  const html = renderToStaticMarkup(React.createElement(EquipmentModeGate, {
    t, projectCode: 'CHT-ASSIGNEE', call: () => new Promise(() => {}), enabled: true,
    renderAssignee: current => React.createElement('div', { id: 'company' }, current.companyId),
  }, React.createElement('div', { id: 'tab' })));
  assert.equal(html, '<div id="company">co-x</div>');
});

test('traductions tools.company complètes en FR / EN / PT / RO', () => {
  const leaves = (node, prefix = '') => Object.entries(node).flatMap(([key, value]) => (
    value && typeof value === 'object' ? leaves(value, `${prefix}${key}.`) : [`${prefix}${key}`]
  ));
  const reference = leaves(translations.fr.tools.company).sort();
  for (const language of ['en', 'pt', 'ro']) assert.deepEqual(leaves(translations[language].tools.company).sort(), reference, language);
});

test('paramètres : gestionnaires du parc cochés, enregistrement inactif sans changement, liste vide', () => {
  const people = [{ uid: 'w1', name: 'W Un' }, { uid: 'w2', name: 'W Deux' }];
  const html = renderToStaticMarkup(React.createElement(settings.EquipmentManagersForm, { t, people, managerUids: ['w2'], onSave: () => {} }));
  assert.match(html, /data-manager="w2"[^>]*checked=""/);
  assert.doesNotMatch(html, /data-manager="w1"[^>]*checked=""/);
  assert.match(html, /tools.settings.managers.title/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>tools\.settings\.managers\.save<\/button>/, 'rien à enregistrer');
  const empty = renderToStaticMarkup(React.createElement(settings.EquipmentManagersForm, { t, people: [], managerUids: [], onSave: () => {} }));
  assert.match(empty, /tools.settings.managers.empty/);
  assert.doesNotMatch(empty, /data-manager=/);
});

test('paramètres : alerte du changement de mode seulement avec prêts ou outils confiés ; rien avant chargement', () => {
  const alert = props => renderToStaticMarkup(React.createElement(settings.ModeChangeAlert, { t, ...props }));
  assert.equal(alert({ activeLoans: 0, assignedTools: 0 }), '');
  const html = alert({ activeLoans: 2, assignedTools: 5 });
  assert.match(html, /role="alert"/);
  assert.match(html, /tools.settings.confirm.alert:{&quot;loans&quot;:2,&quot;assigned&quot;:5}/);
  assert.match(alert({ activeLoans: 0, assignedTools: 1 }), /data-confirm-alert/);
  // Avant la réponse de getEquipmentSetup (ou sans droit de choisir le mode) : aucun bloc affiché.
  const call = () => new Promise(() => {});
  assert.equal(renderToStaticMarkup(React.createElement(settings.default, { t, projectCode: 'CHT-A', call })), '');
});

test('traductions tools.settings complètes en FR / EN / PT / RO, options de transfert comprises', () => {
  const leaves = (node, prefix = '') => Object.entries(node).flatMap(([key, value]) => (
    value && typeof value === 'object' ? leaves(value, `${prefix}${key}.`) : [`${prefix}${key}`]
  ));
  const reference = leaves(translations.fr.tools.settings).sort();
  assert.ok(reference.length >= 14);
  for (const language of ['fr', 'en', 'pt', 'ro']) {
    assert.deepEqual(leaves(translations[language].tools.settings).sort(), reference, language);
    for (const key of ['keepAssignee', 'transferredReset']) assert.ok(translations[language].dataScope[key], `${language} dataScope.${key}`);
    assert.match(translations[language].tools.company.lastSeen, /{{project}}/, language);
  }
});
