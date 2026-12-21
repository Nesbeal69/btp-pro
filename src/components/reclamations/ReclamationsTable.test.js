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
    rec('r2', { urgency: 'Critique', passages: [{ date: '2026-12-05T08:00:00.000Z', details: 'Joint changé', author: 'Demo Deux', status: 'À faire' }] }),
    rec('r3', { urgency: 'Urgent', status: 'Fait', observation: 'Texte résolu', createdAt: '2026-11-20T08:00:00.000Z',
      passages: [{ date: '2026-12-09T08:00:00.000Z', details: 'Réparé', author: 'Demo Deux', status: 'Fait' }] }),
  ]),
  // Même logement que « B / 7 » à la casse et aux espaces près.
  group(' b ', '7 ', [rec('r4', { urgency: 'Normal', createdAt: '2026-12-02T08:00:00.000Z' })], { floor: '', clientName: '' }),
  group('C', '3', [rec('r5', { status: 'Fait', createdAt: '2026-12-04T08:00:00.000Z' })]),
];
const teamLabels = item => (item.targetTeamIds || []).map(id => ({ plomb: 'Plombier' })[id]);
const props = (extra = {}) => ({
  groups, view: 'cards', t, dateLocale: 'fr-FR', today: '2026-12-10', teamLabels,
  canUpdateStatus: () => true, canEdit: () => true, isAdmin: true,
  onUpdate() {}, onEdit() {}, onHistory() {}, onHousingHistory() {}, onArchive() {}, onRestore() {}, ...extra,
});
const render = extra => renderToStaticMarkup(React.createElement(view.default, props(extra)));
const ids = rows => rows.map(row => row.item.firestoreId);

test('clé de logement normalisée : casse, accents et espaces ignorés', () => {
  assert.equal(model.housingKey(' Bât  É ', '12 '), model.housingKey('bat e', '12'));
  assert.notEqual(model.housingKey('A', '12'), model.housingKey('A', '13'));
});

test('signalements : une ligne par réclamation active, plus urgente d’abord, compteur du logement', () => {
  const rows = model.buildRows(groups, 'cards');
  assert.deepEqual(ids(rows), ['r2', 'r1', 'r4']);
  assert.deepEqual(rows.map(row => row.activeInHousing), [2, 1, 2]);
  assert.deepEqual(model.countByUrgency(rows), { all: 3, Critique: 1, Urgent: 1, Normal: 1 });
  assert.deepEqual(ids(model.filterByUrgency(rows, 'Urgent')), ['r1']);
  assert.equal(model.urgencyOf({ urgency: 'inconnue' }), 'Normal');
});

test('résolues : rangées à part, dernière activité d’abord ; archives : toutes', () => {
  assert.deepEqual(ids(model.buildRows(groups, 'resolved')), ['r3', 'r5']);
  const archived = model.buildRows([group('Z', '1', [rec('x', { archivedAt: '2026-12-01' }), rec('y', { status: 'Fait', archivedAt: '2026-12-05' })])], 'archives');
  assert.deepEqual(ids(archived), ['y', 'x']);
  assert.deepEqual(archived.map(row => row.activeInHousing), [0, 0]);
});

test('historique du logement : actives et résolues ensemble, ordre chronologique', () => {
  const history = model.housingHistory(groups, model.housingKey('B', '7'));
  assert.deepEqual(history.items.map(item => item.firestoreId), ['r2', 'r3', 'r4']);
  assert.deepEqual([history.activeCount, history.resolvedCount, history.floor], [2, 1, '2']);
  assert.deepEqual(history.events.map(event => `${event.kind}:${event.text}`), [
    'created:Texte résolu', 'created:Fuite r2', 'created:Fuite r4', 'passage:Joint changé', 'passage:Réparé',
  ]);
});

test('tableau : colonnes, une ligne par active, badge compteur, description sur 2 lignes', () => {
  const html = render();
  for (const key of ['colHousing', 'colUrgency', 'colTrade', 'colDescription', 'colReportedBy', 'colStatus']) {
    assert.match(html, new RegExp(`complaints\\.table\\.${key}`));
  }
  assert.equal((html.match(/<tr aria-selected=/g) || []).length, 3);
  assert.match(html, /complaints\.table\.siblingsActive:\{&quot;count&quot;:2\}/);
  assert.match(html, /line-clamp-2/);
  assert.doesNotMatch(html, /role="dialog"/);
});

test('panneau de droite : première réclamation présélectionnée, détails et historique du logement', () => {
  const html = render();
  assert.match(html, /<tr aria-selected="true"/);
  assert.equal((html.match(/aria-selected="true"/g) || []).length, 1);
  assert.match(html, /<aside aria-label="complaints\.table\.detailsTitle"/);
  const aside = html.slice(html.indexOf('<aside'));
  assert.match(aside, /complaints\.table\.fullDescription/);
  assert.match(aside, /Fuite r2/);
  assert.match(aside, /complaints\.table\.occupant:\{&quot;name&quot;:&quot;Occupant Demo&quot;\}/);
  assert.match(aside, /complaints\.table\.relatedEvents:\{&quot;count&quot;:5\}/);
  assert.match(aside, /complaints\.table\.fullHistory:\{&quot;count&quot;:3\}/);
  assert.ok(aside.indexOf('Texte résolu') < aside.indexOf('Réparé'), 'ordre chronologique, résolues comprises');
});

test('les actions du panneau suivent les droits existants', () => {
  const aside = extra => { const html = render(extra); return html.slice(html.indexOf('<aside')); };
  const full = aside();
  for (const key of ['update', 'edit', 'history', 'archive']) assert.match(full, new RegExp(`complaints\\.table\\.${key}`));
  const limited = aside({ isAdmin: false, canEdit: () => false, canUpdateStatus: () => false });
  for (const key of ['update', 'edit', 'archive']) assert.doesNotMatch(limited, new RegExp(`complaints\\.table\\.${key}<`));
  assert.match(limited, /complaints\.table\.history/);
  const archives = aside({ view: 'archives' });
  assert.match(archives, /complaints\.table\.restore/);
  assert.match(archives, /complaints\.table\.statusArchived/);
  assert.doesNotMatch(archives, /complaints\.table\.update/);
  assert.doesNotMatch(aside({ view: 'archives', isAdmin: false }), /complaints\.table\.restore/);
});

test('onglet Résolues : uniquement les résolues dans le tableau', () => {
  const html = render({ view: 'resolved' });
  assert.equal((html.match(/<tr aria-selected=/g) || []).length, 2);
  assert.match(html, /complaints\.table\.statusDone/);
});

test('mobile : détails en plein écran au toucher', () => {
  const html = render({ initialMobileKey: 'r4' });
  assert.match(html, /role="dialog"/);
  const dialog = html.slice(html.indexOf('role="dialog"'));
  assert.match(dialog, /Fuite r4/);
  assert.match(dialog, /complaints\.table\.update/);
});

test('listes vides : messages adaptés', () => {
  assert.match(render({ groups: [] }), /complaints\.noFound/);
  assert.match(render({ groups: [] }), /complaints\.table\.selectPrompt/);
  assert.match(render({ groups: [], view: 'resolved' }), /complaints\.table\.noResolved/);
  assert.match(render({ groups: [], view: 'archives' }), /complaints\.noArchived/);
});

test('libellés traduits dans les 4 langues', () => {
  const keys = Object.keys(translations.fr.complaints.table);
  for (const lang of ['en', 'pt', 'ro']) {
    assert.deepEqual(Object.keys(translations[lang].complaints.table), keys, lang);
  }
});
