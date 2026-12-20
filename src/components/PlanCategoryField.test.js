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

test('champ catégorie replié et facultatif : « aucune » sans catégorie', () => {
  const html = render({ title: 'Pose radiateur' });
  assert.match(html, /planning\.categories\.label/);
  assert.match(html, /planning\.categories\.none/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /Radiateurs/, 'liste repliée par défaut');
});

test('catégorie masquée toujours affichée sur une ancienne tâche', () => {
  const html = render({ title: 'LGT 12', category: 'Cycle logement', color: 'teal' });
  assert.match(html, /Cycle logement/);
  assert.match(html, /bg-teal-500/);
  assert.match(html, /planning\.categories\.clear/);
});

test('carte : nom de catégorie affiché si renseigné, rendu normal sinon', () => {
  const plan = {
    firestoreId: 'p1', date: '2026-12-15', assignedUserNames: ['Alice Test'], files: [],
    tasksList: [
      { slotType: 'Matin', timeLabel: '08:00', title: 'Logement 12', category: 'Radiateurs', color: 'red' },
      { slotType: 'Matin', timeLabel: '10:00', title: 'Logement 14' },
    ],
  };
  const html = renderToStaticMarkup(React.createElement(PlanningPlanCard, {
    t, plan, dateLabel: date => date, slotLabel: slot => slot, fallbackTimeLabel: () => '', onOpenPdf() {}, onEdit() {}, onDelete() {},
  }));
  assert.equal(html.split('Radiateurs').length - 1, 1);
  assert.match(html, /Logement 14/);
});
