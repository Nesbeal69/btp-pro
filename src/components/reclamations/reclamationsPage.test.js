import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { contrast } from '../../utils/wcagContrast.js';
import { translations } from '../../i18n/translations.js';

let server;
let Page;
let Detail;
let styles;
let STAT_TONES;
let unitHistory;
let History;
let Update;
let Countdown;
let origin;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: Page } = await server.ssrLoadModule('/src/components/reclamations/ReclamationsPage.jsx'));
  ({ default: Detail } = await server.ssrLoadModule('/src/components/reclamations/ReclamationDetailSheet.jsx'));
  ({ default: Update } = await server.ssrLoadModule('/src/components/reclamations/ReclamationUpdateSheet.jsx'));
  ({ default: Countdown } = await server.ssrLoadModule('/src/components/ui/DeletionCountdown.jsx'));
  origin = await server.ssrLoadModule('/src/utils/reclamationQuitus.js');
  styles = await server.ssrLoadModule('/src/components/reclamations/reclamationStyle.js');
  ({ STAT_TONES } = await server.ssrLoadModule('/src/components/ui/StatStrip.jsx'));
  ({ default: History } = await server.ssrLoadModule('/src/components/reclamations/ReclamationHistorySheet.jsx'));
  ({ unitHistory } = await server.ssrLoadModule('/src/utils/reclamations.js'));
});
after(async () => { await server.close(); delete globalThis.window; });

const today = '2026-12-23';
const noop = () => {};
const t = (key, params) => (params ? `${key}[${params.count ?? params.name}]` : key);
const rec = (firestoreId, apartment, extra = {}) => ({ firestoreId, building: 'B', apartment, urgency: 'Normal', status: 'À faire', observation: `texte ${firestoreId}`, createdAt: '2026-12-01T08:00:00.000Z', ...extra });
const active = [
  rec('fuite', '12', { urgency: 'Critique', hasRdv: true, rdvDate: today, rdvTime: '09:30', passages: [{ date: '2026-12-21T10:00:00.000Z', status: 'Occupant absent', details: 'Interphone muet', author: 'Équipe A' }] }),
  rec('joint', '12'), rec('froid', '21', { urgency: 'Urgent', hasRdv: true, rdvDate: '2026-12-20', rdvTime: '14:00' }),
];
const all = () => true;
const none = () => false;
const rights = { canUpdate: all, onUpdate: noop, canEdit: all, onEdit: noop, canArchive: true, onArchive: noop, canRestore: true, onRestore: noop, onOpen: noop, quitusAction: item => (item.quitusId ? 'open' : 'create'), onQuitus: noop };
const readOnly = { ...rights, canUpdate: none, canEdit: none, canArchive: false, canRestore: false, quitusAction: () => 'none' };
const agenda = { month: { label: 'décembre 2026', cells: [null, { day: 23, dateString: today }, { day: 20, dateString: '2026-12-20' }] }, counts: { [today]: 1, '2026-12-20': 1 }, appointments: [active[2], active[0]], overdue: [active[2]], selectedDate: today, dateLabel: 'Mercredi 23', onSelect: noop, onMonth: noop, onGoTo: noop };
const render = (props = {}, display) => {
  globalThis.window = { localStorage: { getItem: () => (display ? JSON.stringify(display) : null), setItem: () => { throw new Error('aucune écriture au rendu'); } } };
  return renderToStaticMarkup(React.createElement(Page, {
    t, locale: 'fr-FR', today, active, archived: [rec('vieux', '7', { archivedAt: '2026-12-02' })], view: 'cards', onView: noop, query: '', onQuery: noop, status: 'À faire', onStatus: noop,
    canAdd: true, onAdd: noop, actions: rights, teamLabels: () => ['Équipe A'], agenda, ...props,
  }));
};
const count = (html, pattern) => (html.match(pattern) || []).length;

test('page : trois indicateurs, onglets, recherche et deux sélecteurs indépendants', () => {
  const html = render();
  for (const [id, value] of [['urgent', 2], ['open', 3], ['rdvToday', 1]]) {
    assert.match(html, new RegExp(`data-kpi="${id}"(?:(?!</button>).)*tabular-nums[^>]*>${value}<`), id);
  }
  for (const key of ['reports', 'agenda', 'archives', 'byUnit', 'byUrgency', 'cards', 'list']) assert.ok(html.includes(`complaints.${key}`), key);
  assert.equal(count(html, /role="group"/g), 2);
  assert.match(html, /aria-pressed="true"[^>]*>\s*complaints\.byUnit/);
});

test('cartes : une par lieu, RDV et retard, historique replié, grille à une colonne sur mobile', () => {
  const html = render({}, { grouping: 'unit', layout: 'cards' });
  assert.equal(count(html, /<article data-entry/g), 2);
  assert.ok(html.includes('Texte fuite') && !html.includes('Texte joint'));
  assert.ok(html.includes('complaints.more[1]'));
  assert.ok(html.includes('09:30') && html.includes('complaints.rdvLate'));
  assert.match(html, /<details(?![^>]*open)/);
  assert.match(html, /grid-cols-1 gap-3 md:grid-cols-2/);
});

test('liste : une ligne par lieu, titre court, détail réservé à la fiche', () => {
  const byUnit = render({}, { grouping: 'unit', layout: 'list' });
  assert.equal(count(byUnit, /<li data-entry/g), 2);
  assert.ok(!byUnit.includes('<article'));
  for (const text of ['truncate', 'complaints.history[1]', 'complaints.update', '>complaints.columnZone</span>', '>complaints.columnUnit</span>', '>complaints.columnStatus</span>', 'complaints.statusOpen', 'complaints.columnTitle', '>B</span>', '>12</span>', 'complaints.rdvLateShort', '09:30', 'complaints.total[3]']) assert.ok(byUnit.includes(text), text);
  const byUrgency = render({}, { grouping: 'urgency', layout: 'list' });
  assert.equal(count(byUrgency, /<li data-entry/g), 3);
  assert.equal(count(byUrgency, /<h3 id="reclamations-/g), 3);
  assert.equal(count(render({}, { grouping: 'urgency', layout: 'cards' }), /<article data-entry/g), 3);
});

test('archives : date de suppression en liste, en carte et dans la fiche, jamais hors archives', () => {
  const archived = [rec('vieux', '7', { archivedAt: '2027-03-01T10:00:00.000Z' })];
  for (const layout of ['cards', 'list']) assert.match(render({ view: 'archives', archived }, { layout }), /complaints\.archivesHint/);
  assert.match(render({ view: 'archives', archived }, { layout: 'list' }), /complaints\.columnDeletion.*data-deletion="later"/);
  assert.match(render({ view: 'archives', archived }, { layout: 'cards' }), /data-deletion="later"/);
  const countdown = now => renderToStaticMarkup(React.createElement(Countdown, { t: (key, params) => `${key}:${params?.count ?? params?.date ?? ''}`, locale: 'fr-FR', date: new Date('2027-03-31T10:00:00.000Z'), now: Date.parse(now) }));
  assert.match(countdown('2027-03-20T10:00:00.000Z'), /text-slate-700.*common\.daysLeft:11.*31\/03\/2027/);
  assert.match(countdown('2027-03-21T10:00:00.000Z'), /text-red-800.*common\.daysLeft:10/);
  assert.match(countdown('2027-04-01T00:00:00.000Z'), /text-red-800.*common\.deletionTonight/);
  assert.doesNotMatch(render({}, { layout: 'list' }), /columnDeletion|data-deletion|archivesHint/);
});

test('droits : aucune action interdite proposée, ni sur la page ni dans le détail', () => {
  for (const layout of ['cards', 'list']) {
    const html = render({ actions: readOnly, canAdd: false }, { grouping: 'unit', layout });
    for (const key of ['add', 'update', 'archive<', 'restore']) assert.ok(!html.includes(`complaints.${key}`), key);
    assert.ok(!render({ view: 'archives', actions: readOnly }, { layout }).includes('complaints.restore'));
    assert.ok(render({ view: 'archives' }, { layout }).includes('complaints.restore'));
  }
  assert.ok(!render({ view: 'agenda', actions: readOnly }).includes('complaints.editAppointment'));
  const detail = actions => renderToStaticMarkup(React.createElement(Detail, { t, locale: 'fr-FR', today, item: active[0], archived: false, actions, teamLabels: () => ['Équipe A'], onHistory: noop, onClose: noop }));
  for (const key of ['update', 'edit<', 'archive<', 'restore']) assert.ok(!detail(readOnly).includes(`complaints.${key}`), key);
  const full = detail(rights);
  for (const text of ['Texte fuite', 'Équipe A', 'complaints.archive<', 'complaints.placeHistoryOpen']) assert.ok(full.includes(text), text);
  assert.ok(!full.includes('complaints.restore'));
  // Une seule réclamation : ni l'autre signalement du lieu, ni les passages, réservés à l'historique.
  assert.ok(!full.includes('exte joint') && !full.includes('Interphone muet'));
  assert.deepEqual([...full.matchAll(/data-section="(\w+)"/g)].map(match => match[1]), ['incident', 'contact', 'quitus']);
});

test('historique du lieu : en cours, résolues et archivées de ce lieu seulement, de la plus récente à la plus ancienne', () => {
  const archived = [rec('vieux', '12', { archivedAt: '2026-12-02', status: 'Fait', createdAt: '2026-06-01T08:00:00.000Z' }), rec('ailleurs', '7')];
  const entries = unitHistory([active[1], active[2], { ...active[0], createdAt: '2026-12-05T08:00:00.000Z' }], archived, active[1]);
  assert.deepEqual(entries.map(({ item, archived: old }) => [item.firestoreId, old]), [['fuite', false], ['joint', false], ['vieux', true]]);
  const html = renderToStaticMarkup(React.createElement(History, { t, locale: 'fr-FR', entries, currentId: 'joint', onOpen: noop, onClose: noop }));
  for (const text of ['Interphone muet', 'complaints.absent', 'complaints.noPassage', 'complaints.archivedTag', 'complaints.currentOne']) assert.ok(html.includes(text), text);
  assert.equal(count(html, /complaints\.openOne/g), 2);
});

test('texte long et disponibilité : visibles dans la fiche seulement', () => {
  const observation = 'FUITE SOUS ÉVIER. Le meuble est mouillé. Dispo le matin.';
  const items = [rec('long', '5', { observation })];
  const html = render({ active: items }, { layout: 'list' });
  assert.ok(html.includes('>Fuite sous évier<') && html.includes('complaints.availabilityNoted'));
  assert.ok(!html.replaceAll(/title="[^"]*"/g, '').includes('meuble'));
  const sheet = renderToStaticMarkup(React.createElement(Detail, { t, locale: 'fr-FR', today, item: items[0], archived: false, actions: rights, teamLabels: () => [], onHistory: noop, onClose: noop }));
  for (const text of ['>Fuite sous évier<', observation, 'complaints.incident', 'complaints.availabilityContact', '>Dispo le matin.<']) assert.ok(sheet.includes(text), text);
});

test('vocabulaire : ni logement ni bâtiment dans les textes de la page, de l’accueil et de la vitrine', () => {
  const texts = value => (typeof value === 'string' ? [value] : Object.values(value).flatMap(texts));
  for (const section of ['complaints', 'dashboard', 'landing']) {
    const found = texts(translations.fr[section]).filter(text => /logement|b[âa]timent|\bbât\b|appartement/i.test(text));
    assert.deepEqual(found, [], section);
  }
});

test('quitus lié : badge partout, bouton dans la fiche selon les droits, photo téléchargée dans l’historique seulement', () => {
  const passages = [{ date: '2026-12-21T10:00:00.000Z', status: 'Fait', details: 'ok', photoPath: 'reclamations/C/a/p.jpg' }];
  const detail = (item, actions = rights, archived = false) => renderToStaticMarkup(React.createElement(Detail, { t, locale: 'fr-FR', today, item, archived, actions, teamLabels: () => [], onHistory: noop, onClose: noop }));
  const linked = rec('a', '1', { quitusId: 'q', quitusStatus: 'signed', passages });
  for (const layout of ['list', 'cards']) {
    const html = render({ active: [linked] }, { layout });
    assert.ok(html.includes('complaints.quitus.signed') && !html.includes('animate-spin'), layout);
  }
  const open = detail(linked);
  assert.ok(open.includes('complaints.quitus.open') && open.includes('complaints.quitus.signed') && !open.includes('animate-spin'));
  assert.ok(renderToStaticMarkup(React.createElement(History, { t, locale: 'fr-FR', entries: unitHistory([linked], [], linked), currentId: 'a', onOpen: noop, onClose: noop })).includes('animate-spin'));
  // Photo jointe au signalement : visible dès la fiche.
  assert.ok(detail(rec('b', '2', { photoPath: 'reclamations/C/b/p.jpg' })).includes('complaints.reportPhoto'));
  assert.ok(!detail(rec('b', '2')).includes('complaints.reportPhoto'));
  assert.ok(detail(rec('b', '2')).includes('complaints.quitus.create'));
  assert.ok(detail(rec('b', '2', { quitusId: 'q', quitusStatus: 'draft' })).includes('complaints.quitus.draft'));
  assert.ok(!detail(rec('b', '2'), readOnly).includes('data-complaint-quitus'));
  const seen = detail(linked, readOnly);
  assert.ok(seen.includes('complaints.quitus.signed') && !seen.includes('complaints.quitus.open'));
});

test('mise à jour en « Fait » : enregistrer reste toujours possible, signer d’abord est proposé si le quitus attend', () => {
  const sheet = (item, draft = {}, quitusAction = 'create') => renderToStaticMarkup(React.createElement(Update, { t, item, draft: { id: item.firestoreId, status: 'Fait', details: '', photo: null, ...draft }, quitusAction, onChange: noop, onSave: noop, onQuitus: noop, onCancel: noop, onClose: noop }));
  const none = sheet(rec('a', '1'));
  assert.ok(none.includes('complaints.closeWithQuitus') && none.includes('complaints.saveUpdate') && none.includes('type="file"'));
  const waiting = sheet(rec('a', '1', { quitusId: 'q', quitusStatus: 'draft' }), {}, 'open');
  for (const key of ['closeAnyway', 'signFirst', 'quitusUnsigned<']) assert.ok(waiting.includes(`complaints.${key}`), key);
  const signed = sheet(rec('a', '1', { quitusId: 'q', quitusStatus: 'signed' }), {}, 'open');
  assert.ok(signed.includes('complaints.quitusReady') && signed.includes('complaints.saveUpdate') && !signed.includes('signFirst'));
  for (const html of [sheet(rec('a', '1', { quitusId: 'q', quitusStatus: 'draft' }), { status: 'Occupant absent' }, 'open'), sheet(rec('a', '1'), {}, 'none')]) {
    assert.ok(html.includes('complaints.saveUpdate') && !/closeWithQuitus|closeAnyway|signFirst/.test(html));
  }
});

test('origine d’un quitus : référence, lieu et photo la plus récente, ou celle de la mise à jour en cours', () => {
  const item = rec('abcd-1234-ef', '12', { projectCode: 'C', clientName: 'Mme L', floor: '3', observation: 'Bonjour, fuite sous évier. Dispo le matin.', quitusFolderId: 'f', passages: [{ status: 'x' }, { photoPath: 'recent' }, { photoPath: 'ancien' }] });
  const made = origin.reclamationOrigin(item, { t: (key, { ref }) => `R ${ref}` });
  assert.equal(made.title, 'R ABCD1234 · Fuite sous évier');
  assert.deepEqual(made.place, { client: 'Mme L', building: 'B', floor: '3', apartment: '12' });
  assert.deepEqual([made.photo, made.folderId, made.observation], [{ path: 'recent', after: false }, 'f', item.observation]);
  const blob = {};
  assert.equal(origin.reclamationOrigin(item, { t, photoBlob: blob }).photo.blob, blob);
  assert.equal(origin.reclamationOrigin(rec('x', '1'), { t }).photo, null);
  // Photo du signalement : toujours « avant », à part de celle d'une intervention.
  assert.equal(made.reportPhoto, null);
  const reported = origin.reclamationOrigin({ ...item, photoPath: 'signalement' }, { t, photoBlob: blob, photoStatus: 'Fait' });
  assert.deepEqual([reported.reportPhoto, reported.photo.after], [{ path: 'signalement', after: false }, true]);
});

test('agenda et états vides', () => {
  const html = render({ view: 'agenda' });
  assert.ok(html.includes('Texte fuite') && !html.includes('Texte froid')); // jour choisi seulement
  assert.ok(html.includes('complaints.viewDelays[1]') && html.includes('type="search"'));
  assert.equal(count(html, /role="group"/g), 0);
  assert.ok(render({ active: [] }).includes('complaints.noFound'));
  assert.ok(render({ view: 'archives', archived: [] }).includes('complaints.noArchived'));
});

test('WCAG AA : textes lisibles sur les indicateurs, les badges et les encarts RDV', () => {
  for (const { tone } of Object.values(styles.KPI_STYLES)) {
    const { edge, icon } = STAT_TONES[tone];
    assert.ok(contrast(icon.replace('text-', ''), 'white') >= 4.5, icon);
    assert.ok(edge.startsWith('border-l-'), edge);
  }
  for (const badge of [...Object.values(styles.URGENCY_STYLES).map(style => style.badge), ...Object.values(styles.STATUS_STYLES), ...Object.values(styles.QUITUS_STYLES)]) {
    const [, background, text] = /bg-(\S+) text-(\S+)/.exec(badge);
    assert.ok(contrast(text, background) >= 4.5, badge);
  }
  for (const [text, background] of [['red-800', 'red-50'], ['blue-800', 'blue-50'], ['red-800', 'red-100'], ['blue-800', 'blue-100'], ['white', 'blue-700'], ['slate-600', 'white'], ['slate-700', 'slate-200']]) {
    assert.ok(contrast(text, background) >= 4.5, `${text} sur ${background}`);
  }
});

test('textes de la page présents dans les 4 langues', () => {
  const keys = Object.keys(translations.fr.complaints).sort();
  for (const lang of ['en', 'pt', 'ro']) assert.deepEqual(Object.keys(translations[lang].complaints).sort(), keys, lang);
  for (const lang of ['en', 'pt', 'ro']) assert.deepEqual(Object.keys(translations[lang].complaints.quitus), Object.keys(translations.fr.complaints.quitus), lang);
  assert.ok(keys.includes('byUrgency'));
});
