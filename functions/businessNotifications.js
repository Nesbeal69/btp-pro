// Événements métier → intentions de notification (qui prévenir, avec quel texte).
// Fonctions pures : les Cloud Functions résolvent ensuite les destinataires et écrivent les documents.

const PROBLEM_CONDITIONS = ["broken", "repair", "missing"];
const text = (value, max = 300) => String(value ?? "").trim().slice(0, max);
const uidOf = value => (typeof value === "string" && value.trim() ? value.trim() : null);
const teamOf = value => (typeof value === "string" && value.trim() ? value.trim() : null);
const validLegacyId = value => (Number.isSafeInteger(value) && value > 0) || (typeof value === "string" && value.trim() !== "" && value !== "all");

/** Nouvelle feuille de route : l'équipe, tout le chantier, ou la personne assignée. */
function planCreatedIntent(plan, planId, eventTime) {
  const projectCode = text(plan?.projectCode, 80);
  if (!projectCode || typeof plan.date !== "string") return null;
  const teamId = teamOf(plan.teamId);
  const author = uidOf(plan.createdByUid);
  const base = {
    projectCode, tabName: "planning", kind: "plan", createdByUid: author, createdAt: eventTime,
    excludeUids: author ? [author] : [], extra: { sourcePath: `plans/${planId}` },
  };
  if (plan.targetUserId === "all") {
    if (!teamId && !(plan.scopeType === "project" && plan.isGlobalAdminBroadcast === true)) return null;
    return {
      ...base,
      eventParts: ["plan", projectCode, plan.assignmentGroupId || planId],
      textKey: "planning.plan", textParams: { date: plan.date }, teamNameFor: teamId,
      include: teamId ? { teamIds: [teamId] } : { everyone: true }, teamId,
    };
  }
  const targetUid = uidOf(plan.targetUserUid);
  const legacy = validLegacyId(plan.targetUserId) ? [plan.targetUserId] : [];
  if (!targetUid && legacy.length === 0) return null;
  return {
    ...base,
    eventParts: ["plan", projectCode, planId],
    textKey: "planning.assigned", textParams: { date: plan.date },
    include: targetUid ? { uids: [targetUid] } : { legacyUserIds: legacy }, teamId,
  };
}

/** Nouvelle demande de matériel : administrateurs et chef de l'équipe du demandeur. */
function requestCreatedIntent(request, requestId, eventTime) {
  const projectCode = text(request?.projectCode, 80);
  const items = text(request?.items);
  if (!projectCode || !items) return null;
  const requesterUid = uidOf(request.requesterUid) || uidOf(request.createdByUid);
  const teamId = teamOf(request.teamId);
  return {
    projectCode, tabName: "requests", kind: "request", createdByUid: requesterUid, createdAt: eventTime,
    eventParts: ["request", projectCode, requestId],
    textKey: "requests.created",
    textParams: { requester: text(request.requester, 120), items, quantity: Number(request.quantity) || 1 },
    include: { admins: true, ...(teamId ? { teamLeadsOf: [teamId] } : {}) },
    excludeUids: requesterUid ? [requesterUid] : [],
    extra: { sourcePath: `requests/${requestId}` },
  };
}

/** Demande d'accès : les administrateurs du chantier. Demande acceptée : la personne, à la même occasion que son accès. */
function membershipIntent(before, after, eventId, eventTime) {
  const projectCode = text(after?.projectCode, 80);
  const memberUid = uidOf(after?.userUid);
  if (!projectCode || !memberUid || after.chantierRole !== "member" || before?.status === after.status) return null;
  const base = { projectCode, createdAt: eventTime, eventParts: ["membership", projectCode, memberUid, eventId] };
  if (after.status === "pending") {
    return {
      ...base, tabName: "accounts", kind: "access-request", createdByUid: memberUid, textKey: "accounts.requested",
      textParams: { name: text(after.userName, 120) }, include: { admins: true }, excludeUids: [memberUid],
    };
  }
  if (after.status === "approved" && before?.status === "pending") {
    return {
      ...base, tabName: "dashboard", kind: "access-approved", createdByUid: null, textKey: "accounts.approved",
      textParams: {}, include: { uids: [memberUid] }, excludeUids: [],
    };
  }
  return null;
}

/** Matériel arrivé au dépôt : le demandeur, une seule fois (quand la date de réception apparaît). */
function requestReceivedIntent(before, after, requestId, eventTime) {
  if (!after || before?.receivedDate || !after.receivedDate) return null;
  const projectCode = text(after.projectCode, 80);
  if (!projectCode || before?.projectCode !== after.projectCode) return null;
  const requesterUid = uidOf(after.requesterUid);
  const legacy = validLegacyId(after.requesterId) ? [after.requesterId] : [];
  if (!requesterUid && legacy.length === 0) return null;
  return {
    projectCode, tabName: "requests", kind: "request-received", createdByUid: null, createdAt: eventTime,
    eventParts: ["request-received", projectCode, requestId, after.receivedDate],
    textKey: "requests.received",
    textParams: { items: text(after.items), quantity: Number(after.quantity) || 1, date: after.receivedDate },
    include: requesterUid ? { uids: [requesterUid] } : { legacyUserIds: legacy },
    excludeUids: [],
    extra: { sourcePath: `requests/${requestId}` },
  };
}

const reclamationTeams = data => [...new Set([
  data?.teamId,
  ...(Array.isArray(data?.targetTeamIds) ? data.targetTeamIds : []),
].map(teamOf).filter(Boolean))];

/** Nouvelle réclamation : équipes ciblées (et leurs dispatchers), sinon tout le chantier. */
function reclamationCreatedIntent(reclamation, reclamationId, eventTime) {
  const projectCode = text(reclamation?.projectCode, 80);
  if (!projectCode || !text(reclamation.observation)) return null;
  const teams = reclamationTeams(reclamation);
  if (teams.length === 0 && reclamation.scopeType !== "project") return null;
  const author = uidOf(reclamation.createdByUid);
  return {
    projectCode, tabName: "reclamations", kind: "reclamation", createdByUid: author, createdAt: eventTime,
    eventParts: ["reclamation", projectCode, reclamationId],
    textKey: "reclamations.created",
    textParams: {
      apartment: text(reclamation.apartment, 80),
      observation: text(reclamation.observation, 600),
      rdvDate: reclamation.hasRdv ? text(reclamation.rdvDate, 20) : "",
      rdvTime: reclamation.hasRdv ? text(reclamation.rdvTime, 10) : "",
    },
    include: teams.length ? { teamIds: teams, teamDispatchers: true } : { everyone: true },
    excludeUids: author ? [author] : [],
    extra: { sourcePath: `reclamations/${reclamationId}` },
  };
}

/** Réclamation transférée : seulement les équipes nouvellement ciblées. */
function reclamationTransferIntents(before, after, reclamationId, eventId, eventTime) {
  if (!eventId || !reclamationId || !after?.projectCode || before?.projectCode !== after.projectCode) return [];
  const previous = new Set(reclamationTeams(before));
  return reclamationTeams(after).filter(teamId => !previous.has(teamId)).map(teamId => ({
    projectCode: after.projectCode, tabName: "reclamations", kind: "transfer", createdByUid: null, createdAt: eventTime,
    eventParts: ["transfer", eventId, teamId],
    textKey: "reclamations.transferred", textParams: { apartment: text(after.apartment, 80) },
    include: { teamIds: [teamId], teamDispatchers: true }, teamId,
    excludeUids: [],
    extra: { sourcePath: `reclamations/${reclamationId}`, reclamationId },
  }));
}

const toolParams = tool => ({ name: text([tool?.brand, tool?.name].filter(Boolean).join(" "), 160), serial: text(tool?.id, 80) });

/** Nouvel outil : gestionnaires et administrateurs, plus son détenteur ou le chef de son équipe. */
function equipmentCreatedIntent(tool, toolId, eventTime) {
  const projectCode = text(tool?.projectCode, 80);
  if (!projectCode) return null;
  const author = uidOf(tool.createdByUid);
  const holder = uidOf(tool.assignedUid);
  const teamId = teamOf(tool.teamId);
  return {
    projectCode, tabName: "tools", kind: "tool", createdByUid: author, createdAt: eventTime,
    eventParts: ["tool-created", projectCode, toolId],
    textKey: "tools.created", textParams: toolParams(tool),
    include: {
      admins: true, equipmentManagers: true,
      ...(holder ? { uids: [holder] } : {}),
      ...(teamId ? { teamLeadsOf: [teamId] } : {}),
    },
    excludeUids: author ? [author] : [],
    extra: { sourcePath: `equipment/${toolId}` },
  };
}

const eventsOf = tool => (Array.isArray(tool?.notes) ? tool.notes.filter(entry => entry && typeof entry === "object" && entry.type) : []);

/**
 * Nouveaux événements d'un outil : attribution (au nouveau détenteur, ou aux chefs de l'équipe)
 * et problème signalé (gestionnaires, administrateurs, chef de l'équipe détentrice).
 * Les attributions d'un même geste (même auteur, même instant) sont regroupées par destinataire.
 */
function equipmentEventIntents(before, after, toolId) {
  const projectCode = text(after?.projectCode, 80);
  if (!projectCode || before?.projectCode !== after.projectCode || after.archivedAt) return [];
  const known = new Set(eventsOf(before).map(entry => entry.id));
  const added = eventsOf(after).filter(entry => entry.id && !known.has(entry.id));
  const intents = [];
  const item = toolParams(after);
  const holder = uidOf(after.assignedUid);
  const teamId = teamOf(after.teamId);
  for (const entry of added) {
    const author = uidOf(entry.byUid);
    const createdAt = typeof entry.at === "string" ? entry.at : new Date().toISOString();
    if (entry.type === "assigned" && (holder || teamId)) {
      intents.push({
        projectCode, tabName: "tools", kind: "tool-assigned", createdByUid: author, createdAt,
        aggregate: true,
        eventParts: ["tool-assigned", projectCode, author, entry.at, holder || teamId],
        textKey: "tools.assigned", textParams: { count: 1, items: [item] }, item,
        teamNameFor: holder ? null : teamId,
        include: holder ? { uids: [holder] } : { teamLeadsOf: [teamId] },
        excludeUids: author ? [author] : [],
        extra: { sourcePath: `equipment/${toolId}` },
      });
    }
    if (entry.type === "condition" && PROBLEM_CONDITIONS.includes(entry.condition)) {
      intents.push({
        projectCode, tabName: "tools", kind: "tool-problem", createdByUid: author, createdAt,
        eventParts: ["tool-problem", projectCode, toolId, entry.id],
        textKey: "tools.problem",
        textParams: { ...item, condition: entry.condition, detail: text(entry.note, 300) },
        include: { admins: true, equipmentManagers: true, ...(teamId ? { teamLeadsOf: [teamId] } : {}) },
        excludeUids: author ? [author] : [],
        extra: { sourcePath: `equipment/${toolId}` },
      });
    }
  }
  return intents;
}

module.exports = {
  PROBLEM_CONDITIONS,
  equipmentCreatedIntent,
  equipmentEventIntents,
  membershipIntent,
  planCreatedIntent,
  reclamationCreatedIntent,
  reclamationTransferIntents,
  requestCreatedIntent,
  requestReceivedIntent,
};
