import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let Sheet;
let Widgets;
let layoutModule;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: Sheet } = await server.ssrLoadModule('/src/components/dashboard/DashboardCustomizeSheet.jsx'));
  ({ default: Widgets } = await server.ssrLoadModule('/src/components/dashboard/DashboardWidgets.jsx'));
  layoutModule = await server.ssrLoadModule('/src/utils/dashboardLayout.js');
});
after(async () => { await server.close(); });

const t = (key, params) => (params?.name ? `${key}[${params.name}]` : key);
const noop = () => {};
const renderSheet = (canAccess, layout = layoutModule.presetLayout('admin'), labels) => renderToStaticMarkup(React.createElement(Sheet, {
  t, layout, defaultPreset: 'admin', canAccess, labels, onSave: noop, onClose: noop,
}));
const renderWidgets = (ids, panels, reorder, extra) => renderToStaticMarkup(React.createElement(Widgets, {
  t, locale: 'fr-FR', ids, panels, reorder, counts: {}, hours: { days: [], total: 0 }, team: [], roleLabels: {}, onNavigate: noop, onCustomize: noop, ...extra,
}));

test('fenêtre : un widget hors droits n’apparaît pas dans la liste', () => {
  const html = renderSheet(module => ['dashboard', 'planning'].includes(module));
  for (const id of ['today', 'activity', 'planning']) assert.match(html, new RegExp(`dashboard\\.customize\\.description\\.${id}<`));
  for (const id of ['reclamationsOpen', 'requestsPending', 'hoursWeek', 'fieldTeam']) assert.ok(!html.includes(`.${id}`), id);
  // Catégorie sans widget permis : pas de filtre qui trahirait son existence.
  assert.ok(!html.includes('dashboard.customize.category.suivi'));
  assert.match(renderSheet(() => false), /dashboard\.customize\.none/);
});

test('fenêtre : une seule liste, poignée et flèches pour les actifs, bouton « Ajouter » pour les autres', () => {
  const html = renderSheet(() => true, layoutModule.removeWidget(layoutModule.presetLayout('admin'), 'planning'), { today: 'Mes actions' });
  assert.equal((html.match(/data-drag-handle/g) || []).length, 6);
  assert.equal((html.match(/customize\.moveUp\[/g) || []).length, 6);
  assert.equal((html.match(/customize\.moveDown\[/g) || []).length, 6);
  const lines = html.split('<li ').slice(1);
  assert.equal(lines.length, 7);
  assert.equal((html.match(/data-widget="reclamationsOpen"/g) || []).length, 1); // pas de doublon « RDV »
  assert.ok(!html.includes('rdvToday'));
  assert.equal((html.match(/aria-checked="true"/g) || []).length, 6);
  const last = lines.at(-1);
  assert.match(last, /data-widget="planning"/);
  assert.match(last, /aria-checked="false"/);
  assert.match(last, /dashboard\.customize\.add</);
  assert.ok(!last.includes('data-drag-handle'));
  assert.match(html, /md:max-w-4xl/);
  assert.match(html, /customize\.moveUp\[Mes actions\]/);
});

test('accueil : ordre choisi respecté, panneau sans contenu sans trou, une colonne sur mobile', () => {
  const panel = id => React.createElement('section', null, `panel-${id}`);
  const html = renderWidgets(['planning', 'today', 'activity', 'reclamationsOpen', 'requestsPending'], { planning: panel('planning'), today: null, activity: panel('activity') });
  assert.ok(html.indexOf('panel-planning') < html.indexOf('panel-activity'));
  assert.ok(html.indexOf('panel-activity') < html.indexOf('dashboard.widgets.reclamationsOpen'));
  assert.match(html, /md:grid-cols-2"/); // planning et activité partagent la rangée
  assert.ok(!/[" ]grid-cols-[2-9]/.test(html));
  assert.match(renderWidgets([], {}), /dashboard\.customize\.allHidden/);
  assert.ok(!renderWidgets(['today'], { today: null }).includes('allHidden'));
});

test('fenêtre : icône, aperçu, catégorie et format pour chaque widget permis, sans image à télécharger', () => {
  const html = renderSheet(() => true);
  const cards = html.split('<li ').slice(1);
  assert.equal(cards.length, layoutModule.DASHBOARD_WIDGETS.length);
  layoutModule.DASHBOARD_WIDGETS.forEach((widget, index) => {
    assert.match(cards[index], /<svg/, widget.id);
    assert.ok(cards[index].includes(`dashboard.customize.category.${widget.category}<`), widget.id);
    assert.ok(cards[index].includes(`>${layoutModule.widgetFormat(widget.id)}<`), widget.id);
  });
  assert.ok(!html.includes('<img'));
});

test('accueil : indicateurs sur fond pastel de leur module, disque blanc, chiffres tabulaires ; liseré sur les grandes cartes', () => {
  const html = renderWidgets(['reclamationsOpen', 'requestsPending', 'hoursWeek', 'fieldTeam'], {});
  const kpi = id => new RegExp(`data-kpi="${id}".*?</(button|section)>`).exec(html)?.[0] || '';
  for (const [id, tone] of [['reclamationsOpen', 'from-blue-100'], ['requestsPending', 'from-orange-100']]) {
    assert.ok(kpi(id).includes(tone), id);
    assert.match(kpi(id), /rounded-full bg-white/, id);
    assert.match(kpi(id), /tabular-nums/, id);
    assert.ok(kpi(id).indexOf(`dashboard.widgets.${id}`) < kpi(id).indexOf('tabular-nums'), id);
  }
  assert.match(html, /data-widget-mark="hoursWeek" class="[^"]*bg-indigo-500/);
  assert.match(html, /data-widget-mark="fieldTeam" class="[^"]*bg-emerald-600/);
  for (const id of ['dashboard-hours-title', 'dashboard-team-title']) assert.match(html, new RegExp(`aria-labelledby="${id}" class="[^"]*bg-white`), id);
});

const appointment = (id, extra = {}) => ({ id, date: '2026-12-24', isToday: false, time: '09:30', building: 'B', apartment: '12', summary: `résumé ${id}`, ...extra });

test('réclamations : chiffre d’abord, puis heure, logement et résumé des RDV', () => {
  const html = renderWidgets(['reclamationsOpen'], {}, null, {
    counts: { reclamationsOpen: 4 },
    appointments: { items: [appointment('a', { isToday: true }), appointment('b', { time: '', building: '' })], more: 2, overdue: 1 },
  });
  assert.match(html, /tabular-nums[^>]*>4</);
  assert.ok(html.indexOf('>4<') < html.indexOf('09:30'));
  for (const text of ['09:30', 'rdvDayToday', '>B - 12<', 'résumé a', 'rdvNoTime', '24 déc.', '>12<', 'rdvMore', 'rdvOverdue']) assert.ok(html.includes(text), text);
  assert.ok(!html.includes('rdvNone'));
  assert.ok(!/<button(?:(?!<\/button>).)*<button/.test(html)); // aucun bouton imbriqué
});

test('réclamations : sans RDV, une ligne sobre ; en réorganisation, un seul RDV', () => {
  const empty = renderWidgets(['reclamationsOpen'], {});
  assert.equal((empty.match(/rdvNone/g) || []).length, 1);
  assert.ok(!empty.includes('<ul'));
  const html = renderWidgets(['reclamationsOpen'], {}, reorderProps(), { appointments: { items: [appointment('a'), appointment('b')], more: 1, overdue: 1 } });
  assert.ok(html.includes('résumé a'));
  for (const text of ['résumé b', 'rdvMore', 'rdvOverdue']) assert.ok(!html.includes(text), text);
});

const reorderProps = (canAccess = () => true) => ({ layout: layoutModule.presetLayout('admin'), canAccess, onSave: noop, onClose: noop });

test('lecture normale : aucune poignée ni blocage du défilement sur les cartes', () => {
  const html = renderWidgets(['reclamationsOpen', 'hoursWeek', 'fieldTeam'], {});
  assert.ok(!html.includes('data-card-handle'));
  assert.ok(!html.includes('touch-none'));
});

test('réorganiser : poignée et flèches par carte, contenu inerte, touch-action limité aux poignées', () => {
  const html = renderWidgets(['reclamationsOpen'], { today: null, activity: 'a', planning: 'p' }, reorderProps());
  const count = pattern => (html.match(pattern) || []).length;
  assert.equal(count(/data-card-handle/g), 7);
  assert.equal(count(/touch-none/g), 7);
  assert.equal(count(/customize\.moveUp\[/g), 7);
  assert.equal(count(/customize\.moveDown\[/g), 7);
  assert.equal(count(/aria-disabled="true"/g), 2); // première carte vers le haut, dernière vers le bas
  assert.equal(count(/ inert=""/g), 6);
  assert.equal(count(/customize\.emptyNow/g), 1); // « À traiter » sans contenu : toujours déplaçable
  assert.match(html, /grid-cols-1/);
});

test('réorganiser : une carte hors droits n’existe pas', () => {
  const html = renderWidgets(['reclamationsOpen'], { today: 't', activity: 'a', planning: 'p' }, reorderProps(module => module !== 'planning' && module !== 'workers'));
  assert.equal((html.match(/data-card-handle/g) || []).length, 5);
  for (const id of ['planning', 'fieldTeam']) assert.ok(!html.includes(`"${id}"`), id);
});
