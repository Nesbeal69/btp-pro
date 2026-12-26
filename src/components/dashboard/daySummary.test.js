import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let Summary;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: Summary } = await server.ssrLoadModule('/src/components/dashboard/DaySummary.jsx'));
});
after(async () => { await server.close(); });

const t = (key, params) => (params?.count === undefined ? key : `${key}[${params.count}]`);
const noop = () => {};
const plan = { targetName: 'Karim', files: [{ name: 'a.pdf', data: 'x' }, { name: 'b.pdf', data: 'x' }, { name: 'c.pdf', data: 'x' }] };
const render = props => renderToStaticMarkup(React.createElement(Summary, {
  t, locale: 'fr-FR', today: '2026-12-07', ids: ['planning', 'requestsPending', 'reclamationsOpen'],
  counts: { requestsPending: 3, reclamationsOpen: 4 }, appointments: { total: 0, today: 0 },
  tasks: [{ title: 'Pose', plan }, { title: 'Essais', plan }], timeOf: () => '08:00 - 17:00', slotLabel: slot => slot,
  onOpenFile: noop, onNavigate: noop, name: 'Marc', roleLabel: 'Chef', manager: false, projectCode: '', codeVisible: false, onToggleCode: noop, onCustomize: noop, ...props,
}));

test('résumé du jour : première tâche en détail, les autres comptées, deux documents puis le reste compté', () => {
  const html = render();
  assert.ok(html.includes('Pose') && !html.includes('Essais'));
  assert.ok(html.includes('planning.tasksToday[2]') && html.includes('planning.moreDocuments[1]'));
  assert.ok(html.includes('b.pdf') && !html.includes('c.pdf'));
  assert.ok(render({ tasks: [] }).includes('dashboard.noTask'));
  assert.ok(!/<button(?:(?!<\/button>).)*<button/.test(html));
});

test('résumé du jour : seulement les widgets permis et visibles, sans résumé vide', () => {
  const html = render({ ids: ['planning', 'today'] });
  assert.ok(html.includes('dashboard.todayPlanning') && !html.includes('data-kpi'));
  assert.ok(!render({ ids: ['today'] }).includes('dashboard.summary'));
});

test('résumé du jour : code projet et gestion réservés à qui les reçoit, code masqué par défaut', () => {
  assert.ok(!render().includes('dashboard.projectCode') && !render().includes('scope.projectManager'));
  const hidden = render({ manager: true, projectCode: 'CHT-1' });
  assert.ok(hidden.includes('dashboard.projectCode') && hidden.includes('scope.projectManager') && !hidden.includes('CHT-1'));
  assert.ok(render({ projectCode: 'CHT-1', codeVisible: true }).includes('CHT-1'));
});

test('bienvenue : un seul bouton Itinéraire (Google Maps ou Waze), seulement si le chantier a une adresse', () => {
  assert.ok(!/google|waze/.test(render()));
  const html = render({ address: '2 av. Y, Paris' });
  assert.ok(html.includes('2 av. Y, Paris') && html.includes('href="https://www.google.com/maps/search/') && html.includes('href="https://waze.com/ul?q='));
  assert.equal(html.match(/popoverTarget=/gi).length, 1);
});

test('résumé du jour : RDV du jour en orange et à part, sinon leur nombre', () => {
  assert.match(render({ appointments: { total: 6, today: 2 } }), /bg-orange-100[^>]*>.*rdvTodayCount\[2\]/);
  assert.ok(render({ appointments: { total: 6, today: 0 } }).includes('rdvIncluded[6]'));
  assert.ok(render().includes('dashboard.widgets.rdvNone'));
});

test('WCAG AA : couleurs de `.day-summary`', () => {
  const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
  // Téléphone, puis dès la tablette : les couleurs redéfinies remplacent les premières.
  const [phone, wide] = [...css.matchAll(/\.day-summary \{([^}]*)\}/g)].map(match => match[1]);
  assert.ok(wide);
  const luminance = hex => [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
    const value = parseInt(hex.slice(index * 2, index * 2 + 2), 16) / 255;
    return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  }, 0);
  for (const block of [phone, `${wide}${phone}`]) {
    const colour = name => luminance(new RegExp(`--color-${name}: #([0-9a-f]{6});`).exec(block)[1]);
    for (const name of ['cyan-600', 'cyan-700', 'blue-900', 'indigo-900']) assert.ok(1.05 / (colour(name) + 0.05) >= 4.5, name);
    assert.ok((colour('cyan-50') + 0.05) / (colour('cyan-800') + 0.05) >= 4.5);
  }
});
