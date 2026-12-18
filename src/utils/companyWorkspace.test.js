import assert from 'node:assert/strict';
import test from 'node:test';
import { companyErrorKey, delegationCandidates, delegationNotice, filterChantiers, initials, workspaceStats } from './companyWorkspace.js';

const chantiers = [
  { code: 'CHT-AAAAAA', name: 'Résidence Les Érables', city: 'Lyon', status: 'active', hasAccess: true },
  { code: 'CHT-BBBBBB', name: 'École Démo', city: 'Nantes', status: 'archived', hasAccess: false },
  { code: 'CHT-CCCCCC', name: 'Gymnase', city: 'Lyon', status: 'active', hasAccess: false },
];

test('filters by status and accent-insensitive search on name, code and city', () => {
  assert.deepEqual(filterChantiers(chantiers).map(item => item.code), ['CHT-AAAAAA', 'CHT-CCCCCC']);
  assert.deepEqual(filterChantiers(chantiers, { filter: 'archived' }).map(item => item.code), ['CHT-BBBBBB']);
  assert.deepEqual(filterChantiers(chantiers, { filter: 'all', search: 'erables' }).map(item => item.code), ['CHT-AAAAAA']);
  assert.deepEqual(filterChantiers(chantiers, { filter: 'all', search: 'lyon' }).length, 2);
  assert.deepEqual(filterChantiers(chantiers, { filter: 'all', search: 'cht-bbb' }).map(item => item.code), ['CHT-BBBBBB']);
  assert.deepEqual(filterChantiers(null), []);
});

test('stats, initials and delegation candidates', () => {
  assert.deepEqual(workspaceStats({ chantiers, people: [{ companyAdmin: true }, { companyAdmin: false }] }), {
    active: 2, archived: 1, accessible: 1, companyAdmins: 1,
  });
  assert.deepEqual(workspaceStats(null), { active: 0, archived: 0, accessible: 0, companyAdmins: 0 });
  assert.equal(initials('Alex  Martin'), 'AM');
  assert.equal(initials('Sam'), 'S');
  assert.equal(initials(''), '?');
  const people = [{ uid: 'o', owner: true }, { uid: 'a' }];
  assert.deepEqual(delegationCandidates(people, 'grant').map(person => person.uid), ['o', 'a']);
  assert.deepEqual(delegationCandidates(people, 'revoke').map(person => person.uid), ['a']);
});

test('server reasons map to company view messages', () => {
  assert.equal(companyErrorKey({ details: { reason: 'last-admin' } }), 'companyView.errors.lastAdmin');
  assert.equal(companyErrorKey({ details: { reason: 'owner-required' } }), 'companyView.errors.ownerRequired');
  assert.equal(companyErrorKey(new Error('offline')), 'companyView.errors.failed');
});

test('delegation notice: promotion to all sites counts even without new chantier access', () => {
  assert.deepEqual(delegationNotice({ action: 'grant', all: true, changed: 0, companyAdmins: 1 }),
    { key: 'companyView.done.grantAll', count: 1 });
  assert.deepEqual(delegationNotice({ action: 'revoke', all: true, changed: 2, companyAdmins: 1 }),
    { key: 'companyView.done.revokeAll', count: 1 });
  assert.deepEqual(delegationNotice({ action: 'grant', all: false, changed: 3, companyAdmins: 0 }),
    { key: 'companyView.done.grant', count: 3 });
  assert.deepEqual(delegationNotice({ action: 'grant', all: true, changed: 2, companyAdmins: 0 }),
    { key: 'companyView.done.grant', count: 2 }, 'already company admin, new chantier access');
  assert.deepEqual(delegationNotice({ action: 'grant', all: true, changed: 0, companyAdmins: 0 }),
    { key: 'companyView.done.unchanged', count: 0 });
  assert.deepEqual(delegationNotice({ action: 'revoke', changed: 0 }), { key: 'companyView.done.unchanged', count: 0 });
});
