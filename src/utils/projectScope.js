export const PROJECT_MODES = Object.freeze({
  INDIVIDUAL: 'individual',
  COMPANY: 'company',
});

export const COMPANY_ROLES = Object.freeze([
  'company_admin',
  'conducteur_travaux',
]);

export const TERRAIN_ROLES = Object.freeze([
  'chef_equipe',
  'compagnon',
  'intervenant',
]);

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
});

const cleanId = value => typeof value === 'string' ? value.trim() : '';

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
  .replace(/[\s-]+/g, '_');

export function normalizeCompanyRole(value) {
  const role = normalizeRoleToken(value);
  return COMPANY_ROLES.includes(role) ? role : null;
}

export function getCompanyRole(user = {}) {
  return normalizeCompanyRole(user.companyRole || user.role);
}

export function normalizeTerrainRole(value) {
  const role = normalizeRoleToken(value);
  if (TERRAIN_ROLES.includes(role)) return role;

  const legacyRoles = {
    'chef_d_equipe': 'chef_equipe',
    chef_dequipe: 'chef_equipe',
    employe: 'compagnon',
    interim: 'compagnon',
    interimaire: 'compagnon',
    apprenti: 'compagnon',
    ouvrier: 'compagnon',
    ouvriers: 'compagnon',
  };
  return legacyRoles[role] || null;
}

export function getTerrainRole(membership = {}, user = {}) {
  return normalizeTerrainRole(membership.terrainRole)
    || normalizeTerrainRole(user.terrainRole)
    || normalizeTerrainRole(membership.role)
    || normalizeTerrainRole(user.role)
    || null;
}

export function getProjectSpecialty(membership = {}, user = {}) {
  return String(membership.specialty || membership.team || user.specialty || user.team || 'intervenant')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function hasProjectTabPermission(user = {}, tabName) {
  const permissionField = TAB_PERMISSION_FIELDS[tabName];
  return permissionField ? user[permissionField] !== false : true;
}

/**
 * Project documents use mode/ownerId/companyId/conductorIds.
 * Legacy records infer their mode from companyId and ownerId from createdByUid.
 */
export function normalizeProjectScope(project = {}) {
  const companyId = cleanId(project.companyId);
  const explicitMode = project.mode;
  const mode = explicitMode === PROJECT_MODES.COMPANY || explicitMode === PROJECT_MODES.INDIVIDUAL
    ? explicitMode
    : companyId ? PROJECT_MODES.COMPANY : PROJECT_MODES.INDIVIDUAL;
  const conductorIds = uniqueIds(
    Array.isArray(project.conductorIds)
      ? project.conductorIds
      : [project.conductorId]
  );

  return {
    ...project,
    mode,
    ownerId: cleanId(project.ownerId) || cleanId(project.createdByUid) || null,
    companyId: companyId || null,
    conductorIds,
  };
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
} = {}) {
  const normalizedRole = normalizeTerrainRole(terrainRole);
  if (!normalizedRole) throw new TypeError(`Unsupported terrain role: ${terrainRole}`);

  return {
    terrainRole: normalizedRole,
    specialty: String(specialty || '').trim().toLowerCase() || 'intervenant',
  };
}

export function normalizeProjectMembership(membership = {}, user = {}) {
  const terrainRole = getTerrainRole(membership, user);
  const specialty = String(membership.specialty || membership.team || user.specialty || '').trim();

  return {
    ...membership,
    ...(terrainRole ? { terrainRole } : {}),
    ...(specialty ? { specialty: specialty.toLowerCase() } : {}),
  };
}

export function canManageProjectScope(project, user, membership = {}) {
  if (!project || !user || String(user.status || '').trim().toLowerCase() !== 'approved') return false;

  const scope = normalizeProjectScope(project);
  const userId = cleanId(user.uid) || cleanId(user.firestoreId);
  if (!userId) return false;

  const projectCode = String(project.code || project.firestoreId || project.id || '').trim().toUpperCase();
  const membershipCode = String(membership.projectCode || '').trim().toUpperCase();
  const approvedMembership = Boolean(projectCode)
    && membershipCode === projectCode
    && String(membership.status || '').trim().toLowerCase() === 'approved';
  const hasProjectAdminMembership = approvedMembership
    && normalizeRoleToken(membership.chantierRole) === 'admin';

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
          || (approvedMembership && normalizeRoleToken(membership.chantierRole) === 'conducteur_travaux')
        )
      )
      || hasProjectAdminMembership
    );
  }

  return scope.ownerId === userId || hasProjectAdminMembership;
}
