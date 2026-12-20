import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAN_COLORS, autoPlanColor, normalizePlanColor, planColor, planColorLegend, resolveTaskColor, taskColorKey,
} from './planColors.js';

test('palette : 8 couleurs BTP, identifiants uniques, classes complètes', () => {
  assert.deepEqual(PLAN_COLORS.map(color => color.id), ['blue', 'green', 'violet', 'orange', 'red', 'teal', 'amber', 'slate']);
  PLAN_COLORS.forEach(color => {
    assert.match(color.swatch, /^bg-[a-z]+-500$/);
    assert.match(color.cell, /border-l-[a-z]+-500 bg-[a-z]+-(50|100)/);
    assert.match(color.block, /^border-l-[a-z]+-500$/);
  });
  assert.equal(normalizePlanColor('teal'), 'teal');
  assert.equal(normalizePlanColor('rose'), null);
  assert.equal(normalizePlanColor(undefined), null);
  assert.equal(planColor('inconnue').id, 'slate');
});

test('couleur choisie prioritaire, sinon repli automatique', () => {
  assert.deepEqual(resolveTaskColor({ title: 'Pose radiateur', color: 'red' }), { id: 'red', auto: false });
  const auto = resolveTaskColor({ title: 'Pose radiateur', color: 'couleur-invalide' });
  assert.equal(auto.auto, true);
  assert.equal(auto.id, autoPlanColor({ title: 'Pose radiateur' }));
  assert.deepEqual(resolveTaskColor({}), { id: 'slate', auto: true });
  assert.deepEqual(resolveTaskColor(null), { id: 'slate', auto: true });
});

test('repli déterministe : même type de tâche → même couleur, sans tenir compte du lieu, des chiffres ni des accents', () => {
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

test('légende : uniquement les couleurs présentes, dans l’ordre de la palette, avec exemples', () => {
  const legend = planColorLegend([
    { title: 'Pose radiateur', color: 'red' },
    { title: 'Pose radiateur', color: 'red' },
    { title: 'Purge', color: 'red' },
    { title: 'Dépose', color: 'red' },
    { title: 'Colonnes', color: 'blue' },
  ]);
  assert.deepEqual(legend, [
    { id: 'blue', category: null, count: 1, titles: ['Colonnes'], more: 0 },
    { id: 'red', category: null, count: 4, titles: ['Pose radiateur', 'Purge'], more: 1 },
  ]);
  assert.deepEqual(planColorLegend([]), []);
  assert.deepEqual(planColorLegend([{ title: '' }]), [{ id: 'slate', category: null, count: 1, titles: [], more: 0 }]);
});
