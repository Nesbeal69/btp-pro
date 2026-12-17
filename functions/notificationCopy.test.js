const assert = require('node:assert/strict');
const test = require('node:test');
const { LANGUAGES, TEXT_KEYS, formatDate, notificationLanguage, renderNotification } = require('./notificationCopy');

const sampleParams = {
  date: '2026-12-17', teamName: 'Plomberie', time: '08:00', task: 'Pose radiateur', projectCode: 'SITE-1',
  detail: 'Appartement 12', requester: 'Reda Amrani', items: [{ name: 'Bosch Batterie', serial: 'B-01' }],
  quantity: 3, apartment: 'A12', observation: 'Fuite', rdvDate: '2026-12-18', rdvTime: '09:30',
  building: 'B', floor: '2', name: 'Bosch Batterie', serial: 'B-01', count: 1, condition: 'broken', title: 'EPI',
};

test('every notification text exists in French, English, Portuguese and Romanian', () => {
  for (const key of TEXT_KEYS) {
    const params = key.startsWith('requests.') ? { ...sampleParams, items: 'Vis 6x40' } : sampleParams;
    const rendered = LANGUAGES.map(language => renderNotification(key, params, language));
    rendered.forEach(({ title, message }) => {
      assert.ok(title.length > 0 && message.length > 0, key);
      assert.doesNotMatch(`${title} ${message}`, /undefined|\[object Object\]/, key);
    });
    assert.equal(new Set(rendered.map(({ title, message }) => `${title}|${message}`)).size, LANGUAGES.length, key);
  }
});

test('texts follow the recipient language, with dates in their format and French as fallback', () => {
  assert.equal(formatDate('2026-12-17', 'fr'), '17/12/2026');
  assert.equal(formatDate('2026-12-17', 'en'), '17/12/2026');
  assert.equal(formatDate('not a date', 'fr'), 'not a date');
  assert.match(renderNotification('requests.received', { items: 'Vis', quantity: 2, date: '2026-12-17' }, 'pt').message, /17\/12\/2026/);
  assert.equal(renderNotification('planning.plan', { date: '2026-12-17' }, 'en').message, 'Schedule updated for 17/12/2026 (the whole site)');
  assert.deepEqual(renderNotification('security.talk', { title: 'EPI' }, 'de'), renderNotification('security.talk', { title: 'EPI' }, 'fr'));
  assert.equal(notificationLanguage({ language: 'pt-BR' }), 'pt');
  assert.equal(notificationLanguage({ locale: 'ro_RO' }), 'ro');
  assert.equal(notificationLanguage({}), 'fr');
  assert.throws(() => renderNotification('unknown.key', {}, 'fr'));
});

test('tool lists, conditions and long texts are rendered safely', () => {
  const items = Array.from({ length: 7 }, (_, index) => ({ name: 'Perfo', serial: `P-${index}` }));
  const many = renderNotification('tools.assigned', { count: 7, items }, 'fr');
  assert.equal(many.title, '7 outils attribués');
  assert.match(many.message, /P-4 et 2 autre\(s\)/);
  assert.match(renderNotification('tools.assigned', { count: 1, items: items.slice(0, 1), teamName: 'Gros œuvre' }, 'en').message, /team Gros œuvre/);
  assert.match(renderNotification('tools.problem', { name: 'Perfo', serial: 'P-1', condition: 'missing' }, 'ro').message, /lipsă/);
  const long = renderNotification('reclamations.created', { apartment: 'A', observation: 'x'.repeat(5000) }, 'fr');
  assert.equal(long.message.length, 1000);
});
