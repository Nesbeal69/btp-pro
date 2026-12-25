import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { translations } from '../../i18n/translations.js';
import { matchesReclamation } from '../../utils/reclamations.js';
import { NO_FILTERS, applyFilters, filterCount, filterKey, filterOptions, toggleFilter } from './filterModel.js';

let server;
let Page;
let Filters;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: Page } = await server.ssrLoadModule('/src/components/reclamations/ReclamationsPage.jsx'));
  ({ default: Filters } = await server.ssrLoadModule('/src/components/reclamations/ReclamationFilters.jsx'));
  globalThis.window = { localStorage: { getItem: () => null, setItem: () => { throw new Error('aucune écriture'); } } };
});
after(async () => { await server.close(); delete globalThis.window; });

const rec = (firestoreId, building, apartment, extra = {}) => ({
  firestoreId, building, apartment, floor: '2ème', clientName: 'Occupant Demo', observation: `Fuite ${firestoreId}`, urgency: 'Normal',
  status: 'À faire', createdBy: 'Demo Un', createdAt: '2026-12-01T08:00:00.000Z', passages: [], targetTeamIds: ['plomb'], ...extra,
});
const list = [
  rec('r1', 'Bâtiment 23', 'Logement 171', { urgency: 'Critique' }),
  rec('r2', 'BATIMENT 23', '172', { targetTeamIds: ['elec'], createdBy: 'Demo Deux', floor: '2' }),
  rec('r3', ' bât. 64 ', 'logement 171', { floor: 'RDC', clientName: 'Occupant Autre', passages: [{ details: 'Joint remplacé', author: 'Demo Six' }] }),
  rec('r5', '', '', { floor: '', clientName: '' }),
];
const teams = item => (item.targetTeamIds || []).map(id => ({ plomb: 'Plombier', elec: 'Électricien' })[id]);
const ids = items => items.map(item => item.firestoreId);
const pick = extra => ({ ...NO_FILTERS, ...extra });

test('valeurs : casse, accents, espaces et mot d’introduction ignorés', () => {
  for (const value of ['Bâtiment 13', 'BATIMENT 13', '  bât.  13 ', 'Zone 13', '13']) assert.equal(filterKey('zones', value), '13', value);
  assert.equal(filterKey('zones', 'Bataille'), 'bataille');
  assert.equal(filterKey('zones', 'Zone'), 'zone');
  for (const value of ['Étage 2ème', '2e', '2']) assert.equal(filterKey('floors', value), '2', value);
  assert.equal(filterKey('floors', 'RDC'), '0');
  assert.equal(filterKey('zones', null), '');
});

test('choix proposés : sans doublon, comptés selon les autres critères, valeurs vides écartées', () => {
  const all = filterOptions(list, NO_FILTERS, teams);
  assert.deepEqual(all.zones.map(o => [o.value, o.label, o.count]), [['23', '23', 2], ['64', '64', 1]]);
  assert.deepEqual(all.units.map(o => [o.value, o.count]), [['23|171', 1], ['23|172', 1], ['64|171', 1]]);
  assert.deepEqual(all.floors.map(o => [o.label, o.count]), [['2ème', 2], ['RDC', 1]]);
  const zone = filterOptions(list, pick({ zones: ['23'] }), teams);
  assert.deepEqual(zone.units.map(o => o.value), ['23|171', '23|172']);
  assert.deepEqual(zone.zones.map(o => o.count), [2, 1]);
  assert.deepEqual(filterOptions(list, pick({ zones: ['99'] }), teams).zones.at(-1), { value: '99', label: '99', count: 0 });
});

test('filtrage : OU dans un critère, ET entre critères ; retirer une zone retire ses lieux', () => {
  assert.deepEqual(ids(applyFilters(list, pick({ zones: ['23', '64'] }), teams)), ['r1', 'r2', 'r3']);
  assert.deepEqual(ids(applyFilters(list, pick({ zones: ['23'], teams: ['plombier'] }), teams)), ['r1']);
  assert.deepEqual(ids(applyFilters(list, pick({ units: ['64|171'] }), teams)), ['r3']);
  assert.equal(applyFilters(list, NO_FILTERS, teams), list);
  let next = ['zones:23', 'units:23|171', 'units:64|171'].reduce((filters, entry) => toggleFilter(filters, ...entry.split(':')), NO_FILTERS);
  assert.equal(filterCount(next), 3);
  next = toggleFilter(next, 'zones', '23');
  assert.deepEqual([next.zones, next.units], [[], ['64|171']]);
});

test('recherche : tous les champs utiles, mots dans n’importe quel ordre, accents et casse ignorés', () => {
  const found = query => ids(list.filter(item => matchesReclamation(item, query, teams)));
  assert.deepEqual(found('logement 171'), ['r1', 'r3']);
  assert.deepEqual(found('172 BÂT 23'), ['r2']);
  assert.deepEqual(found('electricien'), ['r2']);
  assert.deepEqual(found('demo deux'), ['r2']);
  assert.deepEqual(found('remplace'), ['r3']);
  assert.deepEqual(found('batiment'), ['r1', 'r2']);
  assert.equal(found('   ').length, list.length);
  assert.deepEqual(found('introuvable'), []);
  // La recherche de l'en-tête reprend le texte entier d'une réclamation : elle doit la retrouver.
  const long = rec('x', 'A', '1', { observation: 'Bonjour,  FUITE sous évier.\nDispo le matin.' });
  assert.ok(matchesReclamation(long, long.observation));
});

const t = (key, params) => (params ? `${key}[${params.count ?? params.name}]` : key);
const render = props => renderToStaticMarkup(React.createElement(Page, {
  t, locale: 'fr-FR', today: '2026-12-23', active: list, archived: [], view: 'cards', onView() {}, query: '', onQuery() {}, status: 'À faire', onStatus() {}, onFilters() {},
  actions: { canUpdate: () => false, onOpen() {} }, teamLabels: teams, agenda: { appointments: [], overdue: [], counts: {}, month: { cells: [] } }, ...props,
}));
const rows = html => (html.match(/<li data-entry/g) || []).length;

test('urgence et RDV : valeurs fixes traduites, dans l’ordre, retards et disponibilités compris', () => {
  const today = '2026-12-23';
  const items = [rec('n', 'A', '1'), rec('c', 'A', '2', { urgency: 'Critique', observation: 'Fuite. Dispo le matin.' }), rec('l', 'A', '3', { hasRdv: true, rdvDate: '2026-12-20' }), rec('d', 'A', '4', { hasRdv: true, rdvDate: today })];
  const all = filterOptions(items, NO_FILTERS, teams, today);
  assert.deepEqual(all.urgencies.map(o => [o.value, o.labelKey, o.count]), [['Critique', 'complaints.urgencyCritical', 1], ['Normal', 'complaints.urgencyNormal', 3]]);
  assert.deepEqual(all.rdv.map(o => [o.value, o.count]), [['late', 1], ['today', 1], ['none', 2], ['noted', 1]]);
  assert.deepEqual(ids(applyFilters(items, pick({ rdv: ['late', 'today'] }), teams, today)), ['l', 'd']);
  assert.deepEqual(ids(applyFilters(items, pick({ urgencies: ['Critique'], rdv: ['noted'] }), teams, today)), ['c']);
  assert.deepEqual(filterOptions(items, pick({ urgencies: ['Urgent'] }), teams, today).urgencies.find(o => o.value === 'Urgent').count, 0);
});

test('page : panneau fermé par défaut, filtres actifs visibles et retirables, compteurs du haut inchangés', () => {
  const plain = render();
  assert.match(plain, /aria-expanded="false" aria-controls="reclamation-filters"/);
  assert.ok(!plain.includes('complaints.filters.active') && rows(plain) === 4);
  const html = render({ filters: pick({ zones: ['23'], teams: ['plombier'] }) });
  assert.equal(rows(html), 1);
  for (const text of ['Fuite r1', 'complaints.filters.active', 'complaints.filters.clear', 'complaints.filters.title (2)', 'complaints.filters.zones : 23']) assert.ok(html.includes(text), text);
  assert.match(html, /data-kpi="open"(?:(?!<\/button>).)*tabular-nums[^>]*>4</);
  assert.ok(render({ filters: pick({ zones: ['99'] }) }).includes('complaints.noFound<'));
  assert.ok(render({ status: 'Fait' }).includes('complaints.filters.status : complaints.resolved'));
  const agenda = render({ view: 'agenda', filters: pick({ zones: ['23'] }) });
  assert.ok(!agenda.includes('complaints.filters.'));
});

test('par lieu : le filtre porte sur chaque réclamation, sans faire remonter un lieu absent de la liste', () => {
  const place = [rec('a', 'C', '1', { urgency: 'Critique', observation: 'Robinet' }), rec('b', 'C', '1', { targetTeamIds: ['elec'] }), rec('c', 'C', '1', { status: 'Fait', createdBy: 'Demo Neuf' })];
  const elec = render({ active: place, filters: pick({ teams: ['electricien'] }) });
  assert.ok(elec.includes('Fuite b') && !elec.includes('Robinet') && !elec.includes('complaints.more'));
  assert.equal(rows(render({ active: place, filters: pick({ reporters: ['demo neuf'] }) })), 0);
  assert.equal(rows(render({ active: place, status: 'Fait', filters: pick({ reporters: ['demo neuf'] }) })), 0);
  assert.equal(rows(render({ active: place, query: 'robinet', filters: pick({ teams: ['electricien'] }) })), 0);
});

test('panneau et colonnes : un filtre par critère, choix actif lisible, textes dans les 4 langues', () => {
  const many = Array.from({ length: 20 }, (_, index) => rec(`m${index}`, 'A', String(index + 1)));
  const filters = pick({ units: ['a|20'] });
  const html = renderToStaticMarkup(React.createElement(Filters, { t, open: true, filters, status: 'À faire', onStatus() {}, onToggle() {}, options: filterOptions(many, filters, teams), onChange() {} }));
  assert.equal((html.match(/popover="auto"/g) || []).length, 9);
  assert.ok(html.includes('>A - 20<') && !html.includes('A - 15'));
  const columns = view => [...render(view).matchAll(/aria-label="complaints\.filters\.by\[complaints\.filters\.(\w+)\][^"]*" class="inline-flex/g)].map(match => match[1]);
  assert.deepEqual(columns(), ['zones', 'units', 'urgencies', 'status', 'rdv']);
  assert.deepEqual(columns({ view: 'archives', archived: list }), ['zones', 'units', 'urgencies']);
  const keys = Object.keys(translations.fr.complaints.filters);
  for (const lang of ['en', 'pt', 'ro']) assert.deepEqual(Object.keys(translations[lang].complaints.filters), keys, lang);
});
