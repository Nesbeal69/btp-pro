const { createHash } = require("node:crypto");
const { notificationLifecycle } = require("./notificationExpiry");

function teamIds(data) {
  return [...new Set([
    data?.teamId,
    ...(Array.isArray(data?.targetTeamIds) ? data.targetTeamIds : []),
  ].filter(id => typeof id === "string" && id.length > 0))];
}

function buildTransferNotifications({ before, after, eventId, eventTime, reclamationId }) {
  if (!eventId || !reclamationId || !after?.projectCode
    || before?.projectCode !== after.projectCode) return [];
  const previous = new Set(teamIds(before));
  return teamIds(after).filter(id => !previous.has(id)).map(teamId => ({
    id: `transfer-${createHash("sha256").update(JSON.stringify([eventId, teamId])).digest("hex")}`,
    data: {
      projectCode: after.projectCode,
      targetUserId: "all",
      tabName: "reclamations",
      title: "Réclamation affectée à votre équipe",
      message: `Une réclamation concernant le logement ${after.apartment || "concerné"} a été affectée à votre équipe.`,
      teamId,
      scopeType: "team",
      isGlobalAdminBroadcast: false,
      reclamationId,
      createdAt: eventTime,
      ...notificationLifecycle(eventTime),
    },
  }));
}

module.exports = { buildTransferNotifications };
