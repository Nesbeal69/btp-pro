// Demandes de matériel : identification du demandeur par son UID, l'ancien identifiant numérique étant facultatif.

const validLegacyId = value => (Number.isSafeInteger(value) && value > 0)
  || (typeof value === 'string' && value.trim() !== '');

/**
 * Ancien identifiant numérique du profil, s'il existe (même logique que `currentNumericUserId` des règles),
 * sinon `null` : un compte récent, identifié par son seul UID, n'en a pas besoin.
 */
export function legacyRequesterId(user) {
  if (validLegacyId(user?.userIdNum)) return user.userIdNum;
  if (validLegacyId(user?.id)) return user.id;
  return null;
}

/** Demande créée par cet utilisateur : par son UID, ou par l'ancien identifiant pour l'historique. */
export function isOwnRequest(request, { uid, legacyId } = {}) {
  if (!request) return false;
  if (uid && request.requesterUid === uid) return true;
  return legacyId != null && legacyId !== ''
    && request.requesterId != null && String(request.requesterId) === String(legacyId);
}
