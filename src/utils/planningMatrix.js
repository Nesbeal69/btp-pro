// Planning en grille (membres × jours), calculé uniquement à partir des données déjà chargées.
//
// Règle stricte, sans remplissage automatique :
// - une case (membre × jour) ne contient QUE les tâches nominatives de ce membre ce jour-là
//   (feuille dont le destinataire `targetUserId` / `targetUserIds` est ce membre) ;
// - une diffusion « toute l'équipe » ou « tout le chantier » (destinataire « all ») n'est jamais
//   recopiée dans les cases des membres : elle s'affiche sur une ligne à part, marquée « équipe »
//   ou « chantier ». Un membre sans tâche nominative garde donc une case vide ;
// - une absence ou des congés ne s'affichent que s'ils existent déjà dans les pointages chargés.

export const MATRIX_FILTERS = Object.freeze({ ALL: 'all', INCOMPLETE: 'incomplete' });

const LEAVE = 'Congés';
const ABSENCE = 'Absence';
const ALL = 'all';

const memberKeyOf = member => String(member?.userIdNum ?? member?.id ?? '').trim();
const memberName = member => `${member?.firstName || ''} ${member?.name || ''}`.trim() || memberKeyOf(member);
const clean = value => String(value ?? '').trim();

export function planTargets(plan) {
  const targets = [
    ...(plan?.targetUserId == null ? [] : [plan.targetUserId]),
    ...(Array.isArray(plan?.targetUserIds) ? plan.targetUserIds : []),
  ].map(clean).filter(Boolean);
  return [...new Set(targets)];
}

// Destinataires nominatifs (jamais « all »).
export const planNominativeTargets = plan => planTargets(plan).filter(target => target !== ALL);

// Diffusion : destinataire « all » ou aucun destinataire nominatif.
export const isBroadcastPlan = plan => planTargets(plan).includes(ALL) || planNominativeTargets(plan).length === 0;

export function planTasks(plan) {
  if (Array.isArray(plan?.tasksList) && plan.tasksList.length > 0) return plan.tasksList;
  return [{ slotType: plan?.slotType || '', timeLabel: plan?.timeLabel || '', title: plan?.title || '', description: plan?.description || '' }];
}

/**
 * Lignes de la grille selon le rôle, parmi les membres déjà chargés (seuls les rôles terrain ont un planning) :
 * administrateur ou lecture complète : tout le chantier (filtre équipe possible) ;
 * chef d'équipe : son équipe ; autres : leur propre ligne.
 */
export function scopeMatrixMembers(members, {
  isAdmin = false, canViewAll = false, isTeamLead = false, teamId = '', selfUid = '', selfId = '', teamFilter = ALL,
} = {}) {
  const self = member => (selfUid && clean(member.uid || member.firestoreId) === clean(selfUid))
    || (selfId !== '' && selfId != null && memberKeyOf(member) === clean(selfId));
  return (Array.isArray(members) ? members : []).filter(member => {
    if (!member?.isFieldWorker || !memberKeyOf(member)) return false;
    if (isAdmin || canViewAll) return teamFilter === ALL || clean(member.teamId) === teamFilter;
    if (isTeamLead) return teamId ? clean(member.teamId) === clean(teamId) : self(member);
    return self(member);
  });
}

// Absences et congés déjà saisis au pointage (journée refusée ignorée).
export function absencesFromPointages(records) {
  const map = new Map();
  (Array.isArray(records) ? records : []).forEach(record => {
    const kind = record?.status === LEAVE || record?.dayType === LEAVE ? 'leave'
      : record?.status === ABSENCE || record?.dayType === ABSENCE ? 'absence' : null;
    if (!kind || record.state === 'rejected' || !record.date) return;
    map.set(`${clean(record.userId)}|${record.date}`, kind);
  });
  return map;
}

const weekdayOf = date => new Date(`${date}T12:00:00Z`).getUTCDay();

/**
 * @param plans      feuilles déjà limitées au périmètre du rôle
 * @param members    lignes (scopeMatrixMembers)
 * @param dates      7 dates « AAAA-MM-JJ » de la semaine ISO
 * @param showSaturday  samedi affiché même sans tâche ; le dimanche n'apparaît que s'il porte une tâche
 */
export function buildPlanningMatrix({
  plans = [], members = [], dates = [], teamNames = {}, absences = new Map(), isWorkingDay = () => true,
  showSaturday = false, filter = MATRIX_FILTERS.ALL, labels = {},
} = {}) {
  const dateSet = new Set(dates);
  const memberKeys = new Set(members.map(memberKeyOf));
  const scopedTeams = new Set(members.map(member => clean(member.teamId)).filter(Boolean));
  const nominative = new Map();
  const teamBroadcast = new Map();
  const projectBroadcast = new Map();
  const seen = new Set();
  const datesWithTasks = new Set();

  const push = (map, key, date, task) => {
    const cellKey = `${key}|${date}`;
    if (!map.has(cellKey)) map.set(cellKey, []);
    map.get(cellKey).push(task);
  };

  (Array.isArray(plans) ? plans : []).forEach(plan => {
    if (!plan?.date || !dateSet.has(plan.date)) return;
    const group = clean(plan.assignmentGroupId) || clean(plan.firestoreId);
    const tasks = planTasks(plan).map((task, index) => ({ ...task, index, plan }));
    if (isBroadcastPlan(plan)) {
      const teamId = clean(plan.teamId);
      // Diffusion d'équipe : seulement pour une équipe présente dans le périmètre affiché.
      if (teamId && !scopedTeams.has(teamId)) return;
      const map = teamId ? teamBroadcast : projectBroadcast;
      tasks.forEach(task => {
        const key = `${teamId || ALL}|${plan.date}|${group}|${task.index}`;
        if (seen.has(key)) return;
        seen.add(key);
        push(map, teamId || ALL, plan.date, task);
        datesWithTasks.add(plan.date);
      });
      return;
    }
    planNominativeTargets(plan).filter(target => memberKeys.has(target)).forEach(target => {
      tasks.forEach(task => {
        const key = `${target}|${plan.date}|${group}|${task.index}`;
        if (seen.has(key)) return;
        seen.add(key);
        push(nominative, target, plan.date, task);
        datesWithTasks.add(plan.date);
      });
    });
  });

  const visibleDates = dates.filter(date => {
    const weekday = weekdayOf(date);
    if (weekday === 6) return showSaturday || datesWithTasks.has(date);
    if (weekday === 0) return datesWithTasks.has(date);
    return true;
  });
  const saturday = dates.find(date => weekdayOf(date) === 6);
  const saturdayHasTasks = Boolean(saturday && datesWithTasks.has(saturday));

  const groupsById = new Map();
  let emptyCount = 0;
  let incompleteMembers = 0;
  members.forEach(member => {
    const key = memberKeyOf(member);
    const teamId = clean(member.teamId);
    const specialty = clean(member.specialty);
    const groupId = teamId ? `team:${teamId}` : specialty ? `specialty:${specialty.toLowerCase()}` : 'none';
    const label = teamId ? (teamNames[teamId] || labels.unknownTeam || teamId)
      : specialty ? specialty.charAt(0).toLocaleUpperCase() + specialty.slice(1) : (labels.noTeam || '');
    if (!groupsById.has(groupId)) {
      groupsById.set(groupId, {
        id: groupId, teamId, label, kind: teamId ? 'team' : specialty ? 'specialty' : 'none', members: [],
        teamCells: teamId ? visibleDates.map(date => ({ date, tasks: teamBroadcast.get(`${teamId}|${date}`) || [] })) : [],
      });
    }
    let memberEmpty = 0;
    const cells = visibleDates.map(date => {
      const tasks = nominative.get(`${key}|${date}`) || [];
      const absence = absences.get(`${key}|${date}`) || null;
      const working = Boolean(isWorkingDay(date));
      const empty = tasks.length === 0 && !absence;
      if (empty && working) memberEmpty += 1;
      return { date, tasks, absence, empty, working };
    });
    emptyCount += memberEmpty;
    if (memberEmpty > 0) incompleteMembers += 1;
    groupsById.get(groupId).members.push({ key, name: memberName(member), teamId, member, cells, emptyCount: memberEmpty });
  });

  const order = { team: 0, specialty: 1, none: 2 };
  const groups = [...groupsById.values()]
    .map(group => ({
      ...group,
      members: group.members
        .filter(row => filter !== MATRIX_FILTERS.INCOMPLETE || row.emptyCount > 0)
        .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      hasTeamTasks: group.teamCells.some(cell => cell.tasks.length > 0),
    }))
    .filter(group => group.members.length > 0)
    .sort((a, b) => order[a.kind] - order[b.kind] || a.label.localeCompare(b.label, 'fr'));

  const projectCells = visibleDates.map(date => ({ date, tasks: projectBroadcast.get(`${ALL}|${date}`) || [] }));
  return {
    dates: visibleDates,
    groups,
    projectCells,
    hasProjectTasks: projectCells.some(cell => cell.tasks.length > 0),
    saturdayHasTasks,
    emptyCount,
    incompleteMembers,
    memberCount: members.length,
  };
}
