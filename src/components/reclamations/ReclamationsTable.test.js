import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let view;
let model;
let translations;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  view = await server.ssrLoadModule('/src/components/reclamations/ReclamationsTable.jsx');
  model = await server.ssrLoadModule('/src/components/reclamations/reclamationsModel.js');
  ({ translations } = await server.ssrLoadModule('/src/i18n/translations.js'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const rec = (id, extra = {}) => ({
  firestoreId: id, observation: `Fuite ${id}`, urgency: 'Normal', status: 'À faire', createdBy: 'Demo Un',
  createdAt: '2026-12-01T08:00:00.000Z', passages: [], targetTeamIds: ['plomb'], ...extra,
});
const group = (building, apartment, items, extra = {}) => ({
  key: `${building}_${apartment}`, building, apartment, floor: '2', clientName: 'Occupant Demo', items, ...extra,
});
const groups = [
  group('A', '12', [rec('r1', { urgency: 'Urgent', createdAt: '2026-12-03T08:00:00.000Z' })]),
  group('B', '7', [
    rec('r2', { urgency: 'Critique', passages: [
      { date: '2026-12-06T08:00:00.000Z', details: 'Second passage', author: 'Demo Deux', status: 'Fait' },
      { date: '2026-12-05T08:00:00.000Z', details: 'Joint changé', author: 'Demo Deux', status: 'À faire' },
    ] }),
    rec('r3', { urgency: 'Critique', status: 'Fait', observation: 'Texte complet résolu', createdAt: '2026-12-08T08:00:00.000Z', createdBy: 'Demo Trois' }),
  ]),
  // Même logement que « B / 7 » à la casse, aux accents et aux espaces près : fusionné.
  group(' b ', '7 ', [rec('r4', { urgency: 'Normal', targetTeamIds: ['elec'] })], { floor: '', clientName: '' }),
  group('C', '3', [rec('r5', { urgency: 'Critique', status: 'Fait' })]),
];
const labels = { plomb: 'Plombier', elec: 'Électricien', peint: 'Peintre' };
const teamLabels = item => (item.targetTeamIds || []).map(id => labels[id]);
const props = (extra = {}) => ({
  groups, view: 'cards', t, dateLocale: 'fr-FR', today: '2026-12-10', teamLabels,
  canUpdateStatus: () => true, canEdit: () => true, isAdmin: true,
  onUpdate() {}, onEdit() {}, onHistory() {}, onArchive() {}, onRestore() {}, ...extra,
});
const render = extra => renderToStaticMarkup(React.createElement(view.default, props(extra)));
const rowsOf = (list = groups, mode = 'cards') => model.buildHousingRows(list, mode);

test('une ligne par logement, clé normalisée bâtiment + appartement', () => {
  assert.equal(model.housingKey(' Bât  É ', '12 '), model.housingKey('bat e', '12'));
  assert.notEqual(model.housingKey('A', '12'), model.housingKey('A', '13'));
  const rows = rowsOf();
  assert.deepEqual(rows.map(row => row.key), ['b|7', 'a|12', 'c|3']);
  const merged = rows[0];
  assert.deepEqual(merged.items.map(item => item.firestoreId), ['r2', 'r4', 'r3']);
  assert.equal(merged.floor, '2');
  assert.equal(merged.clientName, 'Occupant Demo');
});

test('urgence max des actives, réclamation prioritaire, compteurs et dernier signalement', () => {
  const [merged, single, resolved] = rowsOf();
  assert.equal(merged.maxUrgency, 'Critique');
  assert.equal(merged.priorityItem.firestoreId, 'r2');
  assert.deepEqual([merged.activeCount, merged.resolvedCount], [2, 1]);
  assert.equal(merged.latestItem.firestoreId, 'r3');
  assert.equal(single.maxUrgency, 'Urgent');
  // Logement sans réclamation active : pas d'urgence, classé après ceux en cours.
  assert.equal(resolved.maxUrgency, null);
  assert.equal(resolved.priorityItem.firestoreId, 'r5');
  assert.deepEqual(model.housingTrades(merged, teamLabels), ['Plombier', 'Électricien']);
  assert.deepEqual(model.housingTrades(resolved, teamLabels), ['Plombier']);
});

test('filtres d’urgence basés sur l’urgence max active du logement', () => {
  const rows = rowsOf();
  assert.deepEqual(model.countByUrgency(rows), { all: 3, Critique: 1, Urgent: 1, Normal: 0 });
  assert.deepEqual(model.filterByUrgency(rows, 'Critique').map(row => row.key), ['b|7']);
  assert.deepEqual(model.filterByUrgency(rows, 'Normal'), []);
  assert.equal(model.filterByUrgency(rows, 'all').length, 3);
});

test('archives : toutes les réclamations comptent', () => {
  const [merged] = rowsOf(groups, 'archives');
  assert.equal(merged.maxUrgency, 'Critique');
  assert.equal(merged.activeCount, 0);
  assert.equal(merged.items.length, 3);
});

test('historique d’une réclamation : passages du plus ancien au plus récent', () => {
  assert.deepEqual(model.passageEvents(groups[1].items[0]).map(event => event.text), ['Joint changé', 'Second passage']);
  assert.deepEqual(model.passageEvents({}), []);
});

test('tableau replié : une ligne par logement, résumé tronqué, compteurs', () => {
  const html = render();
  for (const key of ['colHousing', 'colUrgency', 'colTrade', 'colDescription', 'colStatus', 'colReportedBy', 'colActions']) {
    assert.match(html, new RegExp(`complaints\\.table\\.${key}`));
  }
  assert.equal((html.match(/<tr class="h-\[72px\]/g) || []).length, 3);
  assert.match(html, /complaints\.table\.urgencyAll \(3\)/);
  assert.match(html, /complaints\.table\.urgencyCritical \(1\)/);
  assert.match(html, /complaints\.table\.countOpen:\{&quot;count&quot;:2\}/);
  assert.match(html, /complaints\.table\.countDone:\{&quot;count&quot;:1\}/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /aria-expanded="true"/);
  assert.doesNotMatch(html, /complaints\.table\.update/);
  assert.doesNotMatch(html, /Texte complet résolu/);
});

test('logement déplié : toutes ses réclamations, texte intégral, historique et actions', () => {
  const html = render({ initialExpanded: ['b|7'] });
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /complaints\.table\.housingClaims:\{&quot;count&quot;:3\}/);
  assert.match(html, /Texte complet résolu/);
  assert.match(html, /Joint changé/);
  assert.ok(html.indexOf('Fuite r2') < html.indexOf('Texte complet résolu'), 'actives avant résolues');
  for (const key of ['update', 'edit', 'history', 'archive']) assert.match(html, new RegExp(`complaints\\.table\\.${key}`));
});

test('les actions suivent les droits existants', () => {
  const limited = render({ initialExpanded: ['b|7'], isAdmin: false, canEdit: () => false, canUpdateStatus: () => false });
  assert.doesNotMatch(limited, /complaints\.table\.archive/);
  assert.doesNotMatch(limited, /complaints\.table\.edit/);
  assert.doesNotMatch(limited, /complaints\.table\.update/);
  assert.match(limited, /complaints\.table\.history/);
  const archives = render({ view: 'archives', initialExpanded: ['b|7'] });
  assert.match(archives, /complaints\.table\.restore/);
  assert.match(archives, /complaints\.table\.countArchived/);
  assert.doesNotMatch(archives, /complaints\.table\.update/);
  assert.doesNotMatch(render({ view: 'archives', initialExpanded: ['b|7'], isAdmin: false }), /complaints\.table\.restore/);
});

test('liste vide : message existant', () => {
  assert.match(render({ groups: [] }), /complaints\.noFound/);
  assert.match(render({ groups: [], view: 'archives' }), /complaints\.noArchived/);
});

test('libellés du tableau traduits dans les 4 langues', () => {
  const keys = Object.keys(translations.fr.complaints.table);
  for (const lang of ['en', 'pt', 'ro']) {
    assert.deepEqual(Object.keys(translations[lang].complaints.table), keys, lang);
  }
});
