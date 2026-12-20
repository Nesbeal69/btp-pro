import assert from 'node:assert/strict';
import test from 'node:test';
import {
  accountStats, canOpenCompanyWorkspace, companyAccounts, companyErrorKey, createdChantiers, isCreatorAccount, delegationCandidates, delegationNotice, filterAccounts, filterChantiers, initials, workspaceStats,
} from './companyWorkspace.js';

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

const accountData = {
  chantiers: [{ code: 'CHT-A', name: 'Atelier' }, { code: 'CHT-B', name: 'Bureaux' }],
  people: [
    { uid: 'own', name: 'Dana Owner', owner: true, companyAdmin: true, access: [{ code: 'CHT-A', admin: true, mission: null }] },
    { uid: 'cond', name: 'Lou Conducteur', access: [{ code: 'CHT-A', conductor: true, mission: null }, { code: 'CHT-B', conductor: true, dispatcher: true, mission: null }] },
    { uid: 'int', name: 'Kim Intérim', access: [{ code: 'CHT-B', mission: { type: 'interim', endAt: '2027-02-28' } }, { code: 'CHT-A', mission: { type: 'interim', endAt: '2027-01-31' } }] },
  ],
  pendingRequests: [{ uid: 'new', name: 'Noa Nouveau', code: 'CHT-B', requestedAt: '2026-12-20T08:00:00.000Z', mission: null }],
};

test('companyAccounts : rôles cumulés, chantiers nommés, fin de mission la plus proche, demandes à part', () => {
  const accounts = companyAccounts(accountData);
  const by = uid => accounts.find(account => account.uid === uid);
  assert.deepEqual(by('own').roles, ['admin']);
  assert.equal(by('own').owner, true);
  assert.deepEqual(by('cond').roles, ['conductor', 'dispatcher']);
  assert.deepEqual(by('cond').chantiers, [{ code: 'CHT-A', name: 'Atelier' }, { code: 'CHT-B', name: 'Bureaux' }]);
  assert.deepEqual(by('int').roles, ['mission']);
  assert.equal(by('int').missionEnd, '2027-01-31');
  assert.equal(by('new').status, 'pending');
  assert.equal(by('new').key, 'new_CHT-B');
  assert.deepEqual(by('new').chantiers, [{ code: 'CHT-B', name: 'Bureaux' }]);
  assert.deepEqual(companyAccounts(null), []);
  assert.deepEqual(companyAccounts({ people: [{ uid: 'x', name: 'Ancien format' }] })[0].roles, [], 'payload without access');
});

test('filterAccounts et accountStats : filtres par rôle, en attente, recherche sans accents sur nom et chantier', () => {
  const accounts = companyAccounts(accountData);
  assert.deepEqual(accountStats(accounts), { all: 4, admin: 1, conductor: 1, dispatcher: 1, mission: 1, pending: 1 });
  assert.deepEqual(filterAccounts(accounts, { filter: 'pending' }).map(account => account.uid), ['new']);
  assert.deepEqual(filterAccounts(accounts, { search: 'interim' }).map(account => account.uid), ['int']);
  assert.deepEqual(filterAccounts(accounts, { search: 'bureaux' }).map(account => account.uid), ['cond', 'int', 'new']);
  assert.deepEqual(filterAccounts(accounts, { filter: 'dispatcher', search: 'atelier' }).map(account => account.uid), ['cond']);
});

test('Vue Entreprise : créateurs de chantier seulement (créé, ancien chantier sans champ créateur), jamais les autres', () => {
  const memberships = [
    { userUid: 'me', projectCode: 'OLD', status: 'approved', chantierRole: 'admin' },
    { userUid: 'me', projectCode: 'JOINED', status: 'approved', chantierRole: 'member' },
  ];
  const chantiers = [
    { code: 'NEW', createdByUid: 'me' },
    { code: 'MINE', createdBy: 'me' },
    { code: 'OLD' },
    { code: 'JOINED' },
    { code: 'OTHER', createdByUid: 'someone' },
  ];
  assert.deepEqual(createdChantiers({ uid: 'me', chantiers, memberships }).map(item => item.code), ['NEW', 'MINE', 'OLD']);
  assert.deepEqual(createdChantiers({ uid: '', chantiers, memberships }), []);
  // Ancien chantier sans champ créateur, mais administrateur seulement par délégation explicite ailleurs : non.
  assert.deepEqual(createdChantiers({ uid: 'me', chantiers: [{ code: 'OTHER-OLD' }], memberships }), []);

  const creator = { status: 'approved', accountTier: 'creator' };
  const can = (user, extra = {}) => canOpenCompanyWorkspace({ user, uid: 'me', companyRole: null, chantiers, memberships, ...extra });
  assert.equal(isCreatorAccount(creator), true);
  assert.equal(isCreatorAccount({ canCreateChantiers: true }), true);
  assert.equal(isCreatorAccount({ accountTier: 'member' }), false);
  assert.equal(can(creator), true, 'legacy creator without company: fallback');
  assert.equal(can({ ...creator, companyId: 'co' }, { companyRole: 'company_admin' }), true);
  assert.equal(can({ ...creator, companyId: 'co' }, { companyRole: 'conducteur_travaux' }), false, 'attached without being its admin');
  assert.equal(can({ ...creator, status: 'pending' }), false);
  assert.equal(can({ status: 'approved', accountTier: 'member' }), false, 'compagnon, intérimaire, dispatcher');
  assert.equal(can({ status: 'approved', accountTier: 'member', companyId: 'co' }, { companyRole: 'company_admin' }), false, 'delegated admin, not a creator');
  assert.equal(can(creator, { chantiers: [{ code: 'JOINED' }, { code: 'OTHER', createdByUid: 'someone' }] }), false, 'creator account that never created a chantier');
});
