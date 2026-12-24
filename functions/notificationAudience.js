// Calcul unique des destinataires : une notification par destinataire, identifié par son UID.
// La même sélection sert à l'in-app et au push (le push n'ajoute que le mode repos et les appareils).
const { createHash } = require("node:crypto");
const { hasTabAccess, isProjectAdmin } = require("./notificationRecipients");
const { notificationLanguage, renderNotification } = require("./notificationCopy");
const { notificationLifecycle } = require("./notificationExpiry");

const isTeamLead = membership => membership.terrainRole === "chef_equipe" && membership.chantierRole !== "admin";
const NON_FIELD_TERRAIN_ROLES = ["bureau_coordination", "direction_chantier"];

/** Dispatcher autorisé à recevoir les réclamations d'une équipe (aligné sur les règles Firestore). */
function canDispatchToTeam(membership, teamId) {
  return membership.canDispatchReclamations === true && !isTeamLead(membership)
    && (NON_FIELD_TERRAIN_ROLES.includes(membership.terrainRole)
      || (Array.isArray(membership.allowedTeamIds) && membership.allowedTeamIds.includes(teamId)));
}

const legacyUserId = user => user.userIdNum ?? user.id;

/**
 * Destinataires d'une notification métier.
 * `include` décrit qui est concerné : tout le chantier, des équipes (avec leurs dispatchers de
 * réclamations si `teamDispatchers`), des UID, d'anciens identifiants numériques, les administrateurs,
 * les gestionnaires d'outillage, le bureau qui répartit les réclamations ou les chefs de certaines équipes.
 * Chaque destinataire doit aussi avoir accès à l'onglet et ne pas l'avoir coupé dans ses préférences.
 */
function selectRecipients({
  projectCode, project, memberships, usersByUid, tabName, include = {}, excludeUids = [], teamId = null, activeTeamIds = null,
}) {
  const teamIds = new Set((include.teamIds || []).filter(id => typeof id === "string" && id));
  const leadTeamIds = new Set((include.teamLeadsOf || []).filter(id => typeof id === "string" && id));
  const uids = new Set((include.uids || []).filter(uid => typeof uid === "string" && uid));
  const legacyIds = new Set((include.legacyUserIds || []).map(String));
  const excluded = new Set(excludeUids.filter(Boolean));
  const recipients = new Map();

  memberships.forEach(membership => {
    const uid = membership.userUid;
    if (typeof uid !== "string" || !uid || excluded.has(uid) || recipients.has(uid)
      || membership.firestoreId !== `${uid}_${projectCode}`
      || membership.projectCode !== projectCode || membership.status !== "approved") return;
    const user = usersByUid.get(uid);
    if (!user || user.status !== "approved") return;

    const concerned = include.everyone === true
      || uids.has(uid)
      || (legacyIds.size > 0 && legacyUserId(user) != null && legacyIds.has(String(legacyUserId(user))))
      || teamIds.has(membership.teamId)
      || (include.teamDispatchers === true && [...teamIds].some(id => canDispatchToTeam(membership, id)))
      || (leadTeamIds.has(membership.teamId) && isTeamLead(membership))
      || (include.admins === true && isProjectAdmin(project, membership, user))
      || (include.officeDispatchers === true && membership.canDispatchReclamations === true
        && membership.terrainRole === "bureau_coordination")
      || (include.equipmentManagers === true && membership.canManageEquipment === true);
    if (!concerned) return;

    const contextTeamId = teamId || (teamIds.has(membership.teamId) ? membership.teamId : null);
    if (!hasTabAccess({ project, membership, user, tabName, teamId: contextTeamId, activeTeamIds })) return;
    if (user.notifTabs?.[tabName] === false) return;
    recipients.set(uid, { uid, language: notificationLanguage(user) });
  });
  return [...recipients.values()];
}

// Firestore refuse les valeurs `undefined` : on ne garde que des données sérialisables.
const cleanParams = params => JSON.parse(JSON.stringify(params || {}));

const hash = parts => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 40);

/** Identifiant stable d'une notification pour un événement et un destinataire (rejouable sans doublon). */
function notificationDocumentId(kind, eventParts, uid) {
  return `${kind}-${hash(eventParts)}-${uid}`.slice(0, 1400);
}

/** Documents prêts à écrire : texte dans la langue du destinataire, lecture vierge, expiration. */
function buildRecipientNotifications({ projectCode, tabName, kind, eventParts, textKey, textParams, createdByUid, createdAt, recipients, extra = {} }) {
  return recipients.map(({ uid, language }) => ({
    id: notificationDocumentId(kind, eventParts, uid),
    data: {
      projectCode,
      tabName,
      targetUserUid: uid,
      scopeType: "user",
      teamId: null,
      isGlobalAdminBroadcast: false,
      ...renderNotification(textKey, textParams, language),
      language,
      textKey,
      textParams: cleanParams(textParams),
      createdByUid: createdByUid || "system",
      createdAt,
      ...notificationLifecycle(createdAt),
      ...extra,
    },
  }));
}

module.exports = { buildRecipientNotifications, canDispatchToTeam, notificationDocumentId, selectRecipients };
