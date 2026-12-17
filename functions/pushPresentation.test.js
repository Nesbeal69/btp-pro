const assert = require('node:assert/strict');
const test = require('node:test');
const { pushPresentation, truncateUtf8 } = require('./pushPresentation');

const base = { projectCode: 'CH-1', language: 'fr', title: 'Nouvelle demande de matériel', message: 'Reda a demandé : Vis (x3)' };

test('each module gets its discreet prefix, reminders take the alarm clock', () => {
  const titles = ['planning', 'requests', 'reclamations', 'tools', 'security']
    .map(tabName => pushPresentation({ notification: { ...base, tabName } }).title);
  assert.deepEqual(titles.map(title => title.split(' ')[0]), ['📅', '📦', '⚠️', '🔧', '🦺']);
  assert.equal(pushPresentation({ notification: { ...base, tabName: 'planning', scheduledReminder: true } }).title,
    '⏰ Nouvelle demande de matériel');
  assert.equal(pushPresentation({ notification: { ...base, tabName: 'workers' } }).title, 'Nouvelle demande de matériel');
});

test('the site name opens the message, with the code as fallback and no repetition', () => {
  assert.equal(pushPresentation({ notification: { ...base, tabName: 'requests' }, projectName: 'Résidence Les Pins' }).body,
    'Résidence Les Pins · Reda a demandé : Vis (x3)');
  assert.equal(pushPresentation({ notification: { ...base, tabName: 'requests' } }).body, 'CH-1 · Reda a demandé : Vis (x3)');
  assert.equal(pushPresentation({ notification: { ...base, message: 'CH-1 · 08:00 — Pose', tabName: 'planning' } }).body,
    'CH-1 · 08:00 — Pose');
});

test('reminders are urgent and short-lived, other pushes stay normal', () => {
  assert.deepEqual(pushPresentation({ notification: { ...base, tabName: 'reclamations', scheduledReminder: true } }).headers,
    { TTL: '300', Urgency: 'high' });
  assert.deepEqual(pushPresentation({ notification: { ...base, tabName: 'reclamations' } }).headers,
    { TTL: '3600', Urgency: 'normal' });
});

test('missing texts fall back to the app name and a message in the recipient language', () => {
  const empty = pushPresentation({ notification: { projectCode: 'CH-1', tabName: 'tools', language: 'pt' } });
  assert.equal(empty.title, '🔧 BÂTIR+ PRO');
  assert.equal(empty.body, 'CH-1 · Tem uma nova notificação.');
  assert.equal(empty.language, 'pt');
});

test('long texts are cut on UTF-8 boundaries', () => {
  const cut = truncateUtf8('é'.repeat(300), 240);
  assert.ok(Buffer.byteLength(cut, 'utf8') <= 240);
  assert.ok(cut.endsWith('…'));
  assert.equal(truncateUtf8('court', 240), 'court');
  const long = pushPresentation({ notification: { ...base, tabName: 'tools', message: '🔧'.repeat(1000) } });
  assert.ok(Buffer.byteLength(long.body, 'utf8') <= 1200);
});
