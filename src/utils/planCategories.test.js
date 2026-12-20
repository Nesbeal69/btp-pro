import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addCategory, applyCategoryToTask, archivedCategories, categoriesStorageKey, categoryKey, findTaskCategory,
  matchCategories, normalizeCategoryName, parseCategories, serializeCategories, setCategoryArchived, suggestCategoryForTask, visibleCategories,
} from './planCategories.js';
import { planColorLegend, resolveTaskColor } from './planColors.js';

test('clé de stockage scopée par chantier, absente sans chantier', () => {
  assert.equal(categoriesStorageKey(' ch-01 '), 'btp.planCategories.v1.CH-01');
  assert.notEqual(categoriesStorageKey('CH-01'), categoriesStorageKey('CH-02'));
  assert.equal(categoriesStorageKey(''), null);
  assert.equal(categoriesStorageKey(null), null);
});

test('noms normalisés et comparés sans casse ni accents', () => {
  assert.equal(normalizeCategoryName('  Cycle   logement '), 'Cycle logement');
  assert.equal(normalizeCategoryName('x'.repeat(60)).length, 40);
  assert.equal(categoryKey('Électricité'), categoryKey('electricite'));
});

test('lecture tolérante du stockage local', () => {
  assert.deepEqual(parseCategories(null), []);
  assert.deepEqual(parseCategories('pas du json'), []);
  assert.deepEqual(parseCategories('{"name":"x"}'), []);
  const list = parseCategories(JSON.stringify([
    { name: 'Radiateurs', color: 'red' },
    { name: 'radiateurs', color: 'blue' },
    { name: '   ' },
    { name: 'Colonnes', color: 'inconnue' },
    { name: 'Cycle logement', color: 'teal', archived: true },
  ]));
  assert.deepEqual(list.map(item => [item.name, item.archived]), [['Radiateurs', false], ['Colonnes', false], ['Cycle logement', true]]);
  assert.equal(list[0].color, 'red');
  assert.ok(list[1].color, 'couleur inconnue remplacée par la couleur automatique');
  assert.deepEqual(parseCategories(serializeCategories(list)), list);
});

test('création à la volée : nom requis, doublon réutilisé et réaffiché', () => {
  assert.equal(addCategory([], { name: '  ', color: 'red' }).error, 'empty');
  let { list, category } = addCategory([], { name: 'Radiateurs', color: 'red' });
  assert.deepEqual(category, { id: 'radiateurs', name: 'Radiateurs', color: 'red', archived: false });
  list = setCategoryArchived(list, 'radiateurs', true);
  const again = addCategory(list, { name: 'RADIATEURS', color: 'blue' });
  assert.equal(again.existed, true);
  assert.equal(again.list.length, 1);
  assert.equal(again.category.color, 'red');
  assert.equal(again.category.archived, false);
});

test('masquer une catégorie la retire du choix sans casser les anciennes tâches', () => {
  let { list } = addCategory([], { name: 'Cycle logement', color: 'teal' });
  ({ list } = addCategory(list, { name: 'Colonnes', color: 'blue' }));
  const oldTask = applyCategoryToTask({ title: 'LGT 12', description: '' }, list[0]);
  list = setCategoryArchived(list, 'cycle logement', true);
  assert.deepEqual(visibleCategories(list).map(item => item.name), ['Colonnes']);
  assert.deepEqual(archivedCategories(list).map(item => item.name), ['Cycle logement']);
  assert.equal(findTaskCategory(list, oldTask).archived, true);
  assert.deepEqual(resolveTaskColor(oldTask), { id: 'teal', auto: false });
  // Catégorie inconnue sur cet appareil : reconstruite depuis la tâche elle-même.
  assert.deepEqual(findTaskCategory([], oldTask), { id: 'cycle logement', name: 'Cycle logement', color: 'teal', archived: false, local: false });
  list = setCategoryArchived(list, 'cycle logement', false);
  assert.equal(visibleCategories(list).length, 2);
});

test('catégorie facultative : sans choix, la tâche reste en « Auto »', () => {
  const task = { title: 'Pose radiateur', description: 'RDC', slotType: 'morning' };
  const categorised = applyCategoryToTask(task, { name: 'Radiateurs', color: 'red' });
  assert.deepEqual(categorised, { ...task, category: 'Radiateurs', color: 'red' });
  const cleared = applyCategoryToTask(categorised, null);
  assert.deepEqual(cleared, task);
  assert.equal(resolveTaskColor(cleared).auto, true);
  assert.equal(findTaskCategory([], task), null);
});

test('légende : entrée nommée par catégorie, rendu normal sans catégorie', () => {
  const legend = planColorLegend([
    { title: 'Pose', color: 'red', category: 'Radiateurs' },
    { title: 'Purge', color: 'red', category: 'radiateurs' },
    { title: 'Dépose', color: 'red' },
  ]);
  assert.deepEqual(legend, [
    { id: 'red', category: null, count: 1, titles: ['Dépose'], more: 0 },
    { id: 'red', category: 'Radiateurs', count: 2, titles: ['Pose', 'Purge'], more: 0 },
  ]);
});

test('autocomplétion : « ra » propose Radiateurs, début de nom avant contenu, masquées exclues', () => {
  const list = parseCategories([
    { name: 'Radiateurs', color: 'red' },
    { name: 'Colonnes radiales', color: 'blue' },
    { name: 'Brancards', color: 'amber' },
    { name: 'Ravalement', color: 'slate', archived: true },
  ]);
  assert.deepEqual(matchCategories(list, 'ra').map(item => item.name), ['Radiateurs', 'Colonnes radiales', 'Brancards']);
  assert.deepEqual(matchCategories(list, 'RAD').map(item => item.name), ['Radiateurs', 'Colonnes radiales']);
  assert.deepEqual(matchCategories(list, 'zz'), []);
  assert.equal(matchCategories(list, '').length, 3);
  assert.equal(matchCategories(list, '', 2).length, 2);
});

test('suggestion depuis le titre, sans écraser une catégorie déjà choisie', () => {
  const list = parseCategories([
    { name: 'Radiateurs', color: 'red' },
    { name: 'Colonnes', color: 'blue' },
    { name: 'Colonnes EC', color: 'teal' },
    { name: 'Cycle logement', color: 'violet', archived: true },
  ]);
  assert.equal(suggestCategoryForTask(list, { title: 'Bât. 15 LGT 361 – Pose radiateur' })?.name, 'Radiateurs');
  assert.equal(suggestCategoryForTask(list, { title: 'Colonnes EC cage B' })?.name, 'Colonnes EC');
  assert.equal(suggestCategoryForTask(list, { title: 'Purge' }), null);
  assert.equal(suggestCategoryForTask(list, { title: 'Cycle logement 12' }), null, 'catégorie masquée jamais suggérée');
  assert.equal(suggestCategoryForTask(list, { title: 'Pose radiateur', category: 'Colonnes' }), null);
  assert.equal(suggestCategoryForTask(list, { title: '' }), null);
});
