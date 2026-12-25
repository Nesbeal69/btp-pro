import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { contrast } from '../../utils/wcagContrast.js';
import { translations } from '../../i18n/translations.js';
import { normalizePointage, summarizeWeek } from './pointageModel.js';

let server;
let Tab;
let bulk;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: Tab } = await server.ssrLoadModule('/src/components/pointage/PointageTab.jsx'));
  bulk = await server.ssrLoadModule('/src/components/pointage/TeamBulk.jsx');
});
after(() => server.close());

const noop = () => {};
const t = (key, params) => (params ? `${key}[${params.count ?? params.list ?? params.hours ?? params.name ?? ''}]` : key);
const today = '2026-12-23';
const week = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];
const day = (userId, date, extra = {}) => ({ firestoreId: `${userId}-${date}`, userId, date, status: 'Présent', hours: 8, state: 'submitted', ...extra });
const records = [
  day(1, week[0], { state: 'validated' }), day(1, week[1], { hours: 7.5 }), day(1, week[2], { status: 'Congés', hours: 0 }),
  day(1, '2026-12-02'), day(1, '2026-12-03'),
];
const workers = [{ key: '1', userId: 1, uid: 'u1', name: 'Karim Démo', teamId: 'a' }, { key: '2', userId: 2, uid: 'u2', name: 'Hugo Fictif', teamId: '' }];
const html = (component, props) => renderToStaticMarkup(React.createElement(component, { t, locale: 'fr-FR', today, ...props }));
const tab = props => html(Tab, { week: { year: 2026, week: 52 }, onWeekChange: noop, mode: 'team', records, draftScope: '', workers, teams: [{ id: 'a', name: 'Équipe A' }], showTeamFilter: true, actions: {}, ...props });
const count = (text, pattern) => (text.match(pattern) || []).length;
const rows = workers.map(worker => ({ worker, summary: summarizeWeek(records.filter(item => item.userId === worker.userId).map(normalizePointage), week, today) }));
const dialog = kind => html(bulk.BulkDialog, { kind, rows, columns: week.slice(0, 5), actions: {}, onClose: noop, onDone: noop });

test('onglet : en-tête clair, tableau, colonne du jour et rappel compact des journées anciennes', () => {
  const page = tab();
  assert.ok(!page.includes('from-slate-900'));
  assert.equal(count(page, /<tr data-worker=/g), 2);
  assert.equal(count(page, /<li data-worker-card=/g), 2);
  assert.equal(count(page, /aria-current="date"/g), 1);
  assert.ok(page.includes('attendance.olderShort[2]'));
  assert.ok(page.includes('attendance.hoursValue[15,5]'));
  assert.ok(!page.includes('role="toolbar"') && !page.includes('attendance.filter.rejected'));
  assert.equal(count(page, /<input type="checkbox"[^>]*disabled/g), 0);
});

test('compagnon : ni sélection, ni actions groupées, ni tableau d’équipe', () => {
  const page = tab({ mode: 'worker', workers: [], teams: [], showTeamFilter: false });
  for (const text of ['type="checkbox"', 'data-worker', 'role="toolbar"', 'attendance.olderShort']) assert.ok(!page.includes(text), text);
});

test('barre groupée : compteurs, actions sans objet désactivées', () => {
  const bar = html(bulk.BulkBar, { rows, onAction: noop, onClear: noop });
  for (const text of ['attendance.selectedWorkers[2]', 'attendance.validateCount[2]', 'attendance.fixMissing[2]']) assert.ok(bar.includes(text), text);
  assert.equal(count(bar, / disabled=""/g), 0);
  assert.equal(count(html(bulk.BulkBar, { rows: [rows[1]], onAction: noop, onClear: noop }), / disabled=""/g), 1);
});

test('fenêtres groupées : journées visées, heures proposées, journées déjà saisies écartées', () => {
  assert.equal(count(dialog('validate'), /<li /g), 2);
  const missing = dialog('missing');
  assert.equal(count(missing, /<li /g), 2);
  assert.equal(count(missing, /value="8"/g), 2);
  const away = dialog('away');
  assert.match(away, /data-day="2026-12-23" aria-pressed="true"/);
  assert.equal(count(away, /data-day="[^"]+" aria-pressed="true"/g), 1);
  assert.ok(away.includes('attendance.saveDays[1]') && away.includes('attendance.alreadyEntered[Karim Démo'));
});

test('WCAG AA et textes présents dans les 4 langues', () => {
  for (const [text, background] of [
    ['white', 'emerald-700'], ['emerald-950', 'emerald-100'], ['emerald-900', 'emerald-100'], ['emerald-800', 'emerald-50'], ['slate-700', 'emerald-50'],
    ['slate-600', 'emerald-50'], ['amber-800', 'emerald-50'], ['slate-700', 'slate-100'], ['slate-600', 'white'], ['slate-500', 'white'],
  ]) assert.ok(contrast(text, background) >= 4.5, `${text} sur ${background}`);
  const flat = (value, path = '') => (typeof value === 'object' ? Object.entries(value).flatMap(([key, item]) => flat(item, `${path}.${key}`)) : [path]);
  const keys = flat(translations.fr.attendance).sort();
  for (const lang of ['en', 'pt', 'ro']) assert.deepEqual(flat(translations[lang].attendance).sort(), keys, lang);
});

test('P1-01 : le chef d’équipe ne voit pas ses propres heures dans l’équipe, mais dans « Mes heures »', () => {
  const page = tab({ selfKey: '1' });
  assert.ok(page.includes('attendance.view.mine') && page.includes('attendance.view.team'));
  assert.ok(!page.includes('data-worker="1"') && page.includes('data-worker="2"'));
  assert.ok(!page.includes('attendance.olderShort'), 'ses journées anciennes ne sont plus à valider par lui');
  const admin = tab();
  assert.ok(admin.includes('data-worker="1"') && !admin.includes('attendance.view.mine'));
});
