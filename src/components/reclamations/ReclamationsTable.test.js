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
  createdAt: '2026-12-01T08:00:00.000Z', passages: [], ...extra,
});
const group = (key, items, extra = {}) => {
  const pending = items.filter(item => item.status !== 'Fait');
  return {
    key, building: 'A', apartment: key, floor: '2', clientName: 'Occupant Demo', items,
    displayItems: items, pendingCount: pending.length, highestPriorityItem: pending[0] || items[0], ...extra,
  };
};
const groups = [
  group('12', [rec('r1', { urgency: 'Normal', createdAt: '2026-12-03T08:00:00.000Z' })]),
  group('7', [
    rec('r2', { urgency: 'Critique', passages: [{ date: '2026-12-05T08:00:00.000Z', details: 'Joint changé', author: 'Demo Deux', status: 'Fait' }] }),
    rec('r3', { urgency: 'Urgent', status: 'Fait', createdAt: '2026-11-20T08:00:00.000Z' }),
  ]),
];
const props = (extra = {}) => ({
  groups, view: 'cards', t, dateLocale: 'fr-FR', today: '2026-12-10', teamLabels: () => ['Plombier'],
  canUpdateStatus: () => true, canEdit: () => true, isAdmin: true,
  onUpdate() {}, onEdit() {}, onHistory() {}, onArchive() {}, onRestore() {}, ...extra,
});
const render = extra => renderToStaticMarkup(React.createElement(view.default, props(extra)));

test('une ligne par réclamation, logements en cours et plus urgents d’abord', () => {
  const rows = model.buildRows(groups, 'cards');
  assert.deepEqual(rows.map(row => row.item.firestoreId), ['r2', 'r3', 'r1']);
  assert.deepEqual(model.countByUrgency(rows), { all: 3, Critique: 1, Urgent: 1, Normal: 1 });
  assert.deepEqual(model.filterByUrgency(rows, 'Urgent').map(row => row.item.firestoreId), ['r3']);
  assert.equal(model.urgencyOf({ urgency: 'inconnue' }), 'Normal');
});

test('signalements : seules les réclamations affichées par la grille, archives : toutes', () => {
  const limited = [group('9', [rec('a'), rec('b', { status: 'Fait' })], { displayItems: [rec('a')] })];
  assert.equal(model.buildRows(limited, 'cards').length, 1);
  assert.equal(model.buildRows(limited, 'archives').length, 2);
});

test('événements liés : passages et autres réclamations du logement, par date', () => {
  const [, second] = groups;
  const events = model.relatedEvents(second.items[0], second);
  assert.deepEqual(events.map(event => [event.kind, event.text]), [['reclamation', 'Fuite r3'], ['passage', 'Joint changé']]);
});

test('tableau desktop, cartes mobiles et filtres par urgence', () => {
  const html = render();
  for (const key of ['colHousing', 'colUrgency', 'colTrade', 'colDescription', 'colReportedBy', 'colStatus', 'colActions']) {
    assert.match(html, new RegExp(`complaints\\.table\\.${key}`));
  }
  assert.match(html, /complaints\.table\.urgencyAll \(3\)/);
  assert.match(html, /complaints\.table\.urgencyCritical \(1\)/);
  assert.equal((html.match(/<tr /g) || []).length, 3);
  assert.equal((html.match(/<li /g) || []).length, 3);
  assert.equal((html.match(/line-clamp-2/g) || []).length, 6);
  assert.match(html, /complaints\.table\.archive/);
  assert.match(html, /complaints\.table\.edit/);
});

test('les actions suivent les droits existants', () => {
  const html = render({ isAdmin: false, canEdit: () => false });
  assert.doesNotMatch(html, /complaints\.table\.archive/);
  assert.doesNotMatch(html, /complaints\.table\.edit/);
  assert.match(html, /complaints\.table\.details/);
  const archives = render({ view: 'archives' });
  assert.match(archives, /complaints\.table\.restore/);
  assert.match(archives, /complaints\.table\.statusArchived/);
  assert.doesNotMatch(render({ view: 'archives', isAdmin: false }), /complaints\.table\.restore/);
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
