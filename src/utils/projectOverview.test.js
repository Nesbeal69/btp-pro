import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDay, mapsUrl, projectAddress, projectLeads, projectPeople, startsLater, toolSummary, wazeUrl } from './projectOverview.js';

const member = (uid, extra = {}) => ({ userUid: uid, projectCode: 'CUR', status: 'approved', terrainRole: 'compagnon', firstName: uid, name: 'X', ...extra });

test('membres : approuvés du chantier, une fois chacun, responsables d’abord', () => {
  const people = projectPeople([
    member('zoe'), member('ana'), member('bob', { terrainRole: 'direction_chantier' }), member('adm', { chantierRole: 'admin' }),
    member('cond', { terrainRole: 'bureau_coordination' }), member('ana'), member('wait', { status: 'pending' }), member('else', { projectCode: 'OTHER' }), { status: 'approved' },
  ], 'cur');
  assert.deepEqual(people.map(person => person.uid), ['adm', 'bob', 'cond', 'ana', 'zoe']);
  assert.deepEqual(projectLeads(people).map(person => person.uid), ['adm', 'bob', 'cond']);
  assert.equal(people[0].initial, 'AX');
  assert.deepEqual(projectPeople(null, 'CUR'), []);
});

test('outillage : archivés exclus, catégories les plus fournies d’abord, reste regroupé', () => {
  const tools = [...'aabbbcde'].map(category => ({ category }));
  const summary = toolSummary([...tools, { category: 'z', archived: true }], 2);
  assert.equal(summary.total >= 8, true);
  assert.deepEqual(summary.categories, [{ name: 'b', count: 3 }, { name: 'a', count: 2 }]);
  assert.equal(summary.others, summary.total - 5);
  assert.deepEqual(toolSummary(null), { total: 0, flagged: 0, categories: [], others: 0 });
});

test('adresse, itinéraire et dates', () => {
  assert.equal(projectAddress({ address: ' 2 av. Y ', city: 'Paris' }), '2 av. Y, Paris');
  assert.equal(projectAddress(null), '');
  assert.equal(mapsUrl(''), '');
  assert.equal(wazeUrl(''), '');
  assert.equal(mapsUrl('2 av. Y & Z, Paris'), 'https://www.google.com/maps/search/?api=1&query=2%20av.%20Y%20%26%20Z%2C%20Paris');
  assert.equal(wazeUrl('2 av. Y & Z, Paris'), 'https://waze.com/ul?q=2%20av.%20Y%20%26%20Z%2C%20Paris&navigate=yes');
  assert.equal(formatDay('2027-01-04', 'fr-FR'), '4 janv. 2027');
  assert.equal(formatDay('bientôt', 'fr-FR'), '');
  assert.equal(startsLater({ plannedStartDate: '2027-01-04' }, '2026-12-25'), true);
  assert.equal(startsLater({ plannedStartDate: '2026-12-25' }, '2026-12-25'), false);
  assert.equal(startsLater({}, '2026-12-25'), false);
});
