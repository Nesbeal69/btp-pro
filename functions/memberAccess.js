// Droits par module, portés par l'adhésion au chantier (chantier_members/{uid}_{code}).
//
// Avant, ils étaient portés par le compte : un droit donné par une entreprise valait sur les chantiers des
// autres. L'adhésion fait foi champ par champ ; un champ absent (adhésion non migrée) reprend celui du compte.
// Même repli dans firestore.rules (memberRight) et src/utils/memberAccess.js : à retirer ensemble une fois
// migrateMemberAccess.js appliqué (docs/lot1-migration-droits.md).

const ACCESS_FIELDS = Object.freeze([
  "canViewPlanning", "canViewRequests", "canViewReclamations", "canViewWorkers",
  "canViewTools", "canViewPointage", "canAddReclamation", "canAddRequest", "canViewQuitus",
]);

const clean = value => String(value ?? "").trim();

// Droits d'une adhésion. « canAddRequest » du compte n'a jamais été appliqué (toujours faux pour un membre
// validé) : sans valeur sur l'adhésion, il suit la lecture du matériel, comme dans l'usage réel.
function memberRight(member, user, field) {
  if (typeof member?.[field] === "boolean") return member[field];
  if (field === "canAddRequest") return memberRight(member, user, "canViewRequests");
  // Droit ajouté après coup, jamais porté par le compte : ouvert, sauf aux intervenants (même repli dans les règles).
  if (field === "canViewQuitus") return clean(member?.terrainRole).toLowerCase() !== "intervenant";
  return user?.[field] === true;
}

function effectiveAccess(member, user) {
  return Object.fromEntries(ACCESS_FIELDS.map(field => [field, memberRight(member, user, field)]));
}

// Droits de départ selon le rôle terrain : mêmes valeurs que approvalAccessPreset (src/utils/approvalRoles.js).
function accessPreset(terrainRole) {
  const role = clean(terrainRole).toLowerCase();
  const office = role === "direction_chantier" || role === "bureau_coordination";
  const intervenant = role === "intervenant";
  return {
    canViewPlanning: true,
    canViewRequests: !intervenant,
    canViewReclamations: !intervenant,
    canViewWorkers: office || role === "chef_equipe",
    canViewTools: !intervenant,
    canViewPointage: !office && !intervenant,
    canAddReclamation: false,
    canAddRequest: !intervenant,
    canViewQuitus: !intervenant,
  };
}

// Champs à écrire sur une adhésion pour la migrer : seulement ceux qui manquent. null si rien à faire.
function missingAccess(member, user) {
  if (!member || member.status !== "approved") return null;
  const missing = ACCESS_FIELDS.filter(field => typeof member[field] !== "boolean");
  if (!missing.length) return null;
  const access = effectiveAccess(member, user);
  return Object.fromEntries(missing.map(field => [field, access[field]]));
}

module.exports = { ACCESS_FIELDS, accessPreset, effectiveAccess, memberRight, missingAccess };
