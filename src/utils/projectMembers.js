import { canonicalMembershipId } from './projectScope.js';

const normalizeStatus = value => String(value || '').trim().toLowerCase();
const normalizeCode = value => String(value || '').trim().toUpperCase();
const memberUid = user => String(user?.uid || user?.firestoreId || '').trim();

export const getMembershipEventTime = membership => {
  const status = normalizeStatus(membership.status);
  const timestampFields = status === 'approved'
    ? ['approvedAt', 'joinedAt', 'updatedAt', 'createdAt']
    : status === 'pending'
      ? ['requestedAt', 'updatedAt', 'createdAt']
      : status === 'rejected'
        ? ['rejectedAt', 'updatedAt', 'createdAt']
        : status === 'revoked'
          ? ['removedAt', 'revokedAt', 'updatedAt', 'createdAt']
          : ['updatedAt', 'createdAt'];

  for (const field of timestampFields) {
    const value = membership[field];
    if (value == null) continue;
    const timestamp = typeof value.toDate === 'function'
      ? value.toDate().getTime()
      : typeof value === 'number'
        ? value
        : Date.parse(value);
    if (Number.isFinite(timestamp)) return timestamp;
  }
  return 0;
};

export const getEffectiveMembership = memberships => {
  if (!memberships?.length) return null;
  const latestForStatuses = statuses => memberships
    .filter(membership => statuses.includes(normalizeStatus(membership.status)))
    .sort((a, b) => getMembershipEventTime(b) - getMembershipEventTime(a))[0] || null;

  const approved = latestForStatuses(['approved']);
  const pending = latestForStatuses(['pending']);
  const terminal = latestForStatuses(['rejected', 'revoked']);
  const terminalTime = terminal ? getMembershipEventTime(terminal) : Number.NEGATIVE_INFINITY;
  const approvedTime = approved ? getMembershipEventTime(approved) : Number.NEGATIVE_INFINITY;
  const pendingTime = pending ? getMembershipEventTime(pending) : Number.NEGATIVE_INFINITY;

  if (terminal && terminalTime >= Math.max(approvedTime, pendingTime)) return terminal;
  if (approved && approvedTime >= terminalTime) return approved;
  if (pending && pendingTime > terminalTime) return pending;
  return terminal || approved || pending;
};

/** Adhésions d'un membre sur un chantier donné. */
export const getMemberProjectMemberships = (user, memberships, projectCode) => {
  const uid = memberUid(user);
  const code = normalizeCode(projectCode);
  if (!uid || !code) return [];
  return (memberships || []).filter(membership =>
    String(membership.userUid || '').trim() === uid
    && normalizeCode(membership.projectCode) === code
  );
};

/**
 * Un membre fait partie de l'effectif uniquement si son adhésion effective sur le chantier
 * est l'adhésion canonique `{uid}_{CODE}` et que son statut est autorisé.
 * Les champs du profil (projectCode, activeChantierCode…) ne suffisent jamais.
 */
export const isActiveProjectMember = (user, memberships, projectCode, { statuses = ['approved'] } = {}) => {
  const effective = getEffectiveMembership(getMemberProjectMemberships(user, memberships, projectCode));
  if (!effective) return false;
  if (!statuses.includes(normalizeStatus(effective.status))) return false;
  return effective.firestoreId === canonicalMembershipId(memberUid(user), projectCode);
};

/**
 * Documents à révoquer lors d'un retrait : toutes les adhésions encore actives du membre
 * sur ce chantier, l'adhésion canonique en premier.
 */
export const membershipsToRevoke = (user, memberships, projectCode) => {
  const canonicalId = canonicalMembershipId(memberUid(user), projectCode);
  return getMemberProjectMemberships(user, memberships, projectCode)
    .filter(membership => ['approved', 'pending'].includes(normalizeStatus(membership.status)))
    .filter(membership => membership.firestoreId)
    .sort((a, b) => (b.firestoreId === canonicalId) - (a.firestoreId === canonicalId));
};
