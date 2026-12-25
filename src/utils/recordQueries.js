// Lectures des plannings et des pointages selon le rôle : contraintes prouvables par firestore.rules.
// La borne de date est ajoutée par recordHistory.js.
const both = (code, ...constraints) => [['projectCode', '==', code], ...constraints];

export function planSpecs({ projectCode, isAdmin, canViewAll, isTeamLead, teamId, userId }) {
  if (isAdmin || canViewAll) return [both(projectCode)];
  // Seule la requête `in` sur targetUserId est prouvable par les règles (array-contains est refusé).
  const own = userId == null ? [] : [userId];
  const scoped = (scopeType, targets, ...constraints) => (targets.length === 0 ? [] : [
    both(projectCode, ['scopeType', '==', scopeType], ...constraints, ['targetUserId', 'in', targets]),
  ]);
  const personal = isTeamLead ? [['teamId', '==', null]] : [];
  return [
    ...scoped('user', own, ...personal),
    ...(!teamId ? [] : isTeamLead
      ? [both(projectCode, ['scopeType', '==', 'team'], ['teamId', '==', teamId])]
      : scoped('team', [...own, 'all'], ['teamId', '==', teamId])),
    ...scoped('project', ['all'], ['isGlobalAdminBroadcast', '==', true], ['teamId', '==', null]),
    ...scoped(null, own, ...personal),
  ];
}

export function pointageSpecs({ projectCode, isAdmin, isTeamLead, teamId, userId, userUid }) {
  const own = userId == null ? [] : [both(projectCode, ['userId', '==', userId])];
  if (isAdmin) return [both(projectCode)];
  if (!isTeamLead) return own;
  return [
    ...(teamId ? [both(projectCode, ['teamId', '==', teamId])] : []),
    ...own,
    ...(userUid ? [both(projectCode, ['userUid', '==', userUid])] : []),
  ];
}

// Journées encore à traiter, même très anciennes : elles restent signalées en dehors de la période suivie.
export function openPointageSpecs({ projectCode, isAdmin, isTeamLead, teamId, userId }) {
  const states = ['state', 'in', ['submitted', 'rejected']];
  if (!isAdmin && !isTeamLead) return userId == null ? [] : [both(projectCode, ['userId', '==', userId], states)];
  if (!isAdmin && !teamId) return [];
  const team = isAdmin ? both(projectCode) : both(projectCode, ['teamId', '==', teamId]);
  return [[...team, states], [...team, ['changeRequest', '!=', null]]];
}
