export const PROJECT_MODES = Object.freeze({
  INDIVIDUAL: 'individual',
  COMPANY: 'company',
});

export const PROJECT_TEAM_COLLECTION = 'chantier_teams';

export const COMPANY_ROLES = Object.freeze([
  'company_admin',
  'conducteur_travaux',
]);

export const TERRAIN_ROLES = Object.freeze([
  'chef_equipe',
  'compagnon',
  'compagnon_interimaire',
  'intervenant',
  'direction_chantier',
  'bureau_coordination',
]);

export const NON_FIELD_TERRAIN_ROLES = Object.freeze([
  'bureau_coordination',
  'direction_chantier',
]);

// Rôles de pilotage : attribués, retirés et révoqués par un administrateur seulement.
export const PILOT_TERRAIN_ROLES = Object.freeze(['direction_chantier']);

export const isFieldWorkerRole = role => !NON_FIELD_TERRAIN_ROLES.includes(normalizeTerrainRole(role));

export const TAB_PERMISSION_FIELDS = Object.freeze({
  planning: 'canViewPlanning',
  materiel: 'canViewRequests',
  requests: 'canViewRequests',
  reclamations: 'canViewReclamations',
  workers: 'canViewWorkers',
  effectifs: 'canViewWorkers',
  tools: 'canViewTools',
  outillage: 'canViewTools',
  pointage: 'canViewPointage',
  quitus: 'canViewQuitus',
});

const asObject = value => (value && typeof value === 'object' ? value : {});
const cleanId = value => (typeof value === 'string' ? value.trim() : '');
const normalizeProjectCode = value => String(value || '').trim().toUpperCase();

export const canonicalMembershipId = (userUid, projectCode) =>
  `${String(userUid || '').trim()}_${normalizeProjectCode(projectCode)}`;

export function getReadableProjectMemberships(memberships, {
  projectCode,
  isAdmin = false,
  isTeamLead = false,
  teamId,
} = {}) {
  if (!projectCode) return [];
  return (Array.isArray(memberships) ? memberships : []).filter(membership => {
    const uid = cleanId(membership.userUid);
    return uid
      && membership.userUid === uid
      && membership.projectCode === projectCode
      && membership.firestoreId === canonicalMembershipId(uid, projectCode)
      && (membership.status === 'approved' || (isAdmin && membership.status === 'pending'))
      && (!isTeamLead || (teamId && membership.teamId === teamId));
  });
}

export function getPrivateProfileUids(profiles, memberships, requests, {
  projectCode,
  userUid,
  isAdmin = false,
  canViewWorkers = false,
  isTeamLead = false,
  teamId,
} = {}) {
  const ownUid = cleanId(userUid);
  const readableMembers = getReadableProjectMemberships(memberships, {
    projectCode, isAdmin, isTeamLead, teamId,
  });
  const memberUids = new Set(readableMembers.map(membership => membership.userUid));
  const acceptedTargets = new Set((Array.isArray(requests) ? requests : [])
    .filter(request => request.projectCode === projectCode
      && request.requesterUid === ownUid
      && request.status === 'accepted'
      && request.firestoreId === `${projectCode}_${ownUid}_${request.targetUid}`)
    .map(request => request.targetUid));
  const contacts = new Set(ownUid ? [ownUid] : []);
  const emails = new Set();
  if (canViewWorkers) {
    (Array.isArray(profiles) ? profiles : []).forEach(profile => {
      const uid = cleanId(profile?.firestoreId);
      if (!uid || !memberUids.has(uid)) return;
      if (isAdmin || (profile.status === 'approved'
        && (profile.sharePhone === undefined || profile.sharePhone === true || acceptedTargets.has(uid)))) contacts.add(uid);
      if (isAdmin) emails.add(uid);
    });
  }
  return { contacts: [...contacts].sort(), emails: [...emails].sort() };
}

const uniqueIds = values => [...new Set(
  (Array.isArray(values) ? values : [])
    .map(cleanId)
    .filter(Boolean)
)];

const normalizeRoleToken = value => String(value || '')
  .trim()
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/['’]/g, '')
  .replace(/[\s/-]+/g, '_');

export function normalizeCompanyRole(value) {
  const role = normalizeRoleToken(value);
  return COMPANY_ROLES.includes(role) ? role : null;
}

export function getCompanyRole(user = {}) {
  const u = asObject(user);
  return normalizeCompanyRole(u.companyRole);
}

export function normalizeTerrainRole(value) {
  const role = normalizeRoleToken(value);
  if (TERRAIN_ROLES.includes(role)) return role;

  const legacyRoles = {
    'chef_d_equipe': 'chef_equipe',
    chef_dequipe: 'chef_equipe',
    employe: 'compagnon',
    interim: 'compagnon_interimaire',
    interimaire: 'compagnon_interimaire',
    apprenti: 'compagnon',
    ouvrier: 'compagnon',
    ouvriers: 'compagnon',
    conductrice_principale: 'direction_chantier',
    conducteur_principal: 'direction_chantier',
    direction_de_chantier: 'direction_chantier',
    bureau: 'bureau_coordination',
    coordination: 'bureau_coordination',
    profil_bureau: 'bureau_coordination',
    profil_bureau_transverse: 'bureau_coordination',
    bureau_transverse: 'bureau_coordination',
    profil_transverse: 'bureau_coordination',
    transverse: 'bureau_coordination',
  };
  return legacyRoles[role] || null;
}

export function getTerrainRole(membership = {}, user = {}) {
  const m = asObject(membership);
  const u = asObject(user);
  if (Object.keys(m).length > 0) {
    return normalizeTerrainRole(m.terrainRole)
      || normalizeTerrainRole(m.role)
      || null;
  }
  return normalizeTerrainRole(u.terrainRole)
    || normalizeTerrainRole(u.role)
    || null;
}

export function getProjectSpecialty(membership = {}, user = {}) {
  const m = asObject(membership);
  const u = asObject(user);
  const terrainRole = getTerrainRole(m, u);
  if (!isFieldWorkerRole(terrainRole)) {
    const label = terrainRole === 'direction_chantier' ? 'Direction chantier' : 'Bureau / Coordination';
    return String(m.specialty || u.specialty || label).trim().toLowerCase().replace(/\s+/g, ' ');
  }
  return String(m.specialty || m.team || u.specialty || u.team || 'intervenant')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function hasProjectTabPermission(user = {}, tabName) {
  const u = asObject(user);
  const permissionField = TAB_PERMISSION_FIELDS[tabName];
  return permissionField ? u[permissionField] !== false : true;
}

export function buildProjectTeamFields({ projectCode, name, createdByUid } = {}) {
  const normalizedProjectCode = normalizeProjectCode(projectCode);
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedCreatorUid = cleanId(createdByUid);
  if (!normalizedProjectCode) throw new TypeError('projectCode must be a non-empty string');
  if (!normalizedName) throw new TypeError('name must be a non-empty string');
  if (!normalizedCreatorUid) throw new TypeError('createdByUid must be a non-empty user uid');

  return {
    projectCode: normalizedProjectCode,
    name: normalizedName,
    createdByUid: normalizedCreatorUid,
    status: 'active',
  };
}

export function normalizeProjectTeam(team = {}, teamId) {
  const value = asObject(team);
  const normalizedTeamId = cleanId(value.teamId) || cleanId(teamId);
  const normalizedCode = normalizeProjectCode(value.projectCode);
  const normalizedName = typeof value.name === 'string' ? value.name.trim() : '';

  return {
    ...value,
    ...(normalizedTeamId ? { teamId: normalizedTeamId } : {}),
    ...(normalizedCode ? { projectCode: normalizedCode } : {}),
    ...(typeof value.name === 'string' ? { name: normalizedName } : {}),
    status: cleanId(value.status) || 'active',
  };
}

export function getProjectTeamId(membership = {}) {
  return cleanId(asObject(membership).teamId) || null;
}

export function getEquipmentTeamId(equipment = {}) {
  const value = asObject(equipment);
  const teamId = Object.prototype.hasOwnProperty.call(value, 'teamId')
    ? value.teamId
    : value.assignedTeamId;
  return cleanId(teamId) || null;
}

export function getEquipmentAssignedUid(equipment = {}) {
  const value = asObject(equipment);
  const assignedUid = Object.prototype.hasOwnProperty.call(value, 'assignedUid')
    ? value.assignedUid
    : value.assignedUserId;
  return String(assignedUid ?? '').trim() || null;
}

export function filterProjectTeamRecords(records, {
  projectCode,
  teamId,
  isProjectAdmin = false,
  includeGlobalAdminBroadcast = false,
} = {}) {
  const normalizedProjectCode = normalizeProjectCode(projectCode);
  const normalizedTeamId = cleanId(teamId);
  if (!normalizedProjectCode) return [];

  return (Array.isArray(records) ? records : []).filter(record => {
    const value = asObject(record);
    if (normalizeProjectCode(value.projectCode) !== normalizedProjectCode) return false;
    const isGlobalBroadcast = includeGlobalAdminBroadcast
      && value.scopeType === 'project'
      && value.isGlobalAdminBroadcast === true
      && value.teamId == null;
    return isProjectAdmin
      || isGlobalBroadcast
      || Boolean(normalizedTeamId && cleanId(value.teamId) === normalizedTeamId);
  });
}

export function isUnassignedLegacyReclamation(record) {
  const value = asObject(record);
  return (value.teamId == null || value.teamId === '')
    && (value.targetTeamIds == null || (Array.isArray(value.targetTeamIds) && value.targetTeamIds.length === 0))
    && value.scopeType == null;
}

// Réclamation d'administrateur sans équipe : lisible par tout le chantier (même définition dans firestore.rules).
export function isProjectWideReclamation(record) {
  const value = asObject(record);
  return value.scopeType === 'project' && !cleanId(value.teamId)
    && Array.isArray(value.targetTeamIds) && value.targetTeamIds.length === 0;
}

export function filterProjectReclamationsForTeams(records, {
  projectCode,
  teamIds = [],
  creatorUid,
  strictTeam = false,
} = {}) {
  const normalizedProjectCode = normalizeProjectCode(projectCode);
  const normalizedTeamIds = new Set(uniqueIds(teamIds));
  const normalizedCreatorUid = cleanId(creatorUid);
  if (!normalizedProjectCode) return [];

  return (Array.isArray(records) ? records : []).filter(record => {
    const value = asObject(record);
    if (normalizeProjectCode(value.projectCode) !== normalizedProjectCode) return false;
    if (isProjectWideReclamation(value)) return true;
    if (!strictTeam && isUnassignedLegacyReclamation(value)) return true;
    if (!strictTeam && normalizedCreatorUid && cleanId(value.createdByUid) === normalizedCreatorUid) return true;

    const recordTeamIds = [
      value.teamId,
      ...(Array.isArray(value.targetTeamIds) ? value.targetTeamIds : []),
    ].map(cleanId).filter(Boolean);
    return recordTeamIds.some(teamId => normalizedTeamIds.has(teamId));
  });
}

export function filterProjectTeamRecordsIncludingOwn(records, {
  projectCode,
  teamId,
  userUid,
  userId,
} = {}) {
  const normalizedProjectCode = normalizeProjectCode(projectCode);
  const normalizedTeamId = cleanId(teamId);
  const normalizedUserUid = cleanId(userUid);
  const normalizedUserId = userId == null ? '' : String(userId).trim();
  if (!normalizedProjectCode) return [];

  return (Array.isArray(records) ? records : []).filter(record => {
    const value = asObject(record);
    if (normalizeProjectCode(value.projectCode) !== normalizedProjectCode) return false;
    const belongsToTeam = normalizedTeamId && cleanId(value.teamId) === normalizedTeamId;
    const belongsToUser = Boolean(
      (normalizedUserUid && [value.requesterUid, value.userUid].some(uid => cleanId(uid) === normalizedUserUid))
      || (normalizedUserId && [value.requesterId, value.userId].some(id => String(id ?? '').trim() === normalizedUserId))
    );
    return Boolean(belongsToTeam || belongsToUser);
  });
}

export function filterProjectPlansForTeamLead(records, {
  projectCode,
  teamId,
  userId,
} = {}) {
  const normalizedProjectCode = normalizeProjectCode(projectCode);
  const normalizedTeamId = cleanId(teamId);
  const normalizedUserId = userId == null ? '' : String(userId).trim();
  if (!normalizedProjectCode) return [];

  return (Array.isArray(records) ? records : []).filter(record => {
    const value = asObject(record);
    if (normalizeProjectCode(value.projectCode) !== normalizedProjectCode) return false;

    const isTeamPlan = Boolean(normalizedTeamId)
      && value.scopeType === 'team'
      && cleanId(value.teamId) === normalizedTeamId;
    const isGlobalAdminBroadcast = value.scopeType === 'project'
      && value.isGlobalAdminBroadcast === true
      && value.teamId == null;
    const targets = [
      ...(value.targetUserId == null ? [] : [value.targetUserId]),
      ...(Array.isArray(value.targetUserIds) ? value.targetUserIds : []),
    ];
    const isOwnUserPlan = Boolean(normalizedUserId)
      && (value.scopeType === 'user' || value.scopeType == null)
      && value.teamId == null
      && targets.some(target => target !== 'all' && String(target) === normalizedUserId);

    return isTeamPlan || isGlobalAdminBroadcast || isOwnUserPlan;
  });
}

export function filterProjectPlansForUser(records, {
  projectCode,
  userId,
  teamId,
  isTeamLead = false,
} = {}) {
  const normalizedProjectCode = normalizeProjectCode(projectCode);
  const normalizedUserId = userId == null ? '' : String(userId).trim();
  const normalizedTeamId = cleanId(teamId);
  if (!normalizedProjectCode || (!normalizedUserId && !isTeamLead)) return [];

  return (Array.isArray(records) ? records : []).filter(record => {
    const value = asObject(record);
    if (normalizeProjectCode(value.projectCode) !== normalizedProjectCode) return false;

    const targets = [
      ...(value.targetUserId == null ? [] : [value.targetUserId]),
      ...(Array.isArray(value.targetUserIds) ? value.targetUserIds : []),
    ];
    const targetsUser = targets.some(target =>
      target !== 'all' && String(target) === normalizedUserId
    );
    const isExplicitProjectBroadcast = value.scopeType === 'project'
      && value.isGlobalAdminBroadcast === true
      && value.teamId == null;
    if (isExplicitProjectBroadcast) return true;

    if (value.scopeType === 'team'
      && normalizedTeamId
      && cleanId(value.teamId) === normalizedTeamId) {
      return isTeamLead || targetsUser || targets.includes('all');
    }

    if (!isTeamLead
      && value.scopeType == null
      && normalizedTeamId
      && cleanId(value.teamId) === normalizedTeamId
      && (targetsUser || targets.includes('all'))) {
      return true;
    }

    return (value.scopeType === 'user' || value.scopeType == null)
      && value.teamId == null
      && targetsUser
      && !targets.includes('all');
  });
}

export function filterProjectPlansForTeam(records, {
  projectCode,
  teamId,
  memberUserIds = [],
} = {}) {
  const normalizedProjectCode = normalizeProjectCode(projectCode);
  const normalizedTeamId = cleanId(teamId);
  const normalizedMemberUserIds = new Set(
    (Array.isArray(memberUserIds) ? memberUserIds : [])
      .map(value => String(value ?? '').trim())
      .filter(Boolean)
  );
  if (!normalizedProjectCode || !normalizedTeamId) return [];

  return (Array.isArray(records) ? records : []).filter(record => {
    const value = asObject(record);
    if (normalizeProjectCode(value.projectCode) !== normalizedProjectCode) return false;

    const isGlobalAdminBroadcast = value.scopeType === 'project'
      && value.isGlobalAdminBroadcast === true
      && value.teamId == null;
    if (isGlobalAdminBroadcast) return true;

    const recordTeamId = cleanId(value.teamId);
    if (recordTeamId) return recordTeamId === normalizedTeamId;
    if (value.scopeType !== 'user' && value.scopeType != null) return false;

    const targets = [
      ...(value.targetUserId == null ? [] : [value.targetUserId]),
      ...(Array.isArray(value.targetUserIds) ? value.targetUserIds : []),
    ];
    return !targets.includes('all')
      && targets.some(target => normalizedMemberUserIds.has(String(target)));
  });
}

/**
 * Project documents use mode/ownerId/companyId/conductorIds.
 * Legacy records infer their mode from companyId and ownerId from createdByUid.
 */
export function normalizeProjectScope(project = {}) {
  const p = asObject(project);
  const companyId = cleanId(p.companyId);
  const explicitMode = p.mode;
  const mode = explicitMode === PROJECT_MODES.COMPANY || explicitMode === PROJECT_MODES.INDIVIDUAL
    ? explicitMode
    : companyId ? PROJECT_MODES.COMPANY : PROJECT_MODES.INDIVIDUAL;
  const conductorIds = uniqueIds(
    Array.isArray(p.conductorIds)
      ? p.conductorIds
      : [p.conductorId]
  );

  return {
    ...p,
    mode,
    ownerId: cleanId(p.ownerId) || cleanId(p.createdByUid) || null,
    companyId: companyId || null,
    conductorIds,
  };
}

// Chantier d'une entreprise : rattaché (companyId), payé par elle (billingCompanyId) ou créé par son
// propriétaire. Même périmètre que listCompanyChantiers et le webhook Stripe (functions/).
export function isCompanyChantier(project, { companyId, ownerUid } = {}) {
  const p = asObject(project);
  const id = cleanId(companyId);
  if (!id) return false;
  const owner = cleanId(ownerUid);
  // Même cloisonnement que le serveur (companyProjects) : rattaché ou facturé ailleurs = jamais compté.
  if ([p.companyId, p.billingCompanyId].some(value => cleanId(value) && cleanId(value) !== id)) return false;
  return cleanId(p.companyId) === id
    || cleanId(p.billingCompanyId) === id
    || Boolean(owner && cleanId(p.createdByUid) === owner);
}

// Compteur « Chantiers accessibles » : chantiers de l'entreprise parmi ceux où l'utilisateur a accès.
export function companyChantiers(projects, company = {}) {
  return (Array.isArray(projects) ? projects : []).filter(project => isCompanyChantier(project, company));
}

export function buildProjectScopeFields({
  mode = PROJECT_MODES.INDIVIDUAL,
  ownerId,
  companyId,
  conductorIds = [],
} = {}) {
  const normalizedOwnerId = cleanId(ownerId);
  const normalizedCompanyId = cleanId(companyId);
  if (!normalizedOwnerId) throw new TypeError('ownerId must be a non-empty user uid');
  if (![PROJECT_MODES.INDIVIDUAL, PROJECT_MODES.COMPANY].includes(mode)) {
    throw new TypeError(`Unsupported project mode: ${mode}`);
  }
  if (mode === PROJECT_MODES.COMPANY && !normalizedCompanyId) {
    throw new TypeError('companyId is required for company projects');
  }
  if (mode === PROJECT_MODES.INDIVIDUAL && normalizedCompanyId) {
    throw new TypeError('companyId is not used for individual projects');
  }

  const fields = {
    mode,
    ownerId: normalizedOwnerId,
    createdByUid: normalizedOwnerId,
  };
  if (mode === PROJECT_MODES.COMPANY) {
    fields.companyId = normalizedCompanyId;
    fields.conductorIds = uniqueIds([normalizedOwnerId, ...conductorIds]);
  }
  return fields;
}

export function buildProjectMembershipFields({
  terrainRole = 'compagnon',
  specialty = 'intervenant',
  teamId,
} = {}) {
  const normalizedRole = normalizeTerrainRole(terrainRole);
  if (!normalizedRole) throw new TypeError(`Unsupported terrain role: ${terrainRole}`);
  const normalizedTeamId = teamId == null ? '' : cleanId(teamId);
  if (teamId != null && !normalizedTeamId) {
    throw new TypeError('teamId must be a non-empty string when provided');
  }

  return {
    terrainRole: normalizedRole,
    specialty: String(specialty || '').trim().toLowerCase() || 'intervenant',
    ...(normalizedTeamId ? { teamId: normalizedTeamId } : {}),
  };
}

export function normalizeProjectMembership(membership = {}, user = {}) {
  const m = asObject(membership);
  const u = asObject(user);
  const terrainRole = getTerrainRole(m, u);
  const specialty = String(m.specialty || m.team || u.specialty || '').trim();
  const teamId = cleanId(m.teamId);
  const normalizedMembership = { ...m };
  if (teamId) normalizedMembership.teamId = teamId;
  else delete normalizedMembership.teamId;

  return {
    ...normalizedMembership,
    ...(teamId ? { teamId } : {}),
    ...(terrainRole ? { terrainRole } : {}),
    ...(specialty ? { specialty: specialty.toLowerCase() } : {}),
  };
}

/**
 * Administrateur au sens strict (chantier, entreprise ou créateur d'un chantier individuel), sans la
 * direction de chantier. Copie d'affichage : les règles Firestore et les Cloud Functions appliquent ce contrôle.
 */
export function hasFullProjectAdminRights(project, user, membership = {}) {
  if (!canManageProjectScope(project, user, membership)) return false;
  if (normalizeRoleToken(membership?.chantierRole) === 'admin') return true;
  const scope = normalizeProjectScope(project);
  return scope.mode === PROJECT_MODES.COMPANY
    ? getCompanyRole(user) === 'company_admin' && cleanId(user.companyId) === scope.companyId
    : scope.ownerId === (cleanId(user.uid) || cleanId(user.firestoreId));
}

// La fiche du chantier peut-elle changer le rôle ? Non si l'adhésion donne déjà l'administration, ni pour un membre
// sans rôle d'entreprise ni compte créateur : inutile alors de l'attendre avant de lire les données du chantier.
export function roleDependsOnProject(user, membership) {
  if (normalizeRoleToken(membership?.chantierRole) === 'admin'
    || normalizeTerrainRole(membership?.terrainRole) === 'direction_chantier') return getCompanyRole(user) === 'conducteur_travaux';
  return ['company_admin', 'conducteur_travaux'].includes(getCompanyRole(user))
    || ['creator', 'enterprise'].includes(user?.accountTier) || user?.canCreateChantiers === true;
}

export function canManageProjectScope(project, user, membership = {}) {
  if (!project || !user || String(user.status || '').trim().toLowerCase() !== 'approved') return false;

  const scope = normalizeProjectScope(project);
  const userId = cleanId(user.uid) || cleanId(user.firestoreId);
  if (!userId) return false;

  const p = asObject(project);
  const m = asObject(membership);
  const projectCode = String(p.code || p.firestoreId || p.id || '').trim().toUpperCase();
  const membershipCode = String(m.projectCode || '').trim().toUpperCase();
  const approvedMembership = Boolean(projectCode)
    && membershipCode === projectCode
    && String(m.status || '').trim().toLowerCase() === 'approved'
    && (!m.userUid || cleanId(m.userUid) === userId);
  if (!approvedMembership) return false;

  const hasProjectAdminMembership = approvedMembership
    && (normalizeRoleToken(m.chantierRole) === 'admin'
      || normalizeTerrainRole(m.terrainRole) === 'direction_chantier');

  if (scope.mode === PROJECT_MODES.COMPANY) {
    const sameCompany = scope.companyId && cleanId(user.companyId) === scope.companyId;
    if (getCompanyRole(user) === 'company_admin' && sameCompany) return true;

    return (
      (
        sameCompany
        && getCompanyRole(user) === 'conducteur_travaux'
        && (
          scope.ownerId === userId
          || scope.conductorIds.includes(userId)
          || (approvedMembership && normalizeRoleToken(m.chantierRole) === 'conducteur_travaux')
        )
      )
      || hasProjectAdminMembership
    );
  }

  return scope.ownerId === userId || hasProjectAdminMembership;
}