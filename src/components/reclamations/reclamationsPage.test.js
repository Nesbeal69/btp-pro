import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { contrast, gradientStops } from '../../utils/wcagContrast.js';
import { translations } from '../../i18n/translations.js';

let server;
let Page;
let Detail;
let styles;
let groupByUnit;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: Page } = await server.ssrLoadModule('/src/components/reclamations/ReclamationsPage.jsx'));
  ({ default: Detail } = await server.ssrLoadModule('/src/components/reclamations/ReclamationDetailSheet.jsx'));
  styles = await server.ssrLoadModule('/src/components/reclamations/reclamationStyle.js');
  ({ groupByUnit } = await server.ssrLoadModule('/src/utils/reclamations.js'));
});
after(async () => { await server.close(); delete globalThis.window; });

const today = '2026-12-23';
const noop = () => {};
const t = (key, params) => (params ? `${key}[${params.count ?? params.name}]` : key);
const rec = (firestoreId, apartment, extra = {}) => ({ firestoreId, building: 'B', apartment, urgency: 'Normal', status: 'À faire', observation: `texte ${firestoreId}`, createdAt: '2026-12-01T08:00:00.000Z', ...extra });
const active = [
  rec('fuite', '12', { urgency: 'Critique', hasRdv: true, rdvDate: today, rdvTime: '09:30', passages: [{ date: '2026-12-21T10:00:00.000Z', status: 'Occupant absent', details: 'Interphone muet', author: 'Équipe A' }] }),
  rec('joint', '12'), rec('froid', '21', { urgency: 'Urgent', hasRdv: true, rdvDate: '2026-12-20', rdvTime: '14:00' }),
];
const all = () => true;
const none = () => false;
const rights = { canUpdate: all, onUpdate: noop, canEdit: all, onEdit: noop, canArchive: true, onArchive: noop, canRestore: true, onRestore: noop, onOpen: noop };
const readOnly = { ...rights, canUpdate: none, canEdit: none, canArchive: false, canRestore: false };
const agenda = { month: { label: 'décembre 2026', cells: [null, { day: 23, dateString: today }, { day: 20, dateString: '2026-12-20' }] }, counts: { [today]: 1, '2026-12-20': 1 }, appointments: [active[2], active[0]], overdue: [active[2]], selectedDate: today, dateLabel: 'Mercredi 23', onSelect: noop, onMonth: noop, onGoTo: noop };
const render = (props = {}, display) => {
  globalThis.window = { localStorage: { getItem: () => (display ? JSON.stringify(display) : null), setItem: () => { throw new Error('aucune écriture au rendu'); } } };
  return renderToStaticMarkup(React.createElement(Page, {
    t, locale: 'fr-FR', today, active, archived: [rec('vieux', '7', { archivedAt: '2026-12-02' })], view: 'cards', onView: noop, query: '', onQuery: noop, status: 'À faire', onStatus: noop,
    canAdd: true, onAdd: noop, actions: rights, teamLabels: () => ['Équipe A'], agenda, ...props,
  }));
};
const count = (html, pattern) => (html.match(pattern) || []).length;

test('page : trois indicateurs, onglets, recherche et deux sélecteurs indépendants', () => {
  const html = render();
  for (const [id, value] of [['critical', 1], ['open', 3], ['rdvToday', 1]]) {
    assert.match(html, new RegExp(`data-kpi="${id}"(?:(?!</button>).)*tabular-nums[^>]*>${value}<`), id);
  }
  for (const key of ['reports', 'agenda', 'archives', 'byUnit', 'byUrgency', 'cards', 'list']) assert.ok(html.includes(`complaints.${key}`), key);
  assert.equal(count(html, /role="group"/g), 2);
  assert.match(html, /aria-pressed="true"[^>]*>\s*complaints\.byUnit/);
});

test('cartes : une par lieu, RDV et retard, historique replié, grille à une colonne sur mobile', () => {
  const html = render();
  assert.equal(count(html, /<article data-entry/g), 2);
  assert.ok(html.includes('Texte fuite') && !html.includes('Texte joint'));
  assert.ok(html.includes('complaints.more[1]'));
  assert.ok(html.includes('09:30') && html.includes('complaints.rdvLate'));
  assert.match(html, /<details(?![^>]*open)/);
  assert.match(html, /grid-cols-1 gap-3 md:grid-cols-2/);
});

test('liste : une ligne par lieu, titre court, détail réservé à la fiche', () => {
  const byUnit = render({}, { grouping: 'unit', layout: 'list' });
  assert.equal(count(byUnit, /<li data-entry/g), 2);
  assert.ok(!byUnit.includes('<article'));
  for (const text of ['truncate', 'complaints.history[1]', 'complaints.update', 'complaints.columnTitle', '>B</span>', '>12</span>', 'complaints.rdvLateShort', '09:30', 'complaints.total[3]']) assert.ok(byUnit.includes(text), text);
  const byUrgency = render({}, { grouping: 'urgency', layout: 'list' });
  assert.equal(count(byUrgency, /<li data-entry/g), 3);
  assert.equal(count(byUrgency, /<h3 id="reclamations-/g), 3);
  assert.equal(count(render({}, { grouping: 'urgency', layout: 'cards' }), /<article data-entry/g), 3);
});

test('droits : aucune action interdite proposée, ni sur la page ni dans le détail', () => {
  for (const layout of ['cards', 'list']) {
    const html = render({ actions: readOnly, canAdd: false }, { grouping: 'unit', layout });
    for (const key of ['add', 'update', 'archive<', 'restore']) assert.ok(!html.includes(`complaints.${key}`), key);
    assert.ok(!render({ view: 'archives', actions: readOnly }, { layout }).includes('complaints.restore'));
    assert.ok(render({ view: 'archives' }, { layout }).includes('complaints.restore'));
  }
  assert.ok(!render({ view: 'agenda', actions: readOnly }).includes('complaints.editAppointment'));
  const detail = actions => renderToStaticMarkup(React.createElement(Detail, { t, locale: 'fr-FR', today, entry: groupByUnit(active, { today })[0], archived: false, actions, teamLabels: () => ['Équipe A'], onClose: noop }));
  for (const key of ['update', 'edit<', 'archive<', 'restore']) assert.ok(!detail(readOnly).includes(`complaints.${key}`), key);
  const full = detail(rights);
  for (const text of ['texte fuite', 'texte joint', 'Interphone muet', 'Équipe A', 'complaints.absent', 'complaints.noPassage', 'complaints.archive<']) assert.ok(full.includes(text), text);
  assert.ok(!full.includes('complaints.restore'));
});

test('texte long et disponibilité : visibles dans la fiche seulement, réclamation cliquée en premier', () => {
  const observation = 'FUITE SOUS ÉVIER. Le meuble est mouillé. Dispo le matin.';
  const items = [rec('long', '5', { observation })];
  const html = render({ active: items }, { layout: 'list' });
  assert.ok(html.includes('>Fuite sous évier<') && html.includes('complaints.availabilityNoted'));
  assert.ok(!html.replaceAll(/title="[^"]*"/g, '').includes('meuble'));
  const sheet = renderToStaticMarkup(React.createElement(Detail, { t, locale: 'fr-FR', today, entry: groupByUnit(items, { today })[0], archived: false, actions: rights, teamLabels: () => [], onClose: noop }));
  for (const text of ['>Fuite sous évier<', observation, 'complaints.fullText', 'complaints.availability<', '>Dispo le matin.<']) assert.ok(sheet.includes(text), text);
});

test('vocabulaire : ni logement ni bâtiment dans les textes de la page, de l’accueil et de la vitrine', () => {
  const texts = value => (typeof value === 'string' ? [value] : Object.values(value).flatMap(texts));
  for (const section of ['complaints', 'dashboard', 'landing']) {
    const found = texts(translations.fr[section]).filter(text => /logement|b[âa]timent|\bbât\b|appartement/i.test(text));
    assert.deepEqual(found, [], section);
  }
});

test('agenda et états vides', () => {
  const html = render({ view: 'agenda' });
  assert.ok(html.includes('Texte fuite') && !html.includes('Texte froid')); // jour choisi seulement
  assert.ok(html.includes('complaints.viewDelays[1]') && html.includes('type="search"'));
  assert.equal(count(html, /role="group"/g), 0);
  assert.ok(render({ active: [] }).includes('complaints.noFound'));
  assert.ok(render({ view: 'archives', archived: [] }).includes('complaints.noArchived'));
});

test('WCAG AA : textes lisibles sur les indicateurs, les badges et les encarts RDV', () => {
  for (const { surface, icon } of Object.values(styles.KPI_STYLES)) {
    assert.equal(gradientStops(surface).length, 2);
    for (const background of gradientStops(surface)) for (const text of ['slate-950', 'slate-700']) assert.ok(contrast(text, background) >= 4.5, `${text} sur ${background}`);
    assert.ok(contrast(icon.replace('text-', ''), 'white') >= 4.5, icon);
  }
  for (const { badge } of Object.values(styles.URGENCY_STYLES)) {
    const [, background, text] = /bg-(\S+) text-(\S+)/.exec(badge);
    assert.ok(contrast(text, background) >= 4.5, badge);
  }
  for (const [text, background] of [['red-800', 'red-50'], ['blue-800', 'blue-50'], ['red-800', 'red-100'], ['blue-800', 'blue-100'], ['white', 'blue-700'], ['slate-600', 'white'], ['slate-700', 'slate-200']]) {
    assert.ok(contrast(text, background) >= 4.5, `${text} sur ${background}`);
  }
});

test('textes de la page présents dans les 4 langues', () => {
  const keys = Object.keys(translations.fr.complaints).sort();
  for (const lang of ['en', 'pt', 'ro']) assert.deepEqual(Object.keys(translations[lang].complaints).sort(), keys, lang);
  assert.ok(keys.includes('byUrgency'));
});
