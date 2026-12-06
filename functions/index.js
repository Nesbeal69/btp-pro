const { getApps, initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const logger = require("firebase-functions/logger");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { buildSecurityTalkNotifications } = require("./securityTalkNotifications");

if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();
const messaging = getMessaging();
const region = "europe-west9";
const tabPermissions = {
  planning: "canViewPlanning",
  requests: "canViewRequests",
  reclamations: "canViewReclamations",
  workers: "canViewWorkers",
  tools: "canViewTools",
  pointage: "canViewPointage",
  security: null,
};
const invalidTokenCodes = new Set([
  "messaging/invalid-registration-token",
  "messaging/registration-token-not-registered",
]);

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

function chunks(items, size) {
  const result = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

function truncateUtf8(value, maxBytes) {
  let result = "";
  for (const character of String(value)) {
    if (Buffer.byteLength(result + character, "utf8") > maxBytes) break;
    result += character;
  }
  return result;
}

function notificationTargets(targetUserId) {
  const values = Array.isArray(targetUserId) ? targetUserId : [targetUserId];
  return {
    all: values.includes("all"),
    userIds: new Set(values.filter(value => Number.isSafeInteger(value) && value > 0)),
  };
}

async function getDocumentsInChunks(references, size = 100) {
  const snapshots = [];
  for (const referenceChunk of chunks(references, size)) {
    snapshots.push(...await db.getAll(...referenceChunk));
  }
  return snapshots;
}

async function getEligibleRecipients(
  projectCode,
  tabName,
  targetUserId,
  eventTime,
  targetUserUid,
  targetTeamId
) {
  if (!Object.prototype.hasOwnProperty.call(tabPermissions, tabName)) return [];
  const permissionField = tabPermissions[tabName];
  if (tabName === "security"
    && (typeof targetUserUid !== "string" || !targetUserUid.trim())) return [];

  const targets = notificationTargets(targetUserId);
  if (!targets.all && targets.userIds.size === 0) return [];

  const membershipSnapshot = await db.collection("chantier_members")
    .where("projectCode", "==", projectCode)
    .get();
  const memberships = membershipSnapshot.docs.filter(document => {
    const membership = document.data();
    const userUid = membership.userUid;
    return membership.projectCode === projectCode
      && membership.status === "approved"
      && typeof userUid === "string"
      && userUid.length > 0
      && document.id === `${userUid}_${projectCode}`;
  });
  if (memberships.length === 0) return [];

  const userSnapshots = await getDocumentsInChunks(
    memberships.map(membership => db.doc(`users/${membership.data().userUid}`))
  );
  const usersByUid = new Map(
    userSnapshots
      .filter(snapshot => snapshot.exists)
      .map(snapshot => [snapshot.id, snapshot.data()])
  );
  const sendAt = new Date(eventTime || Date.now());
  const eligibleUserIds = new Set();

  memberships.forEach(membershipSnapshot => {
    const membership = membershipSnapshot.data();
    const user = usersByUid.get(membership.userUid);
    if (!user || user.status !== "approved") return;
    if (targetUserUid && membership.userUid !== targetUserUid) return;
    if (tabName === "security"
      && typeof targetTeamId === "string"
      && membership.teamId !== targetTeamId) return;

    const memberUserId = Number.isSafeInteger(user.userIdNum)
      ? user.userIdNum
      : membership.userIdNum;
    if (!targets.all && !targets.userIds.has(memberUserId)) return;

    const isProjectAdmin = membership.chantierRole === "admin";
    const hasCapability = (tabName === "tools" && membership.canManageEquipment === true)
      || (tabName === "reclamations" && membership.canDispatchReclamations === true);
    if (!isProjectAdmin && permissionField && user[permissionField] !== true && !hasCapability) return;
    if (user.notifTabs?.[tabName] === false) return;
    if ((user.restModeEnabled ?? true) && !isWithinWorkingHours(sendAt)) return;

    eligibleUserIds.add(membership.userUid);
  });

  return [...eligibleUserIds];
}

exports.createSecurityTalkNotifications = onDocumentCreated(
  {
    document: "chantiers/{projectCode}/securityTalks/{talkId}",
    region,
  },
  async event => {
    const talk = event.data?.data();
    const { projectCode, talkId } = event.params;
    if (!talk
      || talk.projectCode !== projectCode
      || typeof talk.authorUid !== "string"
      || typeof talk.title !== "string"
      || !["all", "team"].includes(talk.shareScope)) {
      logger.warn("Invalid security talk; notifications skipped", { projectCode, talkId });
      return;
    }

    if (talk.shareScope === "team") {
      if (typeof talk.teamId !== "string" || !talk.teamId) {
        logger.warn("Team security talk has no team ID", { projectCode, talkId });
        return;
      }
      const teamSnapshot = await db.doc(`chantier_teams/${talk.teamId}`).get();
      const team = teamSnapshot.data();
      if (!teamSnapshot.exists || team.projectCode !== projectCode || team.status !== "active") {
        logger.warn("Team security talk references an inactive or foreign team", {
          projectCode,
          talkId,
          teamId: talk.teamId,
        });
        return;
      }
    } else if (talk.teamId != null) {
      logger.warn("Project-wide security talk unexpectedly references a team", { projectCode, talkId });
      return;
    }

    const membershipSnapshot = await db.collection("chantier_members")
      .where("projectCode", "==", projectCode)
      .where("status", "==", "approved")
      .get();
    const memberships = membershipSnapshot.docs.map(document => ({
      ...document.data(),
      firestoreId: document.id,
    }));
    const canonicalMemberships = memberships.filter(membership =>
      typeof membership.userUid === "string"
      && membership.firestoreId === `${membership.userUid}_${projectCode}`
    );
    const userSnapshots = await getDocumentsInChunks(
      canonicalMemberships.map(membership => db.doc(`users/${membership.userUid}`))
    );
    const usersByUid = new Map(
      userSnapshots
        .filter(snapshot => snapshot.exists)
        .map(snapshot => [snapshot.id, snapshot.data()])
    );
    const notifications = buildSecurityTalkNotifications({
      projectCode,
      talkId,
      talk,
      memberships,
      usersByUid,
      createdAt: event.time || new Date().toISOString(),
    });

    if (notifications.length === 0) {
      logger.info("No eligible security talk notification recipients", { projectCode, talkId });
      return;
    }

    for (const notificationChunk of chunks(notifications, 450)) {
      const references = notificationChunk.map(notification =>
        db.collection("notifications").doc(notification.documentId)
      );
      const existing = await getDocumentsInChunks(references);
      const batch = db.batch();
      notificationChunk.forEach((notification, index) => {
        if (!existing[index].exists) {
          batch.create(references[index], notification.data);
        }
      });
      if (existing.some(snapshot => !snapshot.exists)) {
        await batch.commit();
      }
    }

    logger.info("Security talk notifications created", {
      projectCode,
      talkId,
      recipientCount: notifications.length,
    });
  }
);

async function removeInvalidTokens(tokenRecords, response) {
  const staleReferences = [];
  response.responses.forEach((result, index) => {
    if (!result.success && invalidTokenCodes.has(result.error?.code)) {
      staleReferences.push(tokenRecords[index].reference.delete());
    }
  });
  await Promise.all(staleReferences);
}

exports.sendNotificationPush = onDocumentCreated(
  {
    document: "notifications/{notificationId}",
    region,
  },
  async event => {
    const notification = event.data?.data();
    if (!notification || typeof notification.projectCode !== "string") return;

    const projectCode = notification.projectCode.trim();
    const tabName = notification.tabName;
    if (!projectCode || !Object.prototype.hasOwnProperty.call(tabPermissions, tabName)) return;

    const recipients = await getEligibleRecipients(
      projectCode,
      tabName,
      notification.targetUserId,
      event.time,
      notification.targetUserUid,
      notification.teamId
    );
    if (recipients.length === 0) {
      logger.info("No eligible push recipients", { notificationId: event.params.notificationId });
      return;
    }

    const tokenSnapshots = [];
    for (const recipientChunk of chunks(recipients, 30)) {
      const snapshot = await db.collection("fcmTokens")
        .where("userId", "in", recipientChunk)
        .get();
      tokenSnapshots.push(...snapshot.docs);
    }

    const tokenRecords = tokenSnapshots
      .map(document => ({
        reference: document.ref,
        userId: document.data().userId,
        token: document.data().token,
      }))
      .filter(record => recipients.includes(record.userId)
        && typeof record.token === "string"
        && record.token.length > 0);
    if (tokenRecords.length === 0) {
      logger.info("Eligible recipients have no registered push tokens", {
        notificationId: event.params.notificationId,
      });
      return;
    }

    const title = truncateUtf8(notification.title || "BÂTIR+ PRO", 240);
    const body = truncateUtf8(notification.message || "Vous avez une nouvelle notification.", 1200);
    const url = `/?pushTab=${encodeURIComponent(tabName)}&projectCode=${encodeURIComponent(projectCode)}`;
    const data = {
      notificationId: event.params.notificationId,
      projectCode,
      tabName,
      title,
      body,
      url,
    };

    for (const tokenChunk of chunks(tokenRecords, 500)) {
      const response = await messaging.sendEachForMulticast({
        tokens: tokenChunk.map(record => record.token),
        data,
        webpush: {
          headers: {
            TTL: "3600",
            Urgency: "normal",
          },
        },
      });
      await removeInvalidTokens(tokenChunk, response);
      logger.info("Notification push processed", {
        notificationId: event.params.notificationId,
        successCount: response.successCount,
        failureCount: response.failureCount,
      });
    }
  }
);
