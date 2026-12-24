import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DASHBOARD_WIDGETS, PRESET_IDS, WIDGET_CATEGORIES, addWidget, defaultPresetFor, dropIndex, gridSpans, latestPreferences, layoutRows,
  libraryWidgets, managedWidgets, moveWidget, nearestCard, normalizePreferences, placeWidget, presetLayout, removeWidget, toStoredPreferences,
  upgradePreferences, visibleWidgets, widgetFormat,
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

test('retirer, ajouter et déplacer : affichage personnalisé, ordre d’origine non modifié', () => {
  const start = presetLayout('admin');
  const hidden = removeWidget(start, 'requestsPending');
  assert.equal(hidden.preset, 'custom');
  assert.ok(!visibleWidgets(hidden, all).includes('requestsPending'));
  assert.equal(removeWidget(hidden, 'requestsPending'), hidden);
  const added = addWidget(hidden, 'requestsPending', all);
  assert.deepEqual(added.hidden, []);
  assert.equal(added.order.at(-1), 'requestsPending');
  assert.equal(added.order.length, ids.length);
  assert.equal(addWidget(start, 'requestsPending', all), start);
  assert.deepEqual(moveWidget(start, 'reclamationsOpen', -1, all).order.slice(0, 2), ['reclamationsOpen', 'requestsPending']);
  assert.equal(moveWidget(start, 'requestsPending', -1, all), start);
  assert.equal(moveWidget(start, 'activity', 1, all), start);
  assert.deepEqual(start, presetLayout('admin'));
});

test('hors droits : jamais affiché, sauté au déplacement, place conservée', () => {
  const canAccess = module => module !== 'requests';
  const start = presetLayout('admin');
  assert.ok(!visibleWidgets(start, canAccess).includes('requestsPending'));
  const moved = moveWidget(start, 'planning', -1, canAccess);
  assert.deepEqual(visibleWidgets(moved, canAccess), ['planning', 'reclamationsOpen', 'today', 'fieldTeam', 'hoursWeek', 'activity']);
  assert.ok(moved.order.includes('requestsPending'));
});

test('hors droits : ni ajouté, ni proposé par la bibliothèque, même par recherche ou catégorie', () => {
  const canAccess = module => module === 'dashboard';
  const layout = { ...presetLayout('admin'), hidden: ['planning', 'activity'] };
  assert.equal(addWidget(layout, 'planning', canAccess), layout);
  assert.equal(addWidget(layout, 'inconnu', canAccess), layout);
  assert.deepEqual(addWidget(layout, 'activity', canAccess).hidden, ['planning']);
  assert.deepEqual(libraryWidgets({ canAccess }).map(widget => widget.id), ['today', 'activity']);
  assert.deepEqual(libraryWidgets({ canAccess, query: 'planning' }), []);
  assert.deepEqual(libraryWidgets({ canAccess, category: 'suivi' }), []);
  assert.deepEqual(libraryWidgets({ canAccess: () => false }), []);
  for (const preset of [...PRESET_IDS, 'terrain']) assert.ok(!visibleWidgets(presetLayout(preset), canAccess).includes('planning'), preset);
});

test('bibliothèque : recherche sans accents ni majuscules, dans le nom et la description, par catégorie', () => {
  const { widgets, customize } = translations.fr.dashboard;
  const find = (query, category) => libraryWidgets({
    canAccess: all, query, category, describe: id => `${widgets[id]} ${customize.description[id]}`,
  }).map(widget => widget.id);
  assert.deepEqual(find('RECLAMATIONS'), ['reclamationsOpen']);
  assert.deepEqual(find('rdv'), ['reclamationsOpen']);
  assert.deepEqual(find('  equipe '), ['fieldTeam']);
  assert.deepEqual(find('notifications'), ['activity']);
  assert.deepEqual(find('', 'journee'), ['today', 'activity', 'planning']);
  assert.deepEqual(find('zzz'), []);
  assert.deepEqual(WIDGET_CATEGORIES.flatMap(category => find('', category)).sort(), [...ids].sort());
});

test('liste unique : actifs dans l’ordre de l’accueil puis disponibles, droits et recherche appliqués', () => {
  const canAccess = module => module !== 'requests';
  const layout = removeWidget(removeWidget(placeWidget(presetLayout('admin'), 'planning', 0, all), 'reclamationsOpen'), 'today');
  const list = managedWidgets(layout, { canAccess });
  assert.deepEqual(list.filter(widget => widget.active).map(widget => widget.id), visibleWidgets(layout, canAccess));
  assert.deepEqual(list.slice(-2).map(widget => [widget.id, widget.active]), [['reclamationsOpen', false], ['today', false]]);
  assert.ok(!list.some(widget => widget.id === 'requestsPending'));
  assert.deepEqual(managedWidgets(layout, { canAccess, category: 'journee' }).map(widget => widget.id), ['planning', 'activity', 'today']);
  assert.deepEqual(managedWidgets(layout, { canAccess, query: 'requests' }), []);
});

test('déposer à une position : widgets masqués ou hors droits à leur place', () => {
  const canAccess = module => module !== 'requests';
  const start = removeWidget(presetLayout('admin'), 'hoursWeek');
  const placed = placeWidget(start, 'activity', 0, canAccess);
  assert.deepEqual(visibleWidgets(placed, canAccess), ['activity', 'reclamationsOpen', 'planning', 'today', 'fieldTeam']);
  assert.equal(placed.order.indexOf('requestsPending'), start.order.indexOf('requestsPending'));
  assert.equal(placed.order.indexOf('hoursWeek'), start.order.indexOf('hoursWeek'));
  assert.deepEqual([...placed.order].sort(), [...ids].sort());
  for (const [id, index] of [['activity', 4], ['activity', -1], ['activity', 5], ['requestsPending', 0], ['hoursWeek', 0]]) {
    assert.equal(placeWidget(start, id, index, canAccess), start, `${id} ${index}`);
  }
});

test('glisser-déposer : une ligne est dépassée à la moitié de sa hauteur, même de hauteurs différentes', () => {
  const rows = [{ top: 0, height: 40 }, { top: 40, height: 60 }, { top: 100, height: 40 }];
  assert.equal(dropIndex(rows, 0, 0), 0);
  assert.equal(dropIndex(rows, 0, 29), 0);
  assert.equal(dropIndex(rows, 0, 31), 1);
  assert.equal(dropIndex(rows, 0, 100), 2);
  assert.equal(dropIndex(rows, 1, 21), 2);
  assert.equal(dropIndex(rows, 2, -29), 2);
  assert.equal(dropIndex(rows, 2, -31), 1);
  assert.equal(dropIndex(rows, 2, -100), 0);
});

test('réorganiser : la carte la plus proche du pointeur donne la position, même entre deux cartes ou hors grille', () => {
  const rects = [
    { left: 0, top: 0, width: 200, height: 100 }, { left: 220, top: 0, width: 100, height: 100 },
    { left: 0, top: 120, width: 320, height: 60 },
  ];
  assert.equal(nearestCard(rects, { x: 100, y: 50 }), 0);
  assert.equal(nearestCard(rects, { x: 215, y: 50 }), 1);
  assert.equal(nearestCard(rects, { x: 300, y: 105 }), 1);
  assert.equal(nearestCard(rects, { x: 300, y: 118 }), 2);
  assert.equal(nearestCard(rects, { x: 500, y: 900 }), 2);
  assert.equal(nearestCard(rects, { x: -50, y: -50 }), 0);
});

test('réorganiser : chaque rangée remplit les 6 colonnes, dans l’ordre, aux proportions de l’accueil', () => {
  const spans = list => gridSpans(list).map(card => card.span);
  assert.deepEqual(spans(presetLayout('admin').order), [2, 4, 3, 3, 3, 3, 6]);
  assert.deepEqual(spans(['fieldTeam', 'planning']), [2, 4]);
  assert.deepEqual(spans(['planning', 'today', 'requestsPending', 'reclamationsOpen']), [3, 3, 2, 4]);
  assert.deepEqual(gridSpans(presetLayout('terrain').order).map(card => card.id), presetLayout('terrain').order);
  assert.deepEqual(gridSpans([]), []);
});

test('format des widgets : 2×1 pour les cartes larges, 1×1 sinon', () => {
  assert.deepEqual(ids.filter(id => widgetFormat(id) === '2×1'), ['reclamationsOpen', 'today', 'planning']);
  assert.ok(ids.every(id => ['1×1', '2×1'].includes(widgetFormat(id))));
});

test('préférences V1 : l’accueil garde son allure, sans écriture', () => {
  const v1 = { version: 1, preset: 'custom', order: ['fieldTeam', 'hoursWeek', 'rdvToday', 'requestsPending', 'reclamationsOpen'], hidden: ['rdvToday'], updatedAt: 7 };
  const manager = normalizePreferences(upgradePreferences(v1));
  const merged = ['fieldTeam', 'hoursWeek', 'requestsPending', 'reclamationsOpen'];
  assert.deepEqual(manager.order, [...merged, 'today', 'activity', 'planning']);
  assert.deepEqual(manager.hidden, []);
  const field = normalizePreferences(upgradePreferences(v1, { fieldFirst: true }));
  assert.deepEqual(field.order, ['planning', 'today', ...merged, 'activity']);
  assert.deepEqual(field.hidden, ['activity']);
  assert.equal(field.updatedAt, 7);
  const v2 = toStoredPreferences(presetLayout('admin'), 8);
  assert.equal(v2.version, 2);
  assert.equal(upgradePreferences(v2, { fieldFirst: true }), v2);
  for (const invalid of [null, undefined, 'x', { version: 1 }]) assert.equal(normalizePreferences(upgradePreferences(invalid, { fieldFirst: true })), null);
});

test('ancien « RDV aujourd’hui » : fusionné dans « Réclamations », sans doublon, à la place du premier affiché', () => {
  const read = (order, hidden = []) => normalizePreferences({ version: 2, preset: 'custom', order, hidden, updatedAt: 3 });
  const full = (first, second) => ['planning', first, 'hoursWeek', second, 'requestsPending', 'fieldTeam', 'today', 'activity'];
  const early = ['planning', 'reclamationsOpen', 'hoursWeek', 'requestsPending', 'fieldTeam', 'today', 'activity'];
  const late = ['planning', 'hoursWeek', 'reclamationsOpen', 'requestsPending', 'fieldTeam', 'today', 'activity'];
  for (const pair of [['rdvToday', 'reclamationsOpen'], ['reclamationsOpen', 'rdvToday']]) {
    assert.deepEqual(read(full(...pair)).order, early);
    assert.deepEqual(read(full(...pair)).hidden, []);
    assert.deepEqual(read(full(...pair), [pair[0]]).order, late); // seul le second était affiché
    assert.deepEqual(read(full(...pair), [pair[0]]).hidden, []);
    assert.deepEqual(read(full(...pair), [pair[1]]).order, early);
    assert.deepEqual(read(full(...pair), ['rdvToday', 'today', 'reclamationsOpen']).hidden, ['today', 'reclamationsOpen']);
  }
  assert.deepEqual(read(['rdvToday', 'today']).order.slice(0, 2), ['reclamationsOpen', 'today']);
  assert.deepEqual(read(['today', 'reclamationsOpen'], ['rdvToday']).hidden, []);
  // Relu après enregistrement : inchangé, l'ancien identifiant a disparu.
  const stored = toStoredPreferences(read(full('rdvToday', 'reclamationsOpen')), 4);
  assert.ok(!JSON.stringify(stored).includes('rdvToday'));
  assert.deepEqual(normalizePreferences(stored).order, stored.order);
  assert.equal(latestPreferences({ ...stored, updatedAt: 1 }, { order: full('rdvToday', 'reclamationsOpen'), updatedAt: 9 }).order.includes('rdvToday'), false);
  // Hors droits « réclamations », l'ancien identifiant ne donne rien.
  assert.ok(!visibleWidgets(read(['rdvToday']), module => module !== 'reclamations').includes('reclamationsOpen'));
});

test('préférences lues : valeurs inconnues ignorées, nouveaux widgets ajoutés, contenu invalide refusé', () => {
  const read = normalizePreferences({ preset: 'x', order: ['fieldTeam', 'ancien', 'fieldTeam'], hidden: ['ancien', 'today'], updatedAt: 5 });
  assert.equal(read.preset, 'custom');
  assert.equal(read.order[0], 'fieldTeam');
  assert.equal(read.order.length, ids.length);
  assert.deepEqual(read.hidden, ['today']);
  for (const invalid of [null, 'x', {}, { order: 'x' }]) assert.equal(normalizePreferences(invalid), null);
});

test('ancien ordre par défaut remplacé par le nouveau, ordre personnel conservé', () => {
  const order = ['reclamationsOpen', 'requestsPending', 'planning', 'fieldTeam', 'today', 'hoursWeek', 'activity'];
  assert.deepEqual(normalizePreferences({ preset: 'admin', order }).order, presetLayout('admin').order);
  assert.deepEqual(normalizePreferences({ preset: 'custom', order }).order, order);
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
  assert.deepEqual(sizes(presetLayout('admin').order), [2, 2, 2, 1]);
  assert.deepEqual(sizes(['hoursWeek', 'requestsPending', 'fieldTeam']), [1, 1, 1]);
  assert.deepEqual(layoutRows([]), []);
});

test('textes de l’accueil présents dans les 4 langues', () => {
  const keys = value => Object.entries(value).flatMap(([key, item]) => (typeof item === 'object' ? keys(item).map(sub => `${key}.${sub}`) : [key]));
  for (const lang of ['en', 'pt', 'ro']) {
    for (const group of ['widgets', 'customize']) {
      assert.deepEqual(keys(translations[lang].dashboard[group]), keys(translations.fr.dashboard[group]), `${lang} ${group}`);
    }
  }
  for (const id of ids) {
    assert.ok(translations.fr.dashboard.widgets[id], id);
    assert.ok(translations.fr.dashboard.customize.description[id], id);
  }
  for (const id of WIDGET_CATEGORIES) assert.ok(translations.fr.dashboard.customize.category[id], id);
});
