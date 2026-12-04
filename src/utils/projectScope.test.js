import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PROJECT_MODES,
  buildProjectMembershipFields,
  buildProjectScopeFields,
  canManageProjectScope,
  getProjectSpecialty,
  getTerrainRole,
  hasProjectTabPermission,
  normalizeProjectMembership,
  normalizeProjectScope,
} from './projectScope.js';

test('normalizes legacy projects without requiring a companyId', () => {
  const project = normalizeProjectScope({
    code: 'SITE-1',
    createdByUid: 'legacy-owner',
  });

  assert.equal(project.mode, PROJECT_MODES.INDIVIDUAL);
  assert.equal(project.ownerId, 'legacy-owner');
  assert.equal(project.companyId, null);
});

test('normalizes company projects and old single-conductor assignment', () => {
  const project = normalizeProjectScope({
    companyId: 'company-a',
    conductorId: 'conductor-a',
  });

  assert.equal(project.mode, PROJECT_MODES.COMPANY);
  assert.deepEqual(project.conductorIds, ['conductor-a']);
});

test('builds compatible scope fields for both project modes', () => {
  const individual = buildProjectScopeFields({ ownerId: 'owner-a' });
  assert.equal(individual.ownerId, 'owner-a');
  assert.equal(individual.createdByUid, 'owner-a');
  assert.equal(Object.hasOwn(individual, 'companyId'), false);

  const company = buildProjectScopeFields({
    mode: PROJECT_MODES.COMPANY,
    ownerId: 'conductor-a',
    companyId: 'company-a',
    conductorIds: ['conductor-b', 'conductor-a'],
  });
  assert.deepEqual(company.conductorIds, ['conductor-a', 'conductor-b']);
});

test('limits company management to the same company and explicit conductor assignment', () => {
  const project = {
    code: 'SITE-1',
    companyId: 'company-a',
    ownerId: 'conductor-a',
    conductorIds: ['conductor-b'],
  };
  const approved = { status: 'approved' };

  assert.equal(canManageProjectScope(project, {
    ...approved,
    uid: 'admin-a',
    companyId: 'company-a',
    companyRole: 'company_admin',
  }), true);
  assert.equal(canManageProjectScope(project, {
    ...approved,
    uid: 'admin-b',
    companyId: 'company-b',
    companyRole: 'company_admin',
  }), false);
  assert.equal(canManageProjectScope(project, {
    ...approved,
    uid: 'conductor-b',
    companyId: 'company-a',
    companyRole: 'conducteur_travaux',
  }), true);
  assert.equal(canManageProjectScope(project, {
    ...approved,
    uid: 'conductor-c',
    companyId: 'company-a',
    companyRole: 'conducteur_travaux',
  }), false);
});

test('preserves legacy project-admin management and individual ownership', () => {
  const project = { code: 'LEGACY', createdByUid: 'owner-a' };
  const approvedUser = { uid: 'owner-a', status: 'approved' };

  assert.equal(canManageProjectScope(project, approvedUser), true);
  assert.equal(canManageProjectScope(project, { ...approvedUser, uid: 'member-a' }, {
    projectCode: 'LEGACY',
    status: 'approved',
    chantierRole: 'admin',
  }), true);
  assert.equal(canManageProjectScope(project, { ...approvedUser, uid: 'member-a' }), false);
});

test('normalizes terrain roles and keeps legacy tab permission defaults', () => {
  assert.equal(getTerrainRole({}, { role: "Chef d’équipe" }), 'chef_equipe');
  assert.equal(getTerrainRole({}, { role: 'Employé' }), 'compagnon');
  assert.equal(getTerrainRole({}, { role: 'admin' }), null);
  assert.equal(hasProjectTabPermission({}, 'materiel'), true);
  assert.equal(hasProjectTabPermission({ canViewRequests: false }, 'materiel'), false);
  assert.equal(hasProjectTabPermission({ canViewTools: false }, 'outillage'), false);

  assert.deepEqual(normalizeProjectMembership({ chantierRole: 'member' }, { role: 'Employé' }), {
    chantierRole: 'member',
    terrainRole: 'compagnon',
  });
});

test('resolves a project specialty from membership and legacy profile fields', () => {
  assert.equal(getProjectSpecialty({ specialty: ' Plomberie ' }), 'plomberie');
  assert.equal(getProjectSpecialty({}, { team: 'Électricité' }), 'électricité');
  assert.equal(getProjectSpecialty(), 'intervenant');
});

test('builds simple project-scoped terrain metadata', () => {
  assert.deepEqual(buildProjectMembershipFields({
    terrainRole: 'chef_equipe',
    specialty: ' Plomberie ',
  }), {
    terrainRole: 'chef_equipe',
    specialty: 'plomberie',
  });
});
