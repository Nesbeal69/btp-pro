import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let Sheet;
let Widgets;
let Planning;
let layoutModule;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: Sheet } = await server.ssrLoadModule('/src/components/dashboard/DashboardCustomizeSheet.jsx'));
  ({ default: Widgets } = await server.ssrLoadModule('/src/components/dashboard/DashboardWidgets.jsx'));
  ({ default: Planning } = await server.ssrLoadModule('/src/components/dashboard/DashboardPlanning.jsx'));
  layoutModule = await server.ssrLoadModule('/src/utils/dashboardLayout.js');
});
after(async () => { await server.close(); });

const t = (key, params) => (params?.name ? `${key}[${params.name}]` : key);
const noop = () => {};
const plan = { targetName: 'Karim', files: [{ name: 'plan.pdf', data: 'x' }] };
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
  assert.ok(html.indexOf('panel-activity') < html.indexOf('data-kpi="reclamationsOpen"'));
  assert.match(html, /md:grid-cols-\[minmax\(0,2fr\)_minmax\(0,1fr\)\]"/); // planning (large) et activité partagent la rangée
  assert.ok(!/[" ]grid-cols-[2-9]/.test(html));
  assert.match(renderWidgets([], {}), /dashboard\.customize\.allHidden/);
  assert.ok(!renderWidgets(['today'], { today: null }).includes('allHidden'));
});

test('fenêtre : icône, aperçu, catégorie et format pour chaque widget permis, sans image à télécharger', () => {
  const html = renderSheet(() => true);
  const cards = html.split('<li ').slice(1);
  assert.equal(cards.length, layoutModule.DASHBOARD_WIDGETS.length);
  layoutModule.presetLayout('admin').order.map(layoutModule.dashboardWidget).forEach((widget, index) => {
    assert.match(cards[index], /<svg/, widget.id);
    assert.ok(cards[index].includes(`dashboard.customize.category.${widget.category}<`), widget.id);
    assert.ok(cards[index].includes(`>${layoutModule.widgetFormat(widget.id)}<`), widget.id);
  });
  assert.ok(!html.includes('<img'));
});

test('accueil : chiffre clé d’abord dans les indicateurs ; icône du module devant le nom des autres cartes', () => {
  const html = renderWidgets(['reclamationsOpen', 'requestsPending', 'hoursWeek', 'fieldTeam'], {});
  const kpi = id => new RegExp(`<(button|section)[^>]*data-kpi="${id}".*?</\\1>`).exec(html)?.[0] || '';
  for (const id of ['reclamationsOpen', 'requestsPending']) {
    assert.match(kpi(id), /app-panel/, id);
    assert.ok(kpi(id).indexOf('tabular-nums') < kpi(id).indexOf('dashboard.widgets.'), id); // le chiffre d'abord
  }
  for (const id of ['hoursWeek', 'fieldTeam']) assert.match(html, new RegExp(`data-widget-mark="${id}"`));
  for (const id of ['dashboard-hours-title', 'dashboard-team-title']) assert.match(html, new RegExp(`aria-labelledby="${id}" class="[^"]*app-panel`), id);
  assert.doesNotMatch(html, /linear-to|gradient/);
});

test('réclamations : total et nombre de RDV, bouton à part pour ceux du jour seulement', () => {
  const card = appointments => renderWidgets(['reclamationsOpen'], {}, null, { counts: { reclamationsOpen: 14 }, appointments });
  const html = card({ total: 11, today: 5 });
  assert.match(html, /tabular-nums[^>]*>14</);
  for (const text of ['rdvIncluded', 'rdvTodayCount']) assert.ok(html.includes(text), text);
  assert.equal((html.match(/<button/g) || []).length, 2);
  const later = card({ total: 6, today: 0 });
  assert.ok(later.includes('rdvNoneToday') && !later.includes('rdvTodayCount'));
  assert.equal((later.match(/<button/g) || []).length, 1);
  const none = card({ total: 0, today: 0 });
  assert.ok(none.includes('rdvNone<') && !none.includes('rdvIncluded') && !none.includes('rdvNoneToday'));
});

test('chaque carte ouvre son onglet ; aucun bouton imbriqué, les actions internes passent au-dessus', () => {
  const planning = React.createElement(Planning, { t, tasks: [{ title: 'Pose', plan }, { title: 'Essais', plan }], timeOf: () => '08:00 - 12:00', onOpenFile: noop, onOpenPlanning: noop });
  const html = renderWidgets(['reclamationsOpen', 'requestsPending', 'hoursWeek', 'fieldTeam', 'planning'], { planning }, null, { appointments: { total: 2, today: 1 } });
  assert.equal((html.match(/data-panel-open/g) || []).length, 4); // la carte Matériel est elle-même un bouton
  assert.equal((html.match(/app-panel-action/g) || []).length, 5);
  assert.ok(!/<button(?:(?!<\/button>).)*<button/.test(html));
  for (const tag of html.match(/<(?:button|a) [^>]*app-(?:key|choice|danger|cta|icon)[^>]*>/g)) assert.match(tag, /relative z-1/);
  assert.equal((html.match(/plan\.pdf/g) || []).length, 2); // document proposé une seule fois (title et aria-label)
});

test('équipe terrain : appel proposé seulement pour les numéros transmis', () => {
  const team = [{ uid: 'a', name: 'Karim', initials: 'K' }, { uid: 'b', name: 'Inès', initials: 'I' }];
  const html = renderWidgets(['fieldTeam'], {}, null, { team, phones: new Map([['a', '06 00 00 00 01']]) });
  assert.equal((html.match(/href="tel:/g) || []).length, 1);
  assert.ok(html.includes('tel:0600000001'));
  assert.ok(!renderWidgets(['fieldTeam'], {}, null, { team }).includes('tel:'));
});

test('« Réorganiser » est dans « Personnaliser », seulement s’il y a de quoi déplacer', () => {
  const sheet = canAccess => renderToStaticMarkup(React.createElement(Sheet, { t, layout: layoutModule.presetLayout('admin'), defaultPreset: 'admin', canAccess, onSave: noop, onReorder: noop, onClose: noop }));
  assert.match(sheet(() => true), /customize\.reorder</);
  assert.ok(!sheet(module => module === 'planning').includes('customize.reorder<'));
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
