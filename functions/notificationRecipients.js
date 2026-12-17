const tabPermissions = {
  planning: "canViewPlanning",
  requests: "canViewRequests",
  reclamations: "canViewReclamations",
  workers: "canViewWorkers",
  tools: "canViewTools",
  pointage: "canViewPointage",
  security: null,
};

function isWithinWorkingHours(date) {
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Paris",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const parts = Object.fromEntries(dateParts.map(part => [part.type, part.value]));
  const day = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[parts.weekday];
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);

  if (day === 0 || day === 6) return false;
  if (day === 5) return minutes >= 480 && minutes <= 780;
  return minutes >= 480 && minutes <= 1020;
}

function isValidUserId(value) {
  return (Number.isSafeInteger(value) && value > 0)
    || (typeof value === "string" && value !== "");
}

function isProjectAdmin(project, membership, user) {
  if (membership.chantierRole === "admin" || membership.terrainRole === "direction_chantier") return true;
  if (!project) return false;
  const isCompany = project.mode === "company"
    || (project.mode !== "individual" && typeof project.companyId === "string");
  if (!isCompany) {
    return project.ownerId === membership.userUid || project.createdByUid === membership.userUid;
  }
  if (typeof project.companyId !== "string" || user.companyId !== project.companyId) return false;
  if (user.companyRole === "company_admin") return true;
  return user.companyRole === "conducteur_travaux"
    && (project.ownerId === membership.userUid
      || project.createdByUid === membership.userUid
      || project.conductorId === membership.userUid
      || (Array.isArray(project.conductorIds) && project.conductorIds.includes(membership.userUid))
      || membership.chantierRole === "conducteur_travaux");
}

const NON_FIELD_TERRAIN_ROLES = ["bureau_coordination", "direction_chantier"];

// Aligne le push sur les requêtes in-app : équipe propre, dispatch de réclamations, gestion d'outillage.
function receivesTeamNotification(membership, tabName, targetTeamId, scopeType) {
  if (membership.teamId === targetTeamId) return true;
  if (scopeType !== "team") return false;
  if (tabName === "reclamations" && membership.canDispatchReclamations === true
    && !(membership.terrainRole === "chef_equipe" && membership.chantierRole !== "admin")) {
    return NON_FIELD_TERRAIN_ROLES.includes(membership.terrainRole)
      || (Array.isArray(membership.allowedTeamIds) && membership.allowedTeamIds.includes(targetTeamId));
  }
  return tabName === "tools" && membership.canManageEquipment === true;
}

// Chef d'équipe rattaché à une équipe active : il accède à tous les onglets de son équipe,
// sans case cochée, comme dans l'interface et les règles Firestore (canReadTab).
// `activeTeamIds` (équipes actives du chantier) est fourni par les chargements d'audience ;
// en son absence, l'équipe renseignée sur l'adhésion suffit.
function isTeamLeadWithTeam(membership, activeTeamIds) {
  const teamId = typeof membership.teamId === "string" ? membership.teamId : "";
  return membership.terrainRole === "chef_equipe" && membership.chantierRole !== "admin"
    && teamId !== "" && (!activeTeamIds || activeTeamIds.has(teamId));
}

// Accès d'un membre à un onglet : administrateur, chef d'équipe, permission explicite ou capacité de son adhésion.
function hasTabAccess({ project, membership, user, tabName, teamId = null, activeTeamIds = null }) {
  if (!Object.prototype.hasOwnProperty.call(tabPermissions, tabName)) return false;
  if (isTeamLeadWithTeam(membership, activeTeamIds)) return true;
  const permissionField = tabPermissions[tabName];
  const hasCapability = (tabName === "tools" && membership.canManageEquipment === true)
    || (tabName === "reclamations" && (
      (membership.canDispatchReclamations === true
        && !(membership.terrainRole === "chef_equipe" && membership.chantierRole !== "admin"))
      || (membership.terrainRole === "chef_equipe" && teamId != null && membership.teamId === teamId)
    ));
  return isProjectAdmin(project, membership, user)
    || !permissionField || user[permissionField] === true || hasCapability;
}

function selectEligibleRecipients({ projectCode, project, tabName, targetUserId,
  targetUserUid, targetTeamId, scopeType, eventTime, memberships, usersByUid }) {
  if (!Object.prototype.hasOwnProperty.call(tabPermissions, tabName)) return [];
  if (tabName === "security"
    && (typeof targetUserUid !== "string" || !targetUserUid.trim())) return [];
  if (targetTeamId != null && (typeof targetTeamId !== "string" || !targetTeamId.trim())) return [];
  if (scopeType === "team" && !targetTeamId) return [];

  const values = Array.isArray(targetUserId) ? targetUserId : [targetUserId];
  const all = values.includes("all");
  const targets = new Set(values.filter(isValidUserId));
  const sendAt = new Date(eventTime || Date.now());
  const eligible = new Set();

  memberships.forEach(membership => {
    const uid = membership.userUid;
    if (typeof uid !== "string" || !uid || membership.firestoreId !== `${uid}_${projectCode}`
      || membership.projectCode !== projectCode || membership.status !== "approved"
      || (targetTeamId != null
        && !receivesTeamNotification(membership, tabName, targetTeamId, scopeType))) return;
    const user = usersByUid.get(uid);
    if (!user || user.status !== "approved") return;
    if (targetUserUid != null) {
      if (targetUserUid !== uid) return;
    } else {
      const memberUserId = isValidUserId(user.userIdNum) ? user.userIdNum : user.id;
      // Firestore rules compare IDs with their original type.
      if (!all && !targets.has(memberUserId)) return;
    }

    if (!hasTabAccess({ project, membership, user, tabName, teamId: targetTeamId })) return;
    if (user.notifTabs?.[tabName] === false) return;
    if ((user.restModeEnabled ?? true) && !isWithinWorkingHours(sendAt)) return;
    eligible.add(uid);
  });
  return [...eligible];
}

/**
 * Push d'une notification personnelle (créée côté serveur pour un UID précis) : les droits ont été
 * vérifiés à la création ; on revérifie l'adhésion, le compte, la préférence d'onglet et le mode repos.
 */
function personalPushEligible({ projectCode, tabName, uid, membership, user, eventTime }) {
  if (!uid || !membership || !user) return false;
  if (membership.userUid !== uid || membership.projectCode !== projectCode
    || membership.status !== "approved" || user.status !== "approved") return false;
  if (user.notifTabs?.[tabName] === false) return false;
  if ((user.restModeEnabled ?? true) && !isWithinWorkingHours(new Date(eventTime || Date.now()))) return false;
  return true;
}

module.exports = {
  hasTabAccess, isProjectAdmin, isWithinWorkingHours, personalPushEligible, selectEligibleRecipients, tabPermissions,
};
