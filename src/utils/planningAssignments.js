export function planRecipientName(plan) {
  return Array.isArray(plan?.assignedUserNames) && plan.assignedUserNames.length
    ? plan.assignedUserNames.filter(Boolean).join(', ')
    : plan?.targetName || '';
}

export function planSelectedIds(plan) {
  if (Array.isArray(plan.assignedUserIds) && plan.assignedUserIds.length) return [...plan.assignedUserIds];
  if (Array.isArray(plan.targetUserIds) && plan.targetUserIds.length) return [...plan.targetUserIds];
  return [plan.targetUserId ?? 'all'];
}

export function groupPlanningAssignments(visible, allPlans = visible) {
  const seen = new Set();
  return visible.flatMap(plan => {
    const key = plan.assignmentGroupId ? `group:${plan.assignmentGroupId}` : `plan:${plan.firestoreId}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const sources = plan.assignmentGroupId
      ? allPlans.filter(item => item.assignmentGroupId === plan.assignmentGroupId)
      : [plan];
    return [{ ...plan, sourcePlanIds: sources.map(item => item.firestoreId).filter(Boolean) }];
  });
}

export function buildPlanAssignments(base, groupId, ids, names, broadcastName) {
  const isAll = ids.length === 1 && ids[0] === 'all';
  return (isAll ? ['all'] : ids).map((id, index) => ({
    ...base,
    assignmentGroupId: groupId,
    assignedUserIds: isAll ? [] : [...ids],
    assignedUserNames: isAll ? [] : [...names],
    targetUserId: id,
    targetUserIds: [id],
    targetName: isAll ? broadcastName : names[index],
  }));
}

export function searchPlanningMembers(members, search) {
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').trim();
  const term = normalize(search);
  if (!term) return members;
  return members
    .map((member, index) => {
      const first = normalize(member.firstName);
      const last = normalize(member.name);
      const full = `${first} ${last}`.trim();
      const matches = full.includes(term) || `${last} ${first}`.includes(term);
      const starts = first.startsWith(term) || last.startsWith(term);
      return { member, index, matches, starts };
    })
    .filter(item => item.matches)
    .sort((a, b) => Number(b.starts) - Number(a.starts) || a.index - b.index)
    .map(item => item.member);
}

/**
 * Modification et suppression d'une feuille : l'administrateur pour toutes, le chef d'équipe pour
 * les feuilles d'équipe qu'il a créées lui-même dans son équipe (même contrôle que les règles Firestore).
 */
export function canManagePlan(plan, { isAdmin = false, isTeamLead = false, teamId = null, uid = '' } = {}) {
  if (!plan) return false;
  if (isAdmin) return true;
  return Boolean(isTeamLead && teamId && uid
    && plan.scopeType === 'team' && plan.teamId === teamId && plan.createdByUid === uid);
}

/**
 * Feuille personnelle créée par un chef d'équipe : regroupement propre au destinataire, visé par son UID
 * (exigé par les règles). Un regroupement déjà suffixé par ce destinataire est conservé tel quel.
 */
export function teamLeadAssignment(plan, { uid, legacyId, name }) {
  const suffix = `_${uid}`;
  const groupId = String(plan.assignmentGroupId || '');
  return {
    ...plan,
    assignmentGroupId: groupId.endsWith(suffix) ? groupId : `${groupId}${suffix}`,
    targetUserUid: String(uid),
    assignedUserIds: [legacyId],
    assignedUserNames: [name],
  };
}
