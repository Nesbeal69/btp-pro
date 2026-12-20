import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let PlanCategoryField;
let PlanningPlanCard;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: PlanCategoryField } = await server.ssrLoadModule('/src/components/PlanCategoryField.jsx'));
  ({ default: PlanningPlanCard } = await server.ssrLoadModule('/src/components/PlanningPlanCard.jsx'));
});
after(async () => { await server.close(); });

const t = key => key;
const categories = [
  { id: 'radiateurs', name: 'Radiateurs', color: 'red', archived: false },
  { id: 'cycle logement', name: 'Cycle logement', color: 'teal', archived: true },
];
const render = task => renderToStaticMarkup(React.createElement(PlanCategoryField, {
  t, task, categories, onSelect() {}, onCreate() {}, onArchive() {},
}));

test('champ facultatif : saisie avec autocomplétion, liste fermée par défaut, aucune pastille de couleur', () => {
  const html = render({ title: 'Purge' });
  assert.match(html, /role="combobox"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /planning\.categories\.searchPlaceholder/);
  assert.match(html, /planning\.categories\.none/);
  assert.doesNotMatch(html, /role="listbox"/);
  assert.doesNotMatch(html, /role="radio"/, 'plus de rangée de couleurs dans le bloc tâche');
});

test('suggestion discrète depuis le titre, sans remplir le champ', () => {
  const html = render({ title: 'LGT 12 – Pose radiateur' });
  assert.match(html, /planning\.categories\.suggestion/);
  assert.match(html, />Radiateurs</);
  assert.match(html, /value=""/);
});

test('catégorie masquée toujours affichée sur une ancienne tâche', () => {
  const html = render({ title: 'LGT 12', category: 'Cycle logement', color: 'teal' });
  assert.match(html, /Cycle logement/);
  assert.match(html, /bg-teal-500/);
  assert.match(html, /planning\.categories\.clear/);
  assert.doesNotMatch(html, /planning\.categories\.suggestion/);
});

test('carte : catégorie affichée si renseignée ; « Dupliquer » seulement avec droits et action fournie', () => {
  const plan = {
    firestoreId: 'p1', date: '2026-12-15', assignedUserNames: ['Alice Test'], files: [],
    tasksList: [
      { slotType: 'Matin', timeLabel: '08:00', title: 'Logement 12', category: 'Radiateurs', color: 'red' },
      { slotType: 'Matin', timeLabel: '10:00', title: 'Logement 14' },
    ],
  };
  const card = props => renderToStaticMarkup(React.createElement(PlanningPlanCard, {
    t, plan, dateLabel: date => date, slotLabel: slot => slot, fallbackTimeLabel: () => '', onOpenPdf() {}, onEdit() {}, onDelete() {}, ...props,
  }));
  const html = card();
  assert.equal(html.split('Radiateurs').length - 1, 1);
  assert.match(html, /Logement 14/);
  assert.doesNotMatch(html, /planning\.duplicate\.action/, 'sans droits : aucune action');
  assert.doesNotMatch(card({ canManage: true }), /planning\.duplicate\.action/, 'sans droit de création : pas de « Dupliquer »');
  assert.match(card({ canManage: true, onDuplicate() {} }), /common\.edit[\s\S]*planning\.duplicate\.action[\s\S]*common\.delete/);
});

test('carte : tâche sans catégorie en rendu neutre, tâche classée avec la couleur de sa catégorie', () => {
  const plan = {
    firestoreId: 'p2', date: '2026-12-15', assignedUserNames: ['Alice Test'], files: [],
    tasksList: [
      { slotType: 'Matin', timeLabel: '08:00', title: 'Pose radiateur', color: 'red' },
      { slotType: 'Matin', timeLabel: '10:00', title: 'EC', category: 'Colonnes', color: 'blue' },
    ],
  };
  const html = renderToStaticMarkup(React.createElement(PlanningPlanCard, {
    t, plan, dateLabel: date => date, slotLabel: slot => slot, fallbackTimeLabel: () => '', onOpenPdf() {}, onEdit() {}, onDelete() {},
  }));
  assert.doesNotMatch(html, /border-l-red-500/, 'aucune couleur sans catégorie');
  assert.match(html, /border-l-4 [^"]*border-l-blue-500/);
  assert.match(html, /border-slate-300 bg-slate-100\/70/, 'surface neutre à bordure nette sans catégorie');
  assert.equal(html.split('border-l-4').length - 1, 1);
});
