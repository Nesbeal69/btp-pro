import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { contrast, gradientStops } from '../../utils/wcagContrast.js';
import { translations } from '../../i18n/translations.js';

let server;
let Page;
let Detail;
let styles;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
  ({ default: Page } = await server.ssrLoadModule('/src/components/requests/RequestsPage.jsx'));
  ({ default: Detail } = await server.ssrLoadModule('/src/components/requests/RequestDetailSheet.jsx'));
  styles = await server.ssrLoadModule('/src/components/requests/requestStyle.js');
});
after(() => server.close());

const noop = () => {};
const t = (key, params) => (params ? `${key}[${params.count ?? params.name}]` : key);
const req = (firestoreId, extra = {}) => ({ firestoreId, items: `article ${firestoreId}`, quantity: 7, urgency: 'Normal', status: 'En attente', requester: 'Karim Démo', requesterUid: 'karim', createdAt: '2026-12-20', ...extra });
const long = req('a', { items: 'COUDES Ø20 À SERTIR', quantity: 40, urgency: 'Critique', description: 'À poser avant la fermeture des cloisons', attachmentName: 'ref.png', attachmentData: 'data:image/png;base64,AAAA' });
const list = [long, req('b', { status: 'Validé / Commandé' }), req('c', { status: 'Validé / Commandé', receivedDate: '2026-12-22' })];
const admin = { canManage: true, receivingId: null, onStatus: noop, onReceive: noop, onDelete: noop };
const reader = { ...admin, canManage: false };
const render = props => renderToStaticMarkup(React.createElement(Page, {
  t, locale: 'fr-FR', requests: list, workers: [{ firestoreId: 'karim', firstName: 'Karim', name: 'Démo' }], status: 'all', onStatus: noop, worker: 'all', onWorker: noop,
  query: '', onQuery: noop, onAdd: noop, onSms: noop, actions: admin, ...props,
}));
const detail = (request, actions) => renderToStaticMarkup(React.createElement(Detail, { t, locale: 'fr-FR', request, actions, onClose: noop }));
const count = (html, pattern) => (html.match(pattern) || []).length;

test('page : trois indicateurs, dont « À réceptionner » et non les SMS', () => {
  const html = render();
  for (const [id, value] of [['pending', 1], ['urgent', 1], ['toReceive', 1]]) {
    assert.match(html, new RegExp(`data-kpi="${id}"(?:(?!</button>).)*tabular-nums[^>]*>${value}<`), id);
  }
  assert.equal(count(html, /data-kpi=/g), 3);
  assert.equal(count(html, /requests\.waitingSms/g), 1); // le bouton de l'en-tête seulement
});

test('liste : titre court, quantité ; précisions et pièce jointe réservées à la fiche', () => {
  const html = render();
  assert.equal(count(html, /<li data-request/g), 3);
  assert.ok(html.includes('>Coudes Ø20 à sertir<') && html.includes('</span>40<'));
  assert.ok(!html.includes('cloisons') && !html.includes('data:image'));
  const sheet = detail(long, admin);
  for (const text of ['COUDES Ø20 À SERTIR', 'À poser avant la fermeture des cloisons', 'ref.png', '<img src="data:image/png']) assert.ok(sheet.includes(text), text);
  assert.ok(!detail({ ...long, attachmentData: 'javascript:alert(1)' }, admin).includes('javascript:'));
});

test('droits : hors admin, ni statut modifiable, ni réception, ni suppression, ni SMS, ni choix du demandeur', () => {
  const html = render({ workers: null, onSms: null, actions: reader });
  assert.equal(count(html, /<select/g), 1); // filtre de statut
  for (const key of ['markReceived', 'waitingSms', 'deleteRequest', 'requester"']) assert.ok(!html.includes(`requests.${key}`), key);
  for (const request of list) {
    const sheet = detail(request, reader);
    for (const text of ['<select', 'requests.markReceived', 'requests.deleteRequest']) assert.ok(!sheet.includes(text), text);
  }
  assert.ok(html.includes('requests.newRequest'));
});

test('réception : proposée seulement pour une demande validée et pas encore reçue', () => {
  assert.equal(count(render(), /requests\.markReceived/g), 1);
  assert.ok(detail(list[1], admin).includes('requests.markReceived'));
  assert.ok(!detail(list[2], admin).includes('requests.markReceived'));
  assert.ok(render({ actions: { ...admin, receivingId: 'b' } }).includes('disabled'));
});

test('filtres et état vide', () => {
  assert.equal(count(render({ status: 'received' }), /<li data-request/g), 1);
  assert.ok(render({ query: 'zzz' }).includes('requests.noRequests'));
  assert.ok(!render().includes('requests.clearFilters') && render({ status: 'urgent' }).includes('requests.clearFilters'));
});

test('WCAG AA : textes lisibles sur les fonds ambre et orange', () => {
  for (const { surface, icon } of Object.values(styles.KPI_STYLES)) {
    assert.equal(gradientStops(surface).length, 2);
    for (const background of gradientStops(surface)) for (const text of ['slate-950', 'slate-700']) assert.ok(contrast(text, background) >= 4.5, `${text} sur ${background}`);
    assert.ok(contrast(icon.replace('text-', ''), 'white') >= 4.5, icon);
  }
  for (const { badge } of Object.values(styles.STATUS_STYLES)) {
    const [, background, text] = /bg-(\S+) text-(\S+)/.exec(badge);
    assert.ok(contrast(text, background) >= 4.5, badge);
  }
  for (const [text, background] of [['white', 'amber-700'], ['slate-700', 'amber-50'], ['emerald-800', 'white'], ['red-700', 'white'], ['slate-600', 'white']]) assert.ok(contrast(text, background) >= 4.5, `${text} sur ${background}`);
});

test('textes de Matériel présents dans les 4 langues', () => {
  const keys = Object.keys(translations.fr.requests).sort();
  for (const lang of ['en', 'pt', 'ro']) assert.deepEqual(Object.keys(translations[lang].requests).sort(), keys, lang);
  assert.equal(translations.fr.requests.toReceive, 'À réceptionner');
});
