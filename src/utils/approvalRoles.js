export const APPROVAL_ROLES = Object.freeze([
  { value: 'Compagnon', label: 'scope.roles.companion' },
  { value: 'Compagnon intérimaire', label: 'scope.roles.interimCompanion' },
  { value: 'Chef d’équipe', label: 'scope.roles.teamLead' },
  { value: 'Intervenant', label: 'scope.roles.intervenant' },
  { value: 'Direction chantier', label: 'scope.roles.siteDirection' },
  { value: 'Bureau / Coordination', label: 'scope.roles.officeCoordination' },
]);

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
  };
}

export function isAllowedProfileRole(role) {
  return typeof role === 'string' && role.trim().length > 0
    && role.trim().toLowerCase() !== 'admin';
}
