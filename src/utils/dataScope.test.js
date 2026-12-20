import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_SCOPE, ALL_SCOPE, DEPOT_SCOPE,
  managesProject, scopeProjects, scopeChoices, scopeCodes, validScope, isDepotCode, scopeRow, transferTargets, canKeepAssignee,
} from './dataScope.js';

const member = (projectCode, extra = {}) => ({ projectCode, status: 'approved', chantierRole: 'member', terrainRole: 'compagnon', ...extra });
const projects = [
  { code: 'CHT-B', name: 'Bureaux' },
  { code: 'CHT-A', name: 'Atelier' },
  { code: 'CHT-OLD', name: 'Ancien', status: 'archived' },
];

test('managesProject : en attente refusé, compagnon et chef limités, administrateur et gestionnaire outillage', () => {
  assert.equal(managesProject('tools', member('CHT-A', { status: 'pending', chantierRole: 'admin' })), false);
  assert.equal(managesProject('tools', member('CHT-A')), false);
  assert.equal(managesProject('tools', member('CHT-A', { terrainRole: 'chef_equipe', canManageEquipment: true })), false);
  assert.equal(managesProject('tools', member('CHT-A', { chantierRole: 'admin' })), true);
  assert.equal(managesProject('requests', member('CHT-A', { terrainRole: 'direction_chantier' })), true);
  assert.equal(managesProject('tools', member('CHT-A', { canManageEquipment: true })), true);
  assert.equal(managesProject('requests', member('CHT-A', { canManageEquipment: true })), false);
  assert.equal(managesProject('reclamations', member('CHT-A'), { canManageProject: () => true, project: projects[1] }), true);
});

test('scopeProjects : chantiers actifs gérés, triés par nom', () => {
  const memberships = [member('CHT-A', { chantierRole: 'admin' }), member('CHT-B', { chantierRole: 'admin' }), member('CHT-OLD', { chantierRole: 'admin' })];
  assert.deepEqual(scopeProjects('tools', { projects, memberships }), [{ code: 'CHT-A', name: 'Atelier' }, { code: 'CHT-B', name: 'Bureaux' }]);
  assert.deepEqual(scopeProjects('tools', { projects, memberships: [member('CHT-A'), member('CHT-B')] }), []);
});

test('scopeChoices : aucun filtre pour 1 chantier, filtres et dépôt sinon', () => {
  const managed = [{ code: 'CHT-A', name: 'Atelier' }, { code: 'CHT-B', name: 'Bureaux' }];
  assert.deepEqual(scopeChoices('tools', { managed: managed.slice(0, 1), activeCode: 'CHT-A' }), []);
  assert.deepEqual(scopeChoices('requests', { managed, activeCode: 'cht-a' }).map(c => c.value), [ACTIVE_SCOPE, ALL_SCOPE, 'CHT-B']);
  // Le dépôt n'est jamais dans le filtre (consulté dans « Entreprise / Projet »), même pour l'administrateur d'entreprise.
  assert.deepEqual(scopeChoices('tools', { managed: managed.slice(0, 1), activeCode: 'CHT-A', depotCompanyId: 'co' }), []);
  assert.ok(!scopeChoices('tools', { managed, activeCode: 'CHT-A', depotCompanyId: 'co' }).some(c => c.value === DEPOT_SCOPE));
  assert.deepEqual(scopeChoices('requests', { managed: managed.slice(0, 1), depotCompanyId: 'co' }), []);
});

test('scopeCodes et validScope', () => {
  const managed = [{ code: 'CHT-A' }, { code: 'CHT-B' }];
  assert.deepEqual(scopeCodes(ACTIVE_SCOPE, managed), []);
  assert.deepEqual(scopeCodes(DEPOT_SCOPE, managed), []);
  assert.deepEqual(scopeCodes(ALL_SCOPE, managed), ['CHT-A', 'CHT-B']);
  assert.deepEqual(scopeCodes('CHT-B', managed), ['CHT-B']);
  assert.deepEqual(scopeCodes('CHT-Z', managed), []);
  assert.equal(validScope('CHT-Z', [{ value: ACTIVE_SCOPE }]), ACTIVE_SCOPE);
  assert.equal(validScope(ALL_SCOPE, [{ value: ACTIVE_SCOPE }, { value: ALL_SCOPE }]), ALL_SCOPE);
});

test('scopeRow : badge du chantier, dépôt sans badge, outil hérité sans companyId', () => {
  const names = new Map([['CHT-A', 'Atelier']]);
  const tool = scopeRow('tools', { firestoreId: 't1', id: 'PER-1', brand: 'Marque', name: 'Perforateur', projectCode: 'cht-a', assignedTo: 'Équipe 1', status: 'En service' }, names);
  assert.deepEqual(tool, { id: 't1', code: 'CHT-A', depot: false, holder: false, badge: 'Atelier', status: 'En service', title: 'Marque Perforateur', detail: 'PER-1 · Équipe 1' });
  assert.equal(isDepotCode('depot-co'), true);
  const depot = scopeRow('tools', { firestoreId: 't2', name: 'Meuleuse', projectCode: 'DEPOT-co', locationType: 'depot' }, names);
  assert.equal(depot.depot, true);
  assert.equal(depot.badge, '');
  const request = scopeRow('requests', { firestoreId: 'r1', items: ['Vis', 'Chevilles'], requester: 'Chef', createdAt: '2026-12-01T08:00:00Z', quantity: 3, projectCode: 'CHT-B' }, names);
  assert.equal(request.title, 'Vis, Chevilles');
  assert.equal(request.detail, 'Chef · 2026-12-01 · × 3');
  assert.equal(request.badge, 'CHT-B');
  const reclamation = scopeRow('reclamations', { firestoreId: 'c1', building: 'B1', apartment: '12', createdAt: '2026-12-02', projectCode: 'CHT-A' }, names);
  assert.equal(reclamation.title, 'B1 · 12');
  assert.equal(reclamation.detail, 'B1 12 · 2026-12-02');
});

test('transferTargets : autres chantiers gérés, dépôt seulement pour l\'administrateur d\'entreprise', () => {
  const managed = [{ code: 'CHT-A', name: 'Atelier' }, { code: 'CHT-B', name: 'Bureaux' }];
  assert.deepEqual(transferTargets({ code: 'CHT-A', depot: false }, { managed }).map(t => t.value), ['CHT-B']);
  assert.deepEqual(transferTargets({ code: 'CHT-A', depot: false }, { managed, depotCompanyId: 'co' }).map(t => t.value), ['CHT-B', DEPOT_SCOPE]);
  assert.deepEqual(transferTargets({ code: 'DEPOT-co', depot: true }, { managed, depotCompanyId: 'co' }).map(t => t.value), ['CHT-A', 'CHT-B']);
});

test('transfert : option « le détenteur garde l’outil » pour un outil détenu vers un chantier seulement', () => {
  const held = scopeRow('tools', { firestoreId: 'h', projectCode: 'CHT-A', assignedUid: 'w1' }, new Map());
  const legacy = scopeRow('tools', { firestoreId: 'l', projectCode: 'CHT-A', assignedUserId: 'w2' }, new Map());
  const free = scopeRow('tools', { firestoreId: 'f', projectCode: 'CHT-A', assignedUid: null }, new Map());
  assert.equal(held.holder, true);
  assert.equal(legacy.holder, true);
  assert.equal(free.holder, false);
  assert.equal(canKeepAssignee(held, 'CHT-B'), true);
  assert.equal(canKeepAssignee(held, 'depot'), false);
  assert.equal(canKeepAssignee(held, ''), false);
  assert.equal(canKeepAssignee(free, 'CHT-B'), false);
});
