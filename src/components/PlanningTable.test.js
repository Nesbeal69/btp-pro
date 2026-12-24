import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { planRow } from '../utils/dispatchRows.js';

let server;
let PlanningTable;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  ({ default: PlanningTable } = await server.ssrLoadModule('/src/components/PlanningTable.jsx'));
});
after(() => server?.close());

const noop = () => {};
const rows = [
  planRow({
    firestoreId: 'mine', projectCode: 'CHT-1', date: '2026-12-15', assignedUserNames: ['Alice Test', 'Bruno Test'], teamId: 'a', files: [{ name: 'plan.pdf' }],
    tasksList: [
      { slotType: 'Matin', timeLabel: '08:00 - 12:00', title: 'LGT 12 - Radiateur', description: 'Attention au plancher', category: 'Chauffage', color: 'green' },
      { slotType: 'Après-midi', timeLabel: '13:00 - 17:00', title: 'Nettoyage' },
    ],
  }),
  planRow({ firestoreId: 'other', projectCode: 'CHT-2', date: '2026-12-16', targetName: 'Chloé Test', tasksList: [{ slotType: 'Journée', title: 'Peinture' }] }),
];
const render = props => renderToStaticMarkup(React.createElement(PlanningTable, {
  t: key => key, locale: 'fr-FR', rows, today: '2026-12-15', slotLabel: slot => slot, teamNames: new Map([['a', 'Équipe Nord']]),
  canManage: () => false, onOpenPdf: noop, onEdit: noop, onDuplicate: noop, onDelete: noop, ...props,
}));
const table = html => html.slice(html.indexOf('<table'), html.indexOf('</table>'));
const count = (html, pattern) => (html.match(pattern) || []).length;

test('tableau : colonnes, une ligne par tâche, destinataires et PDF une seule fois par feuille', () => {
  const html = table(render());
  for (const key of ['slot', 'team', 'lot', 'instruction']) assert.ok(html.includes(`planning.table.${key}`), key);
  assert.ok(!html.includes('planning.table.actions') && !html.includes('planning.table.project'));
  assert.equal(count(html, /<tbody/g), 2);
  assert.equal(count(html, /<tr/g), 4);
  assert.match(html, /<td rowSpan="2"|<td rowspan="2"/i);
  for (const text of ['08:00 - 12:00', '>LGT 12<', '>Radiateur<', 'Attention au plancher', 'Chauffage', 'plan.pdf', 'Équipe Nord', '>Nettoyage<']) assert.ok(html.includes(text), text);
  assert.equal(count(html, />Alice Test, Bruno Test</g), 1);
});

test('droits : actions seulement sur les feuilles gérables, « Dupliquer » seulement si le rôle crée', () => {
  assert.doesNotMatch(render(), /planning\.(editRoute|deleteCard|duplicate)/);
  const own = row => row.key === 'mine';
  const html = table(render({ canManage: own }));
  for (const label of ['planning.editRoute', 'planning.duplicate.title', 'planning.deleteCard']) assert.equal(count(html, new RegExp(`aria-label="${label}"`, 'g')), 1, label);
  assert.doesNotMatch(render({ canManage: own, onDuplicate: null }), /planning\.duplicate/);
});

test('mobile : un volet par feuille, celui du jour ouvert, mêmes droits', () => {
  const html = render({ canManage: row => row.key === 'mine' });
  const list = html.slice(html.indexOf('</table>'));
  assert.equal(count(list, /<details/g), 2);
  assert.equal(count(list, /<details[^>]* open/g), 1);
  assert.equal(count(list, /common\.edit/g), 1);
  assert.ok(list.includes('plan.pdf') && list.includes('LGT 12 - Radiateur'));
});

test('vue multi-chantiers : la colonne Chantier vient du projectCode de chaque ligne', () => {
  const html = table(render({ projectNames: new Map([['CHT-1', 'Résidence A']]) }));
  assert.ok(html.includes('planning.table.project') && html.includes('Résidence A') && html.includes('CHT-2'));
});
