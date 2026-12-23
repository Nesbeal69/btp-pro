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

// --- Onglet Matériel : titres, filtres et compteurs, sur les demandes déjà chargées et limitées au rôle. ---

export const PENDING = 'En attente';
export const ORDERED = 'Validé / Commandé';
export const REJECTED = 'Refusé';

// L'ancien statut « Reçu au dépôt » vaut une demande validée et reçue.
export const requestStatus = request => (request.status === 'Reçu au dépôt' ? ORDERED : request.status || PENDING);
export const isRequestReceived = request => Boolean(request.receivedDate) || request.status === 'Reçu au dépôt';
export const requesterName = request => request.requester || request.userName || 'Compagnon';
const isUrgent = request => request.urgency === 'Urgent' || request.urgency === 'Critique';

const TITLE_MAX = 64;
const ACRONYMS = new Set(['PER', 'PVC', 'LED', 'EPI', 'IPN', 'WC', 'VMC', 'RAL', 'HTA', 'BT', 'PEHD', 'OSB', 'MDF', 'CPVC', 'SDB']);

// Titre court d'une fourniture, calculé à l'affichage. Les références (tout mot avec un chiffre) ne changent
// jamais, et « … » signale toujours que la désignation saisie en dit plus.
export function supplyTitle(items) {
  const full = String(items ?? '').replace(/\s+/g, ' ').trim();
  let title = '';
  for (const part of full.split(/(?<=[^\s.]{2}[.!?])\s+/u)) {
    title = `${title} ${part}`.trim();
    if (title.length >= 12) break;
  }
  let cut = title.length < full.length;
  if (title.length > TITLE_MAX) {
    title = title.slice(0, TITLE_MAX + 1).replace(/\s+\S*$/, '').slice(0, TITLE_MAX);
    cut = true;
  }
  title = title.replace(/[\s.,;:]+$/, '');
  const letters = full.replace(/[^\p{L}]/gu, '');
  if (letters.length > 4 && letters.replace(/[^\p{Lu}]/gu, '').length > letters.length * 0.7) {
    title = title.replace(/[\p{L}\p{N}]+/gu, word => (ACRONYMS.has(word) || /\p{N}/u.test(word) ? word : word.toLowerCase()));
  }
  return title.charAt(0).toUpperCase() + title.slice(1) + (cut ? '…' : '');
}

const FILTERS = {
  all: () => true,
  urgent: request => requestStatus(request) === PENDING && isUrgent(request),
  toReceive: request => requestStatus(request) === ORDERED && !isRequestReceived(request),
  received: isRequestReceived,
};

export function requestCounts(requests) {
  const count = matches => (requests || []).filter(matches).length;
  return { pending: count(request => requestStatus(request) === PENDING), urgent: count(FILTERS.urgent), toReceive: count(FILTERS.toReceive) };
}

// status : un statut, ou 'all', 'urgent', 'toReceive', 'received'. owner : { uid, legacyId } du demandeur choisi, ou null.
export function filterRequests(requests, { status = 'all', query = '', owner = null } = {}) {
  const search = query.toLowerCase().trim();
  const matches = FILTERS[status] || (request => requestStatus(request) === status);
  return (requests || [])
    .filter(request => matches(request) && (!owner || isOwnRequest(request, owner)))
    .filter(request => !search || [request.items, requesterName(request), request.description, request.attachmentName, request.urgency, request.status]
      .some(value => String(value || '').toLowerCase().includes(search)))
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}
