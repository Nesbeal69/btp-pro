import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NEUTRAL_TASK_STYLE, PLAN_COLORS, autoPlanColor, normalizePlanColor, planColor, planColorLegend, resolveTaskColor, taskColorKey, taskColorStyle,
} from './planColors.js';

test('palette : 8 couleurs BTP, identifiants uniques, classes complètes', () => {
  assert.deepEqual(PLAN_COLORS.map(color => color.id), ['blue', 'green', 'violet', 'orange', 'red', 'teal', 'amber', 'slate']);
  PLAN_COLORS.forEach(color => {
    assert.match(color.swatch, /^bg-[a-z]+-500$/);
    assert.match(color.cell, /^border-l-4 border-slate-200\/80 border-l-[a-z]+-500 bg-[a-z]+-(50|100)/);
    assert.match(color.block, /^border-l-4 border-slate-200\/80 bg-slate-50 border-l-[a-z]+-500$/);
  });
  assert.equal(normalizePlanColor('teal'), 'teal');
  assert.equal(normalizePlanColor('rose'), null);
  assert.equal(normalizePlanColor(undefined), null);
  assert.equal(planColor('inconnue').id, 'slate');
});

test('couleur strictement liée à la catégorie, rendu neutre sans catégorie', () => {
  assert.deepEqual(resolveTaskColor({ title: 'Pose radiateur', category: 'Radiateurs', color: 'red' }), { id: 'red', category: 'Radiateurs' });
  // Catégorie sans couleur valide : couleur par défaut déduite du nom de la catégorie (jamais du titre).
  assert.deepEqual(
    resolveTaskColor({ title: 'LGT 12', category: 'Radiateurs', color: 'inconnue' }),
    { id: autoPlanColor({ title: 'Radiateurs' }), category: 'Radiateurs' },
  );
  // Sans catégorie : aucune couleur, même avec un titre ou une ancienne couleur choisie.
  assert.equal(resolveTaskColor({ title: 'Pose radiateur' }), null);
  assert.equal(resolveTaskColor({ title: 'Pose radiateur', color: 'red' }), null);
  assert.equal(resolveTaskColor({ title: 'Purge', category: '   ' }), null);
  assert.equal(resolveTaskColor({}), null);
  assert.equal(resolveTaskColor(null), null);
  assert.equal(taskColorStyle({ title: 'Pose radiateur', color: 'red' }), NEUTRAL_TASK_STYLE);
  assert.doesNotMatch(NEUTRAL_TASK_STYLE.cell, /border-l-/);
  // Surface neutre lisible : bordure 1px nette et fond gris clair, sans couleur de catégorie.
  assert.match(NEUTRAL_TASK_STYLE.cell, /border-slate-300/);
  assert.match(NEUTRAL_TASK_STYLE.cell, /bg-slate-100/);
  assert.match(NEUTRAL_TASK_STYLE.block, /border-slate-300/);
  PLAN_COLORS.forEach(color => assert.notEqual(color.cell, NEUTRAL_TASK_STYLE.cell));
  assert.equal(taskColorStyle({ category: 'Colonnes', color: 'blue' }).id, 'blue');
});

test('couleur par défaut proposée pour un nom de catégorie : déterministe, sans lieu, chiffres ni accents', () => {
  assert.equal(taskColorKey({ title: 'Bât. 15 LGT 361 - Pose des nourrices' }), 'pose nourrices');
  assert.equal(taskColorKey({ title: 'LGT 12 – pose DES nourrices' }), 'pose nourrices');
  assert.equal(taskColorKey({ title: 'Équilibrage colonne' }), 'equilibrage colonne');
  assert.equal(taskColorKey({ description: 'Essais J5' }), 'essais');
  assert.equal(
    autoPlanColor({ title: 'Bât. 15 LGT 361 - Pose des nourrices' }),
    autoPlanColor({ title: 'Logement 2 : pose des nourrices' }),
  );
  // Stable d'un appel à l'autre, jamais l'ardoise (réservée aux tâches sans titre).
  const titles = ['Pose radiateur', 'Colonnes EU', 'Essais J5', 'J2 réception', 'Raccordement chaudière', 'Calorifugeage', 'Nettoyage'];
  titles.forEach(title => {
    const color = autoPlanColor({ title });
    assert.equal(color, autoPlanColor({ title }));
    assert.notEqual(color, 'slate');
  });
  assert.ok(new Set(titles.map(title => autoPlanColor({ title }))).size >= 3, 'les types de tâches se répartissent sur plusieurs couleurs');
  assert.equal(autoPlanColor({ title: '12 - 14' }), 'slate');
});

test('légende : uniquement les catégories présentes, sans entrée « Auto » ni tâches sans catégorie', () => {
  const legend = planColorLegend([
    { title: 'Pose radiateur', category: 'Radiateurs', color: 'red' },
    { title: 'Pose radiateur', category: 'radiateurs', color: 'red' },
    { title: 'Purge', category: 'Radiateurs', color: 'red' },
    { title: 'Dépose', category: 'Radiateurs', color: 'red' },
    { title: 'EC', category: 'Colonnes', color: 'blue' },
    { title: 'Nettoyage' },
    { title: 'Ancienne tâche colorée', color: 'teal' },
  ]);
  assert.deepEqual(legend, [
    { id: 'blue', category: 'Colonnes', count: 1, titles: ['EC'], more: 0 },
    { id: 'red', category: 'Radiateurs', count: 4, titles: ['Pose radiateur', 'Purge'], more: 1 },
  ]);
  assert.deepEqual(planColorLegend([]), []);
  assert.deepEqual(planColorLegend([{ title: 'Sans catégorie' }, { title: '' }]), []);
});
