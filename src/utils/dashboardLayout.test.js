import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DASHBOARD_WIDGETS, PRESET_IDS, defaultPresetFor, latestPreferences, layoutRows, moveWidget, normalizePreferences,
  presetLayout, toStoredPreferences, toggleWidget, visibleWidgets,
} from './dashboardLayout.js';
import { translations } from '../i18n/translations.js';

const all = () => true;
const ids = DASHBOARD_WIDGETS.map(widget => widget.id);

test('presets : chacun contient tous les widgets, une seule fois', () => {
  for (const preset of [...PRESET_IDS, 'terrain']) assert.deepEqual([...presetLayout(preset).order].sort(), [...ids].sort(), preset);
  assert.equal(presetLayout('inconnu').preset, 'terrain');
});

test('preset par défaut selon le rôle', () => {
  assert.equal(defaultPresetFor({ roleKey: 'admin', terrainRole: 'chef_equipe', isAdmin: true }), 'admin');
  assert.equal(defaultPresetFor({ roleKey: 'admin', terrainRole: 'direction_chantier', isAdmin: true }), 'conducteur');
  assert.equal(defaultPresetFor({ roleKey: 'company_admin', terrainRole: 'direction_chantier' }), 'admin');
  assert.equal(defaultPresetFor({ terrainRole: 'chef_equipe' }), 'chef_equipe');
  assert.equal(defaultPresetFor({ terrainRole: 'compagnon' }), 'terrain');
});

test('masquer et déplacer : affichage personnalisé, ordre d’origine non modifié', () => {
  const start = presetLayout('admin');
  const hidden = toggleWidget(start, 'rdvToday');
  assert.equal(hidden.preset, 'custom');
  assert.ok(!visibleWidgets(hidden, all).includes('rdvToday'));
  assert.deepEqual(toggleWidget(hidden, 'rdvToday').hidden, []);
  assert.deepEqual(moveWidget(start, 'rdvToday', -1, all).order.slice(0, 2), ['rdvToday', 'reclamationsOpen']);
  assert.equal(moveWidget(start, 'reclamationsOpen', -1, all), start);
  assert.equal(moveWidget(start, 'fieldTeam', 1, all), start);
  assert.deepEqual(start, presetLayout('admin'));
});

test('hors droits : jamais affiché, sauté au déplacement, place conservée', () => {
  const canAccess = module => module !== 'requests';
  const start = presetLayout('admin');
  assert.ok(!visibleWidgets(start, canAccess).includes('requestsPending'));
  const moved = moveWidget(start, 'hoursWeek', -1, canAccess);
  assert.deepEqual(visibleWidgets(moved, canAccess), ['reclamationsOpen', 'hoursWeek', 'rdvToday', 'fieldTeam']);
  assert.ok(moved.order.includes('requestsPending'));
});

test('préférences lues : valeurs inconnues ignorées, nouveaux widgets ajoutés, contenu invalide refusé', () => {
  const read = normalizePreferences({ preset: 'x', order: ['fieldTeam', 'ancien', 'fieldTeam'], hidden: ['ancien', 'rdvToday'], updatedAt: 5 });
  assert.equal(read.preset, 'custom');
  assert.equal(read.order[0], 'fieldTeam');
  assert.equal(read.order.length, ids.length);
  assert.deepEqual(read.hidden, ['rdvToday']);
  for (const invalid of [null, 'x', {}, { order: 'x' }]) assert.equal(normalizePreferences(invalid), null);
});

test('Firestore et stockage local : la version la plus récente gagne', () => {
  const remote = toStoredPreferences(presetLayout('admin'), 10);
  const local = toStoredPreferences(presetLayout('conducteur'), 20);
  assert.equal(latestPreferences(remote, local).preset, 'conducteur');
  assert.equal(latestPreferences(remote, { ...local, updatedAt: 5 }).preset, 'admin');
  assert.equal(latestPreferences(undefined, local).preset, 'conducteur');
  assert.equal(latestPreferences(undefined, null), null);
});

test('rangées : indicateurs groupés, grandes cartes par deux, aucun trou', () => {
  const sizes = list => layoutRows(list).map(row => row.ids.length);
  assert.deepEqual(sizes(presetLayout('admin').order), [3, 2]);
  assert.deepEqual(sizes(['hoursWeek', 'rdvToday', 'fieldTeam']), [1, 1, 1]);
  assert.deepEqual(layoutRows([]), []);
});

test('textes de l’accueil présents dans les 4 langues', () => {
  const keys = value => Object.entries(value).flatMap(([key, item]) => (typeof item === 'object' ? keys(item).map(sub => `${key}.${sub}`) : [key]));
  for (const lang of ['en', 'pt', 'ro']) {
    for (const group of ['widgets', 'customize']) {
      assert.deepEqual(keys(translations[lang].dashboard[group]), keys(translations.fr.dashboard[group]), `${lang} ${group}`);
    }
  }
  for (const id of ids) assert.ok(translations.fr.dashboard.widgets[id], id);
});
