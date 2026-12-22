import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import {
  activeFilterCount, emptyClaimFilters, extractClaimFacets, filterRowsByClaimFilters, matchesClaimFilters,
  normalizeFacetValue, parseClaimFilters, claimFiltersStorageKey, removeFilterValue, toggleFilterValue,
  filterRowsBySearch, matchesClaimSearch,
} from './claimFilters.js';
import { buildRows } from './reclamationsModel.js';

let server;
let table;
let translations;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  table = await server.ssrLoadModule('/src/components/reclamations/ReclamationsTable.jsx');
  ({ translations } = await server.ssrLoadModule('/src/i18n/translations.js'));
});
after(async () => { await server.close(); });

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);
const rec = (id, extra = {}) => ({
  firestoreId: id, observation: `Fuite ${id}`, urgency: 'Normal', status: 'À faire', createdBy: 'Demo Un',
  createdAt: '2026-12-01T08:00:00.000Z', passages: [], targetTeamIds: ['plomb'], ...extra,
});
const group = (building, apartment, items, extra = {}) => ({
  key: `${building}_${apartment}`, building, apartment, floor: '2ème', clientName: 'Occupant Demo', items, ...extra,
});
// Variantes de saisie terrain : préfixe, casse, accents, espaces.
const groups = [
  group('Bâtiment 23', 'Logement 171', [rec('r1', { urgency: 'Critique' })]),
  group('BATIMENT 23', '172', [rec('r2', { targetTeamIds: ['elec'], createdBy: 'Demo Deux' })], { floor: '2' }),
  group(' bât. 64 ', 'logement 171', [rec('r3', { urgency: 'Urgent' })], { floor: 'RDC', clientName: 'Occupant Autre' }),
  group('64', '206', [rec('r4', { status: 'Fait' })]),
  group('', '', [rec('r5')], { floor: '', clientName: '' }),
];
const teamLabels = item => (item.targetTeamIds || []).map(id => ({ plomb: 'Plombier', elec: 'Électricien' })[id]).filter(Boolean);
const rows = buildRows(groups, 'cards');
const ids = list => list.map(row => row.item.firestoreId).sort();
const filters = extra => ({ ...emptyClaimFilters(), ...extra });

test('normalisation : casse, accents, espaces et préfixes usuels ignorés', () => {
  assert.equal(normalizeFacetValue('buildings', 'Bâtiment 13'), '13');
  assert.equal(normalizeFacetValue('buildings', 'BATIMENT 13'), '13');
  assert.equal(normalizeFacetValue('buildings', '  bât.  13 '), '13');
  assert.equal(normalizeFacetValue('buildings', 'Bataille'), 'bataille');
  assert.equal(normalizeFacetValue('housings', 'Logement 171'), '171');
  assert.equal(normalizeFacetValue('floors', 'Étage 2ème'), '2');
  assert.equal(normalizeFacetValue('floors', '2e'), '2');
  assert.equal(normalizeFacetValue('floors', 'rdc'), '0');
  assert.equal(normalizeFacetValue('reporters', '  DEMO   Un '), 'demo un');
  assert.equal(normalizeFacetValue('buildings', null), '');
});

test('facettes : sans doublon, triées, avec compteur, valeurs vides écartées', () => {
  const facets = extractClaimFacets(rows, emptyClaimFilters(), teamLabels);
  assert.deepEqual(facets.buildings.map(o => [o.value, o.label, o.count]), [['23', '23', 2], ['64', '64', 1]]);
  // « 171 » existe dans deux bâtiments : deux logements distincts.
  assert.deepEqual(facets.housings.map(o => [o.value, o.count]), [['23|171', 1], ['23|172', 1], ['64|171', 1]]);
  assert.deepEqual(facets.floors.map(o => [o.value, o.label, o.count]), [['2', '2ème', 2], ['0', 'RDC', 1]]);
  assert.deepEqual(facets.trades.map(o => o.label), ['Électricien', 'Plombier']);
  assert.deepEqual(facets.reporters.map(o => o.label), ['Demo Deux', 'Demo Un']);
  assert.deepEqual(extractClaimFacets([], emptyClaimFilters(), teamLabels).buildings, []);
});

test('cascade : les logements suivent le bâtiment choisi, combinaison ET entre facettes, OU dans une facette', () => {
  const only23 = filters({ buildings: ['23'] });
  assert.deepEqual(extractClaimFacets(rows, only23, teamLabels).housings.map(o => o.value), ['23|171', '23|172']);
  assert.deepEqual(ids(filterRowsByClaimFilters(rows, only23, teamLabels)), ['r1', 'r2']);
  assert.deepEqual(ids(filterRowsByClaimFilters(rows, filters({ buildings: ['23', '64'] }), teamLabels)), ['r1', 'r2', 'r3']);
  assert.deepEqual(ids(filterRowsByClaimFilters(rows, filters({ buildings: ['23'], trades: ['plombier'] }), teamLabels)), ['r1']);
  assert.deepEqual(ids(filterRowsByClaimFilters(rows, filters({ housings: ['64|171'] }), teamLabels)), ['r3']);
  // Le bâtiment garde son compteur total quand on le filtre.
  assert.equal(extractClaimFacets(rows, only23, teamLabels).buildings.find(o => o.value === '23').count, 2);
  assert.equal(matchesClaimFilters(rows[0], emptyClaimFilters(), teamLabels), true);
});

test('valeur choisie absente des données (autre onglet, autre chantier) : listée à 0 pour pouvoir la retirer', () => {
  const stale = filters({ buildings: ['99'] });
  const facets = extractClaimFacets(rows, stale, teamLabels);
  assert.deepEqual(facets.buildings.find(o => o.value === '99'), { value: '99', label: '99', count: 0 });
  assert.equal(filterRowsByClaimFilters(rows, stale, teamLabels).length, 0);
});

test('sélection : bascule, retrait en cascade, compteur, mémorisation tolérante', () => {
  let next = toggleFilterValue(emptyClaimFilters(), 'buildings', '23');
  next = toggleFilterValue(next, 'housings', '23|171');
  next = toggleFilterValue(next, 'housings', '64|171');
  assert.equal(activeFilterCount(next), 3);
  assert.deepEqual(removeFilterValue(next, 'buildings', '23').housings, ['64|171']);
  assert.deepEqual(toggleFilterValue(next, 'buildings', '23').buildings, []);
  assert.deepEqual(parseClaimFilters(JSON.stringify(next)), next);
  assert.deepEqual(parseClaimFilters('{oops'), emptyClaimFilters());
  assert.deepEqual(parseClaimFilters(JSON.stringify({ buildings: ['23', '23', 4, ''], other: ['x'] })).buildings, ['23']);
  assert.equal(claimFiltersStorageKey(' CHT-Démo '), claimFiltersStorageKey('cht-demo'));
  assert.notEqual(claimFiltersStorageKey('CHT-A'), claimFiltersStorageKey('CHT-B'));
});

const render = extra => renderToStaticMarkup(React.createElement(table.default, {
  groups, view: 'cards', t, dateLocale: 'fr-FR', today: '2026-12-10', teamLabels,
  canUpdateStatus: () => true, canEdit: () => true, isAdmin: true,
  onUpdate() {}, onEdit() {}, onHistory() {}, onHousingHistory() {}, onArchive() {}, onRestore() {}, ...extra,
}));

test('recherche générale : tous les champs utiles, mots de liaison, accents et casse ignorés', () => {
  const withPassage = rows.map(row => (row.item.firestoreId === 'r3'
    ? { ...row, item: { ...row.item, passages: [{ details: 'Joint remplacé', author: 'Demo Six' }] } } : row));
  assert.deepEqual(ids(filterRowsBySearch(rows, 'logement 171', teamLabels)), ['r1', 'r3']);
  assert.deepEqual(ids(filterRowsBySearch(rows, 'BÂT 23 172', teamLabels)), ['r2']);
  assert.deepEqual(ids(filterRowsBySearch(rows, 'electricien', teamLabels)), ['r2']);
  assert.deepEqual(ids(filterRowsBySearch(rows, 'occupant autre', teamLabels)), ['r3']);
  assert.deepEqual(ids(filterRowsBySearch(rows, 'demo deux', teamLabels)), ['r2']);
  assert.deepEqual(ids(filterRowsBySearch(rows, 'fuite r5', teamLabels)), ['r5']);
  assert.deepEqual(ids(filterRowsBySearch(withPassage, 'remplace', teamLabels)), ['r3']);
  assert.equal(filterRowsBySearch(rows, '   ', teamLabels).length, rows.length);
  assert.equal(matchesClaimSearch(rows[0], 'introuvable', teamLabels), false);
});

test('tableau : recherche + bouton Filtres, panneau fermé, filtres actifs seulement si utiles', () => {
  const plain = render();
  assert.match(plain, /complaints\.searchPlaceholder/);
  assert.match(plain, /aria-controls="claim-filters-panel"/);
  assert.doesNotMatch(plain, /complaints\.filters\.buildings/);
  assert.doesNotMatch(plain, /complaints\.filters\.active/);
  for (const id of ['r1', 'r2', 'r3', 'r5']) assert.match(plain, new RegExp(`Fuite ${id}`));

  const html = render({ initialFilters: filters({ buildings: ['64'] }) });
  assert.match(html, /complaints\.filters\.active/);
  assert.match(html, /complaints\.filters\.clearAll/);
  assert.match(html, /complaints\.filters\.remove/);
  assert.match(html, /Fuite r3/);
  for (const id of ['r1', 'r2', 'r5']) assert.doesNotMatch(html, new RegExp(`Fuite ${id}`));

  const searched = render({ search: '172', onSearchChange() {} });
  assert.match(searched, /Fuite r2/);
  for (const id of ['r1', 'r3', 'r5']) assert.doesNotMatch(searched, new RegExp(`Fuite ${id}`));

  const none = render({ initialFilters: filters({ buildings: ['99'] }) });
  assert.match(none, /complaints\.filters\.emptyTitle/);
  assert.match(none, /complaints\.filters\.resetAll/);
  assert.match(render({ groups: [] }), /complaints\.noFound/);
});

test('filtres : libellés traduits dans les 4 langues', () => {
  const keys = Object.keys(translations.fr.complaints.filters);
  for (const lang of ['en', 'pt', 'ro']) assert.deepEqual(Object.keys(translations[lang].complaints.filters), keys, lang);
});
