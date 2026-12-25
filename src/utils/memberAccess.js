// Droits par module, portés par l'adhésion au chantier (affichage seulement : les règles Firestore décident).
// Même règle que functions/memberAccess.js et firestore.rules (memberRight) : l'adhésion fait foi champ par
// champ ; un champ absent (adhésion non migrée) reprend celui du compte. Voir docs/lot1-migration-droits.md.

export const ACCESS_FIELDS = Object.freeze([
  'canViewPlanning', 'canViewRequests', 'canViewReclamations', 'canViewWorkers',
  'canViewTools', 'canViewPointage', 'canAddReclamation', 'canAddRequest',
]);

export function memberRight(member, user, field) {
  if (typeof member?.[field] === 'boolean') return member[field];
  if (field === 'canAddRequest') return memberRight(member, user, 'canViewRequests');
  return user?.[field] === true;
}

export function memberAccess(member, user) {
  return Object.fromEntries(ACCESS_FIELDS.map(field => [field, memberRight(member, user, field)]));
}
