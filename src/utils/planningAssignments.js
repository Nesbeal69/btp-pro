import { addDays } from './isoWeek.js';
import { normalizePlanColor } from './planColors.js';
import { filterProjectPlansForUser } from './projectScope.js';
import { PLAN_SLOT_TYPES } from './workSchedule.js';

// Accueil : feuilles du jour, avec exactement le filtre de l'onglet Planning (données déjà chargées).
export function plansForDay(plans, { date, canViewAll = false, ...scope }) {
  const dayPlans = (plans || []).filter(plan => plan.date === date);
  return canViewAll ? dayPlans : filterProjectPlansForUser(dayPlans, scope);
}

// Tâche adressée à toute une équipe, et non à une personne.
export const isTeamWidePlan = plan => Boolean(plan?.teamId) && planSelectedIds(plan).includes('all');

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

// Prochain jour travaillé après `fromDate` (jour suivant si aucun dans les 14 jours).
export function nextPlanDate(fromDate, isWorkingDay = () => true, maxDays = 14) {
  for (let offset = 1; offset <= maxDays; offset += 1) {
    const date = addDays(fromDate, offset);
    if (isWorkingDay(date)) return date;
  }
  return addDays(fromDate, 1);
}

// Brouillon de création à partir d'une feuille existante (« Dupliquer ») : même diffusion, mêmes
// compagnons encore disponibles, mêmes tâches (créneau, horaire, titre, consignes, catégorie, couleur),
// sans identifiant de rappel (un nouveau est créé à l'enregistrement) ni pièce jointe.
export function planDuplicateDraft(plan, { date = '', availableIds = null } = {}) {
  const selected = planSelectedIds(plan || {});
  const broadcast = selected.includes('all');
  let targetUserIds = broadcast
    ? ['all']
    : selected.map(Number).filter(id => Number.isSafeInteger(id) && id > 0);
  const before = targetUserIds.length;
  if (!broadcast && availableIds) {
    const available = new Set([...availableIds].map(String));
    targetUserIds = targetUserIds.filter(id => available.has(String(id)));
  }
  const source = Array.isArray(plan?.tasksList) && plan.tasksList.length
    ? plan.tasksList
    : [{ slotType: plan?.slotType, timeLabel: plan?.timeLabel, title: plan?.title, description: plan?.description }];
  const tasksList = source.map(task => {
    const copy = {
      slotType: task?.slotType || PLAN_SLOT_TYPES.FULL_DAY,
      timeLabel: task?.timeLabel || '',
      title: task?.title || '',
      description: task?.description || '',
    };
    if (String(task?.category || '').trim()) copy.category = String(task.category).trim();
    if (normalizePlanColor(task?.color)) copy.color = task.color;
    return copy;
  });
  return {
    targetUserId: targetUserIds[0] ?? '',
    targetUserIds,
    teamId: plan?.teamId || '',
    date,
    tasksList,
    files: [],
    duplicatedFrom: plan?.date || '',
    droppedRecipients: before - targetUserIds.length,
  };
}
