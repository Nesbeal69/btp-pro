import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let PlanningPlanCard;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: PlanningPlanCard } = await server.ssrLoadModule('/src/components/PlanningPlanCard.jsx'));
});
after(async () => { await server.close(); });

const t = key => key;
const plan = {
  firestoreId: 'p1',
  date: '2026-12-15',
  assignedUserNames: ['Alice Test', 'Bruno Test'],
  tasksList: [
    { slotType: 'Matin', timeLabel: '08:00 - 12:00', title: 'Logement 12', description: 'Pose radiateur' },
    { slotType: 'Après-midi', timeLabel: '13:00 - 17:00', title: 'Logement 14' },
  ],
  files: [{ name: 'plan.pdf', data: 'x' }],
};
const render = props => renderToStaticMarkup(React.createElement(PlanningPlanCard, {
  t, plan, dateLabel: date => `D:${date}`, slotLabel: slot => slot, fallbackTimeLabel: () => '', onOpenPdf() {}, onEdit() {}, onDelete() {}, ...props,
}));

test('carte : tous les destinataires d’une feuille partagée, chaque créneau, logement, détail et PDF', () => {
  const html = render({});
  assert.match(html, /planning\.for <strong[^>]*>Alice Test, Bruno Test<\/strong>/);
  assert.match(html, /D:2026-12-15/);
  assert.match(html, /08:00 - 12:00<\/p><p[^>]*>Matin</);
  assert.match(html, /Logement 12/);
  assert.match(html, /Pose radiateur/);
  assert.match(html, /13:00 - 17:00<\/p><p[^>]*>Après-midi</);
  assert.match(html, /plan\.pdf/);
  assert.match(html, /planning\.openPdf/);
});

test('carte : Modifier / Supprimer seulement avec le droit, mise en colonne en mode « stacked »', () => {
  assert.doesNotMatch(render({}), /common\.edit|common\.delete/);
  const managed = render({ canManage: true, stacked: true, isToday: true });
  assert.match(managed, /common\.edit/);
  assert.match(managed, /common\.delete/);
  assert.match(managed, /planning\.matrix\.today/);
  assert.doesNotMatch(managed, /md:flex-row|md:w-72/);
  assert.match(render({}), /md:flex-row/);
});
