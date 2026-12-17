// Écriture des notifications métier : destinataires résolus une seule fois, un document par UID.
const { buildRecipientNotifications, selectRecipients } = require("./notificationAudience");
const { renderNotification } = require("./notificationCopy");

function chunks(items, size) {
  const result = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

/** Membres approuvés (adhésion canonique), profils et fiche chantier d'un projet. */
async function loadProjectAudience(db, projectCode) {
  const [membershipSnapshot, projectSnapshot, teamSnapshot] = await Promise.all([
    db.collection("chantier_members").where("projectCode", "==", projectCode).where("status", "==", "approved").get(),
    db.doc(`chantiers/${projectCode}`).get(),
    db.collection("chantier_teams").where("projectCode", "==", projectCode).where("status", "==", "active").get(),
  ]);
  const memberships = membershipSnapshot.docs.map(document => ({ ...document.data(), firestoreId: document.id }));
  const refs = [...new Set(memberships.map(membership => membership.userUid).filter(uid => typeof uid === "string" && uid))]
    .map(uid => db.collection("users").doc(uid));
  const usersByUid = new Map();
  for (const refChunk of chunks(refs, 100)) {
    (await db.getAll(...refChunk)).forEach(snapshot => {
      if (snapshot.exists) usersByUid.set(snapshot.id, snapshot.data());
    });
  }
  return {
    memberships, usersByUid,
    project: projectSnapshot.exists ? projectSnapshot.data() : null,
    activeTeamIds: new Set(teamSnapshot.docs.map(document => document.id)),
  };
}

/** Nom d'une équipe active du chantier, ou chaîne vide. */
async function teamName(db, projectCode, teamId) {
  if (!teamId) return "";
  const snapshot = await db.doc(`chantier_teams/${teamId}`).get();
  const team = snapshot.exists ? snapshot.data() : null;
  return team && team.projectCode === projectCode ? String(team.name || "").slice(0, 120) : "";
}

/** Crée les documents absents (réessai sûr : un document existant n'est jamais réécrit). */
async function createMissing(db, notifications) {
  let created = 0;
  for (const notificationChunk of chunks(notifications, 400)) {
    const refs = notificationChunk.map(notification => db.collection("notifications").doc(notification.id));
    const existing = await db.getAll(...refs);
    const batch = db.batch();
    let pending = 0;
    notificationChunk.forEach((notification, index) => {
      if (existing[index].exists) return;
      batch.create(refs[index], notification.data);
      pending += 1;
    });
    if (pending) {
      await batch.commit();
      created += pending;
    }
  }
  return created;
}

/** Ajoute un outil à une notification d'attribution regroupée (même geste, même destinataire). */
function mergeAssignedTool(existing, item) {
  const items = Array.isArray(existing?.textParams?.items) ? existing.textParams.items : [];
  if (items.some(current => current.serial === item.serial && current.name === item.name)) return null;
  const nextItems = [...items, item].slice(0, 50);
  const textParams = { ...existing.textParams, items: nextItems, count: nextItems.length };
  return { textParams, ...renderNotification(existing.textKey, textParams, existing.language) };
}

async function upsertAggregated(db, notifications, item) {
  let written = 0;
  for (const notification of notifications) {
    const ref = db.collection("notifications").doc(notification.id);
    const changed = await db.runTransaction(async transaction => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) {
        transaction.create(ref, notification.data);
        return true;
      }
      const update = mergeAssignedTool(snapshot.data(), item);
      if (!update) return false;
      transaction.update(ref, { ...update, read: false, readBy: [] });
      return true;
    });
    if (changed) written += 1;
  }
  return written;
}

/** Résout les destinataires d'une intention et écrit leurs notifications. */
async function dispatchIntent(db, intent, audience) {
  const context = audience || await loadProjectAudience(db, intent.projectCode);
  const recipients = selectRecipients({
    projectCode: intent.projectCode, project: context.project, memberships: context.memberships,
    usersByUid: context.usersByUid, tabName: intent.tabName, include: intent.include,
    excludeUids: intent.excludeUids || [], teamId: intent.teamId || null, activeTeamIds: context.activeTeamIds || null,
  });
  if (recipients.length === 0) return { recipients: 0, written: 0 };
  const name = intent.teamNameFor ? await teamName(db, intent.projectCode, intent.teamNameFor) : "";
  const notifications = buildRecipientNotifications({
    projectCode: intent.projectCode, tabName: intent.tabName, kind: intent.kind, eventParts: intent.eventParts,
    textKey: intent.textKey, textParams: name ? { ...intent.textParams, teamName: name } : intent.textParams,
    createdByUid: intent.createdByUid, createdAt: intent.createdAt || new Date().toISOString(),
    recipients, extra: intent.extra || {},
  });
  const written = intent.aggregate
    ? await upsertAggregated(db, notifications, intent.item)
    : await createMissing(db, notifications);
  return { recipients: recipients.length, written };
}

module.exports = { dispatchIntent, loadProjectAudience, mergeAssignedTool };
