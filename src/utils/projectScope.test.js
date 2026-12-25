import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasFullProjectAdminRights,
  companyChantiers,
  isCompanyChantier,
  PROJECT_TEAM_COLLECTION,
  PROJECT_MODES,
  TERRAIN_ROLES,
  NON_FIELD_TERRAIN_ROLES,
  isFieldWorkerRole,
  buildProjectScopeFields,
  buildProjectMembershipFields,
  buildProjectTeamFields,
  getPrivateProfileUids,
  getReadableProjectMemberships,
  canManageProjectScope,
  roleDependsOnProject,
  filterProjectReclamationsForTeams,
  filterProjectTeamRecords,
  filterProjectTeamRecordsIncludingOwn,
  filterProjectPlansForTeam,
  filterProjectPlansForTeamLead,
  filterProjectPlansForUser,
  getEquipmentAssignedUid,
  getEquipmentTeamId,
  getCompanyRole,
  getProjectTeamId,
  getProjectSpecialty,
  getTerrainRole,
  hasProjectTabPermission,
  normalizeProjectMembership,
  normalizeProjectScope,
  normalizeProjectTeam,
  normalizeTerrainRole,
} from './projectScope.js';

test('private profile subscriptions follow canonical project membership and document IDs', () => {
  const memberships = [
    { firestoreId: 'a_SITE-1', userUid: 'a', projectCode: 'SITE-1', status: 'approved', teamId: 'team-a' },
    { firestoreId: 'b_SITE-1', userUid: 'b', projectCode: 'SITE-1', status: 'approved', teamId: 'team-b' },
    { firestoreId: 'p_SITE-1', userUid: 'p', projectCode: 'SITE-1', status: 'pending', teamId: 'team-a' },
    { firestoreId: 'wrong', userUid: 'bad', projectCode: 'SITE-1', status: 'approved' },
    { firestoreId: 'old_SITE-2', userUid: 'old', projectCode: 'SITE-2', status: 'approved' },
  ];
  const profiles = [
    { firestoreId: 'a', uid: 'wrong-uid', status: 'approved', sharePhone: false },
    { firestoreId: 'b', status: 'approved' },
    { firestoreId: 'p', status: 'pending' },
    { firestoreId: 'bad', status: 'approved' },
    { firestoreId: 'old', status: 'approved' },
  ];
  const requests = [
    { firestoreId: 'SITE-2_me_a', projectCode: 'SITE-2', requesterUid: 'me', targetUid: 'a', status: 'accepted' },
  ];
  const options = { projectCode: 'SITE-1', userUid: 'me', canViewWorkers: true };
  assert.deepEqual(getPrivateProfileUids(profiles, memberships, requests, options), {
    contacts: ['b', 'me'], emails: [],
  });
  requests.push({ ...requests[0], firestoreId: 'SITE-1_me_a', projectCode: 'SITE-1' });
  assert.deepEqual(getPrivateProfileUids(profiles, memberships, requests, {
    ...options, isTeamLead: true, teamId: 'team-a',
  }), { contacts: ['a', 'me'], emails: [] });
  assert.deepEqual(getPrivateProfileUids(profiles, memberships, requests, { ...options, isAdmin: true }), {
    contacts: ['a', 'b', 'me', 'p'], emails: ['a', 'b', 'p'],
  });
  assert.deepEqual(getPrivateProfileUids(profiles, memberships, requests, { ...options, canViewWorkers: false }), {
    contacts: ['me'], emails: [],
  });
  assert.deepEqual(getReadableProjectMemberships(memberships, { projectCode: 'SITE-2' }).map(m => m.userUid), ['old']);
});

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
  assert.equal(getCompanyRole({ role: 'company_admin' }), null);
  assert.equal(getCompanyRole({ companyRole: 'company_admin' }), 'company_admin');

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
  }, {
    userUid: 'admin-a',
    projectCode: 'SITE-1',
    status: 'approved',
    chantierRole: 'member',
  }), true);
  assert.equal(canManageProjectScope(project, {
    ...approved,
    uid: 'admin-b',
    companyId: 'company-b',
    companyRole: 'company_admin',
  }, {
    userUid: 'admin-b',
    projectCode: 'SITE-1',
    status: 'approved',
    chantierRole: 'member',
  }), false);
  assert.equal(canManageProjectScope(project, {
    ...approved,
    uid: 'conductor-b',
    companyId: 'company-a',
    companyRole: 'conducteur_travaux',
  }, {
    userUid: 'conductor-b',
    projectCode: 'SITE-1',
    status: 'approved',
    chantierRole: 'member',
  }), true);
  assert.equal(canManageProjectScope(project, {
    ...approved,
    uid: 'conductor-c',
    companyId: 'company-a',
    companyRole: 'conducteur_travaux',
  }, {
    userUid: 'conductor-c',
    projectCode: 'SITE-1',
    status: 'approved',
    chantierRole: 'member',
  }), false);
  assert.equal(canManageProjectScope(project, {
    ...approved,
    uid: 'admin-a',
    companyId: 'company-a',
    companyRole: 'company_admin',
  }), false);
});

test('requires an approved project membership for project management', () => {
  const project = {
    code: 'SITE-1',
    companyId: 'company-a',
    conductorIds: ['conductor-a'],
  };
  const user = {
    uid: 'conductor-a',
    status: 'approved',
    companyId: 'company-a',
    companyRole: 'conducteur_travaux',
  };

  for (const status of ['pending', 'rejected']) {
    assert.equal(canManageProjectScope(project, user, {
      userUid: user.uid,
      projectCode: project.code,
      status,
    }), false);
  }
});

test('direction manages only the project of its approved membership', () => {
  const user = { uid: 'director', status: 'approved' };
  const member = { userUid: 'director', projectCode: 'SITE-1', status: 'approved', terrainRole: 'direction_chantier' };
  assert.equal(canManageProjectScope({ code: 'SITE-1' }, user, member), true);
  assert.equal(canManageProjectScope({ code: 'SITE-2' }, user, member), false);
  assert.equal(canManageProjectScope({ code: 'SITE-1' }, user, { ...member, status: 'pending' }), false);
  assert.equal(canManageProjectScope({ code: 'SITE-1' }, user, { ...member, terrainRole: 'bureau_coordination' }), false);
});

test('preserves legacy project-admin management and individual ownership', () => {
  const project = { code: 'LEGACY', createdByUid: 'owner-a' };
  const approvedUser = { uid: 'owner-a', status: 'approved' };

  assert.equal(canManageProjectScope(project, approvedUser, {
    userUid: 'owner-a',
    projectCode: 'LEGACY',
    status: 'approved',
    chantierRole: 'member',
  }), true);
  assert.equal(canManageProjectScope(project, { ...approvedUser, uid: 'member-a' }, {
    userUid: 'member-a',
    projectCode: 'LEGACY',
    status: 'approved',
    chantierRole: 'admin',
  }), true);
  assert.equal(canManageProjectScope(project, { ...approvedUser, uid: 'member-a' }), false);
  assert.equal(canManageProjectScope(project, { ...approvedUser, uid: 'member-a' }, {
    userUid: 'other-user',
    projectCode: 'LEGACY',
    status: 'approved',
    chantierRole: 'admin',
  }), false);
});

test('uses membership terrain roles as authoritative when a membership exists', () => {
  assert.equal(getTerrainRole({}, { role: "Chef d’équipe" }), 'chef_equipe');
  assert.equal(getTerrainRole({}, { role: 'Employé' }), 'compagnon');
  assert.equal(getTerrainRole({}, { role: 'admin' }), null);
  assert.equal(getTerrainRole({ status: 'approved', terrainRole: 'intervenant' }, {
    role: 'Chef d’équipe',
  }), 'intervenant');
  assert.equal(getTerrainRole({ status: 'approved' }, {
    role: 'Chef d’équipe',
  }), null);
  assert.equal(hasProjectTabPermission({}, 'materiel'), true);
  assert.equal(hasProjectTabPermission({ canViewRequests: false }, 'materiel'), false);
  assert.equal(hasProjectTabPermission({ canViewTools: false }, 'outillage'), false);

  assert.deepEqual(normalizeProjectMembership({ chantierRole: 'member' }, { role: 'Employé' }), {
    chantierRole: 'member',
  });
  assert.deepEqual(normalizeProjectMembership({}, { role: 'Employé' }), {
    terrainRole: 'compagnon',
  });
});

test('normalizes the added terrain and office role labels', () => {
  assert.deepEqual(TERRAIN_ROLES, [
    'chef_equipe',
    'compagnon',
    'compagnon_interimaire',
    'intervenant',
    'direction_chantier',
    'bureau_coordination',
  ]);
  assert.equal(normalizeTerrainRole('Compagnon intérimaire'), 'compagnon_interimaire');
  assert.equal(normalizeTerrainRole('Intérimaire'), 'compagnon_interimaire');
  assert.equal(normalizeTerrainRole('Direction chantier'), 'direction_chantier');
  assert.equal(normalizeTerrainRole('Conductrice principale'), 'direction_chantier');
  assert.equal(normalizeTerrainRole('Bureau / Coordination'), 'bureau_coordination');
  assert.equal(normalizeTerrainRole('Profil bureau / transverse'), 'bureau_coordination');
});

test('resolves a project specialty from membership and legacy profile fields', () => {
  assert.equal(getProjectSpecialty({ specialty: ' Plomberie ' }), 'plomberie');
  assert.equal(getProjectSpecialty({}, { team: 'Électricité' }), 'électricité');
  assert.equal(getProjectSpecialty(), 'intervenant');
});

test('non-field roles are excluded from the worker scope and never fall back to the legacy team', () => {
  assert.deepEqual(NON_FIELD_TERRAIN_ROLES, ['bureau_coordination', 'direction_chantier']);
  assert.equal(isFieldWorkerRole('bureau_coordination'), false);
  assert.equal(isFieldWorkerRole('Direction chantier'), false);
  assert.equal(isFieldWorkerRole('compagnon'), true);
  assert.equal(isFieldWorkerRole('chef_equipe'), true);
  assert.equal(isFieldWorkerRole(null), true);

  const office = { terrainRole: 'bureau_coordination' };
  assert.equal(getProjectSpecialty(office, { team: 'Ouvriers' }), 'bureau / coordination');
  assert.equal(getProjectSpecialty({ terrainRole: 'direction_chantier' }, { team: 'Ouvriers' }), 'direction chantier');
  assert.equal(getProjectSpecialty({ ...office, specialty: 'Méthodes' }, { team: 'Ouvriers' }), 'méthodes');
  assert.equal(getProjectSpecialty({ terrainRole: 'compagnon' }, { team: 'Ouvriers' }), 'ouvriers');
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

test('builds and normalizes chantier team documents', () => {
  assert.equal(PROJECT_TEAM_COLLECTION, 'chantier_teams');
  const teamFields = buildProjectTeamFields({
    projectCode: ' site-1 ',
    name: ' Équipe Plomberie ',
    createdByUid: ' user-a ',
  });
  assert.deepEqual(teamFields, {
    projectCode: 'SITE-1',
    name: 'Équipe Plomberie',
    createdByUid: 'user-a',
    status: 'active',
  });
  assert.deepEqual(normalizeProjectTeam(teamFields, 'team-a'), {
    ...teamFields,
    teamId: 'team-a',
  });
  assert.throws(() => buildProjectTeamFields({ projectCode: 'SITE-1', name: 'Équipe' }), TypeError);
});

test('keeps team assignment on project memberships and supports legacy unassigned records', () => {
  assert.deepEqual(buildProjectMembershipFields({
    terrainRole: 'chef_equipe',
    specialty: 'plomberie',
    teamId: ' team-a ',
  }), {
    terrainRole: 'chef_equipe',
    specialty: 'plomberie',
    teamId: 'team-a',
  });
  assert.equal(Object.hasOwn(buildProjectMembershipFields(), 'teamId'), false);

  const assignedMembership = normalizeProjectMembership({ teamId: ' team-a ' });
  assert.equal(getProjectTeamId(assignedMembership), 'team-a');
  assert.equal(getProjectTeamId(normalizeProjectMembership({ teamId: '  ' }, { teamId: 'profile-team' })), null);
});

test('reads structured and legacy equipment assignments', () => {
  assert.equal(getEquipmentTeamId({ teamId: 'team-a', assignedTeamId: 'team-b' }), 'team-a');
  assert.equal(getEquipmentTeamId({ assignedTeamId: 'team-b' }), 'team-b');
  assert.equal(getEquipmentTeamId({ teamId: null, assignedTeamId: 'team-b' }), null);
  assert.equal(getEquipmentTeamId({}), null);
  assert.equal(getEquipmentAssignedUid({ assignedUid: 'worker-a', assignedUserId: 'worker-b' }), 'worker-a');
  assert.equal(getEquipmentAssignedUid({ assignedUserId: 'worker-b' }), 'worker-b');
  assert.equal(getEquipmentAssignedUid({ assignedUid: null, assignedUserId: 'worker-b' }), null);
  assert.equal(getEquipmentAssignedUid({}), null);
});

test('filters team data by project and team while preserving admin visibility of legacy data', () => {
  const records = [
    { projectCode: 'SITE-1', teamId: 'team-a', id: 'same-team' },
    { projectCode: 'SITE-1', teamId: 'team-b', id: 'other-team' },
    { projectCode: 'SITE-1', id: 'legacy' },
    { projectCode: 'SITE-2', teamId: 'team-a', id: 'other-project' },
  ];

  assert.deepEqual(filterProjectTeamRecords(records, {
    projectCode: 'site-1',
    teamId: 'team-a',
  }).map(record => record.id), ['same-team']);
  assert.deepEqual(filterProjectTeamRecords(records, {
    projectCode: 'SITE-1',
    isProjectAdmin: true,
  }).map(record => record.id), ['same-team', 'other-team', 'legacy']);
  assert.deepEqual(filterProjectTeamRecords(records, {
    projectCode: 'SITE-1',
  }), []);
});

test('exposes only explicit global admin broadcasts alongside a team scope', () => {
  const records = [
    { projectCode: 'SITE-1', scopeType: 'team', teamId: 'team-a', id: 'team-a' },
    {
      projectCode: 'SITE-1',
      scopeType: 'project',
      isGlobalAdminBroadcast: true,
      teamId: null,
      id: 'global',
    },
    { projectCode: 'SITE-1', scopeType: 'project', teamId: null, id: 'unmarked' },
    { projectCode: 'SITE-1', id: 'legacy' },
  ];

  assert.deepEqual(filterProjectTeamRecords(records, {
    projectCode: 'SITE-1',
    teamId: 'team-a',
    includeGlobalAdminBroadcast: true,
  }).map(record => record.id), ['team-a', 'global']);
});

test('filters multi-team reclamations to authorized teams and owned reports', () => {
  const records = [
    { projectCode: 'SITE-1', teamId: 'team-a', id: 'legacy-team-a' },
    { projectCode: 'SITE-1', teamId: 'team-a', targetTeamIds: ['team-a', 'team-b'], id: 'multi-team' },
    { projectCode: 'SITE-1', teamId: 'team-c', targetTeamIds: ['team-c'], id: 'other-team' },
    { projectCode: 'SITE-1', createdByUid: 'dispatcher-a', id: 'own-legacy' },
    { projectCode: 'SITE-1', createdByUid: 'worker-b', id: 'other-legacy' },
    { projectCode: 'SITE-1', teamId: null, targetTeamIds: [], scopeType: null, id: 'normalized' },
    { projectCode: 'SITE-1', teamId: null, targetTeamIds: [], scopeType: 'user', id: 'private' },
    { projectCode: 'SITE-1', teamId: null, targetTeamIds: ['team-c'], id: 'targeted' },
    { projectCode: 'SITE-2', targetTeamIds: ['team-a'], id: 'other-project' },
  ];

  assert.deepEqual(filterProjectReclamationsForTeams(records, {
    projectCode: 'SITE-1',
    teamIds: ['team-b'],
  }).map(record => record.id), ['multi-team', 'own-legacy', 'other-legacy', 'normalized']);
  assert.deepEqual(filterProjectReclamationsForTeams(records, {
    projectCode: 'SITE-1',
    teamIds: ['team-b'],
    creatorUid: 'dispatcher-a',
  }).map(record => record.id), ['multi-team', 'own-legacy', 'other-legacy', 'normalized']);
  assert.deepEqual(filterProjectReclamationsForTeams([
    ...records,
    { projectCode: 'SITE-1', teamId: 'team-a', createdByUid: 'lead-b', id: 'transferred' },
  ], {
    projectCode: 'SITE-1', teamIds: ['team-b'], creatorUid: 'lead-b', strictTeam: true,
  }).map(record => record.id), ['multi-team']);
});

test('filters team requests and attendance to the active team plus the current user', () => {
  const records = [
    { projectCode: 'SITE-1', teamId: 'team-a', requesterUid: 'worker-a', requesterId: 301, id: 'team-a' },
    { projectCode: 'SITE-1', teamId: 'team-b', requesterUid: 'worker-b', requesterId: 302, id: 'team-b' },
    { projectCode: 'SITE-1', userUid: 'lead-a', userId: 201, id: 'own-legacy' },
    { projectCode: 'SITE-1', requesterUid: 'worker-b', requesterId: 302, id: 'other-legacy' },
    { projectCode: 'SITE-2', teamId: 'team-a', userUid: 'lead-a', userId: 201, id: 'other-project' },
  ];

  assert.deepEqual(filterProjectTeamRecordsIncludingOwn(records, {
    projectCode: 'SITE-1',
    teamId: 'team-a',
    userUid: 'lead-a',
    userId: 201,
  }).map(record => record.id), ['team-a', 'own-legacy']);
});

test('filters team-lead plans to their team, own assignments, and explicit global broadcasts', () => {
  const plans = [
    { projectCode: 'SITE-1', scopeType: 'team', teamId: 'team-a', targetUserId: 301, id: 'team-a' },
    { projectCode: 'SITE-1', scopeType: 'team', teamId: 'team-b', targetUserId: 'all', id: 'team-b' },
    { projectCode: 'SITE-1', scopeType: 'user', teamId: null, targetUserIds: [201], id: 'own' },
    { projectCode: 'SITE-1', scopeType: null, teamId: null, targetUserId: 201, id: 'own-legacy' },
    { projectCode: 'SITE-1', scopeType: null, targetUserId: 302, id: 'other-legacy' },
    { projectCode: 'SITE-1', scopeType: 'project', isGlobalAdminBroadcast: true, teamId: null, targetUserId: 'all', id: 'global' },
    { projectCode: 'SITE-1', scopeType: 'project', teamId: null, targetUserId: 'all', id: 'unmarked-global' },
    { projectCode: 'SITE-2', scopeType: 'team', teamId: 'team-a', id: 'other-project' },
  ];

  assert.deepEqual(filterProjectPlansForTeamLead(plans, {
    projectCode: 'SITE-1',
    teamId: 'team-a',
    userId: 201,
  }).map(plan => plan.id), ['team-a', 'own', 'own-legacy', 'global']);
});

test('filters plans by team and resolves legacy individual plans through approved team recipients', () => {
  const plans = [
    { projectCode: 'SITE-1', scopeType: 'team', teamId: 'team-a', targetUserId: 'all', id: 'team-a' },
    { projectCode: 'SITE-1', scopeType: 'team', teamId: 'team-b', targetUserId: 'all', id: 'team-b' },
    { projectCode: 'SITE-1', scopeType: 'user', teamId: null, targetUserIds: [301], id: 'legacy-user-a' },
    { projectCode: 'SITE-1', teamId: null, targetUserId: 302, id: 'legacy-unscoped-b' },
    { projectCode: 'SITE-1', scopeType: 'user', teamId: 'team-b', targetUserId: 301, id: 'mis-scoped' },
    { projectCode: 'SITE-1', scopeType: 'project', isGlobalAdminBroadcast: true, teamId: null, targetUserId: 'all', id: 'global' },
    { projectCode: 'SITE-1', scopeType: 'project', teamId: null, targetUserId: 'all', id: 'unmarked-global' },
    { projectCode: 'SITE-2', scopeType: 'team', teamId: 'team-a', targetUserId: 'all', id: 'other-project' },
  ];

  assert.deepEqual(filterProjectPlansForTeam(plans, {
    projectCode: 'SITE-1',
    teamId: 'team-a',
    memberUserIds: [301],
  }).map(plan => plan.id), ['team-a', 'legacy-user-a', 'global']);
});

test('individual planning tasks are only visible to the assignee while team and explicit global plans retain scope', () => {
  const plans = [
    { projectCode: 'SITE-1', scopeType: 'user', teamId: null, targetUserId: 301, id: 'assigned-a' },
    { projectCode: 'SITE-1', scopeType: 'user', teamId: null, targetUserId: 302, id: 'assigned-b' },
    { projectCode: 'SITE-1', scopeType: 'user', teamId: null, targetUserId: 'all', id: 'invalid-user-all' },
    { projectCode: 'SITE-1', scopeType: 'team', teamId: 'team-a', targetUserId: 'all', id: 'team-a' },
    { projectCode: 'SITE-1', scopeType: 'team', teamId: 'team-b', targetUserId: 'all', id: 'team-b' },
    { projectCode: 'SITE-1', scopeType: 'project', isGlobalAdminBroadcast: true, teamId: null, id: 'global' },
    { projectCode: 'SITE-1', scopeType: 'project', teamId: null, id: 'unmarked-global' },
  ];

  assert.deepEqual(filterProjectPlansForUser(plans, {
    projectCode: 'SITE-1',
    userId: 301,
    teamId: 'team-a',
  }).map(plan => plan.id), ['assigned-a', 'team-a', 'global']);
  assert.deepEqual(filterProjectPlansForUser(plans, {
    projectCode: 'SITE-1',
    userId: 302,
    teamId: 'team-b',
    isTeamLead: true,
  }).map(plan => plan.id), ['assigned-b', 'team-b', 'global']);
  assert.deepEqual(filterProjectPlansForUser(plans, {
    projectCode: 'SITE-1',
    teamId: 'team-a',
    isTeamLead: true,
  }).map(plan => plan.id), ['team-a', 'global']);
});

test('company chantiers: attached, paid by the company or created by its owner (counter = company view)', () => {
  const company = { companyId: 'co-1', ownerUid: 'owner-1' };
  const projects = [
    { code: 'A', companyId: 'co-1', mode: 'company' },
    { code: 'B', billingCompanyId: 'co-1' },
    { code: 'C', createdByUid: 'owner-1' },
    { code: 'D', companyId: 'co-2', billingCompanyId: 'co-2' },
    { code: 'E', createdByUid: 'someone-else' },
    // Créé par le propriétaire mais rattaché ou facturé à une autre entreprise : cloisonné.
    { code: 'F', createdByUid: 'owner-1', companyId: 'co-2' },
    { code: 'G', createdByUid: 'owner-1', billingCompanyId: 'co-2' },
  ];
  assert.deepEqual(companyChantiers(projects, company).map(project => project.code), ['A', 'B', 'C']);
  assert.equal(isCompanyChantier({ billingCompanyId: 'co-1' }, { companyId: '' }), false);
  assert.equal(isCompanyChantier({ createdByUid: '' }, { companyId: 'co-1', ownerUid: '' }), false);
  assert.deepEqual(companyChantiers(null, company), []);
});

test('full admin rights exclude site direction and assigned conductors', () => {
  const user = { uid: 'u', status: 'approved' };
  const member = extra => ({ userUid: 'u', projectCode: 'SITE', status: 'approved', chantierRole: 'member', ...extra });
  const project = { code: 'SITE', createdByUid: 'boss' };
  const company = { ...project, mode: 'company', companyId: 'co', conductorIds: ['u'] };
  assert.equal(hasFullProjectAdminRights(project, user, member({ chantierRole: 'admin' })), true);
  assert.equal(hasFullProjectAdminRights(project, user, member({ terrainRole: 'direction_chantier' })), false);
  assert.equal(hasFullProjectAdminRights({ ...project, createdByUid: 'u' }, user, member()), true);
  assert.equal(hasFullProjectAdminRights(company, { ...user, companyId: 'co', companyRole: 'company_admin' }, member()), true);
  assert.equal(hasFullProjectAdminRights(company, { ...user, companyId: 'co', companyRole: 'conducteur_travaux' }, member()), false);
});

test('attente de la fiche du chantier : seulement quand elle peut changer le rôle', () => {
  const uid = 'u';
  const project = extra => ({ code: 'P1', mode: 'company', companyId: 'c', ...extra });
  const member = { userUid: uid, projectCode: 'P1', status: 'approved', chantierRole: 'member', terrainRole: 'compagnon' };
  const admin = { ...member, chantierRole: 'admin' };
  const user = extra => ({ uid, status: 'approved', ...extra });
  assert.equal(roleDependsOnProject(user(), member), false);
  assert.equal(roleDependsOnProject(user(), admin), false);
  assert.equal(roleDependsOnProject(user({ companyRole: 'company_admin', companyId: 'c' }), member), true);
  assert.equal(roleDependsOnProject(user({ companyRole: 'conducteur_travaux', companyId: 'c' }), admin), true);
  assert.equal(roleDependsOnProject(user({ accountTier: 'creator' }), member), true);
  // Administrateur par son adhésion : même réponse avec ou sans la fiche.
  assert.equal(canManageProjectScope({ code: 'P1' }, user(), admin), true);
  assert.equal(canManageProjectScope(project(), user(), admin), true);
});
