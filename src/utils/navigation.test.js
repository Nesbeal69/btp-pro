import assert from 'node:assert/strict';
import test from 'node:test';
import { isProjectScoped, navGroups } from './navigation.js';

const items = [
  { tab: 'dashboard', group: 'home' },
  { tab: 'planning' },
  { tab: 'company', group: 'management', companyWide: true },
  { tab: 'project', group: 'management' },
  { tab: 'accounts', group: 'management' },
];

test('Entreprise et Projet sont dans Gestion, après les modules', () => {
  assert.deepEqual(navGroups(items).map(group => [group.id, group.items.map(item => item.tab)]), [
    ['home', ['dashboard']],
    ['modules', ['planning']],
    ['management', ['company', 'project', 'accounts']],
  ]);
});

test('Entreprise ne dépend pas du chantier actif, Projet si', () => {
  assert.equal(isProjectScoped(items, 'company'), false);
  assert.equal(isProjectScoped(items, 'project'), true);
  assert.equal(isProjectScoped(items, 'chat'), true);
});
