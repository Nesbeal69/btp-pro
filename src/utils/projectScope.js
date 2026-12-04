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

const asObject = value => (value && typeof value === 'object' ? value : {});
const cleanId = value => (typeof value === 'string' ? value.trim() : '');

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
  const u = asObject(user);
  return normalizeCompanyRole(u.companyRole || u.role);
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
  const m = asObject(membership);
  const u = asObject(user);
  return normalizeTerrainRole(m.terrainRole)
    || normalizeTerrainRole(u.terrainRole)
    || normalizeTerrainRole(m.role)
    || normalizeTerrainRole(u.role)
    || null;
}

export function getProjectSpecialty(membership = {}, user = {}) {
  const m = asObject(membership);
  const u = asObject(user);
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
  const m = asObject(membership);
  const u = asObject(user);
  const terrainRole = getTerrainRole(m, u);
  const specialty = String(m.specialty || m.team || u.specialty || '').trim();

  return {
    ...m,
    ...(terrainRole ? { terrainRole } : {}),
    ...(specialty ? { specialty: specialty.toLowerCase() } : {}),
  };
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
    && String(m.status || '').trim().toLowerCase() === 'approved';
  const hasProjectAdminMembership = approvedMembership
    && normalizeRoleToken(m.chantierRole) === 'admin';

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