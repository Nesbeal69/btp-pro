import { PILOT_TERRAIN_ROLES } from './projectScope.js';

// `value` : libellé enregistré sur le profil ; `terrainRole` : rôle réel, enregistré sur l'adhésion.
export const APPROVAL_ROLES = Object.freeze([
  { value: 'Compagnon', terrainRole: 'compagnon', label: 'scope.roles.companion' },
  { value: 'Compagnon intérimaire', terrainRole: 'compagnon_interimaire', label: 'scope.roles.interimCompanion' },
  { value: 'Chef d’équipe', terrainRole: 'chef_equipe', label: 'scope.roles.teamLead' },
  { value: 'Intervenant', terrainRole: 'intervenant', label: 'scope.roles.intervenant' },
  { value: 'Direction chantier', terrainRole: 'direction_chantier', label: 'scope.roles.siteDirection' },
  { value: 'Bureau / Coordination', terrainRole: 'bureau_coordination', label: 'scope.roles.officeCoordination' },
]);

export const approvalTerrainRole = value => APPROVAL_ROLES.find(role => role.value === value)?.terrainRole || 'compagnon';

// Rôles proposés à la validation : pilotage réservé aux administrateurs, rôles Pro et chef sans équipe grisés.
export function approvalRoleOptions({ canAssignPilotRoles = false, isRoleAllowed = () => true, hasTeams = false } = {}) {
  return APPROVAL_ROLES
    .filter(role => canAssignPilotRoles || !PILOT_TERRAIN_ROLES.includes(role.terrainRole))
    .map(role => {
      const proOnly = !isRoleAllowed(role.terrainRole);
      const needsTeam = role.terrainRole === 'chef_equipe' && !hasTeams;
      return { ...role, proOnly, needsTeam, disabled: proOnly || needsTeam };
    });
}

export function approvalAccessPreset(role) {
  const office = role === 'Direction chantier' || role === 'Bureau / Coordination';
  const lead = role === 'Chef d’équipe';
  const intervenant = role === 'Intervenant';
  return {
    canViewPlanning: true,
    canViewRequests: !intervenant,
    canViewReclamations: !intervenant,
    canViewWorkers: office || lead,
    canViewTools: !intervenant,
    canViewPointage: !office && !intervenant,
    canAddReclamation: false,
    canAddRequest: !intervenant,
    canViewQuitus: !intervenant,
  };
}

export function isAllowedProfileRole(role) {
  return typeof role === 'string' && role.trim().length > 0
    && role.trim().toLowerCase() !== 'admin';
}
