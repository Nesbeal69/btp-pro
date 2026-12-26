// Push créés pendant le mode repos : pushDigests/{uid}_{projectCode}, une entrée par personne et par chantier.
// À la reprise du travail, un seul push part : l'alerte elle-même, ou un résumé s'il y en a plusieurs.
//
// - deferPush        à la création d'une notification : ajoute l'alerte à l'entrée des personnes au repos ;
// - runDueDigests    toutes les cinq minutes : ne lit que les entrées arrivées à la reprise, rejoue les contrôles
//                    (accès, chantier ouvert, onglet notifié, alerte déjà lue) et envoie.
// Collection réservée au serveur (aucune règle ne l'ouvre).
const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { isClosed } = require("./billingPlans");
const { digestTitle, notificationLanguage } = require("./notificationCopy");
const { personalPushEligible } = require("./notificationRecipients");
const { parisToday } = require("./parisDate");
const { MODULE_PREFIXES, pushPresentation, truncateUtf8 } = require("./pushPresentation");
const { parisInstant } = require("./scheduledReminders");
const { daySchedule } = require("./workSchedule");

const DAY = 24 * 60 * 60 * 1000;
const PAGE = 200;
const MAX_NOTIFICATIONS = 50;
const RETRY = 60 * 60 * 1000;
const DIGEST_TTL = "14400"; // téléphone éteint à la reprise : encore utile quatre heures

// Prochaine reprise du chantier strictement après `instant`, ou null s'il ne travaille aucun jour.
function nextWorkingInstant(instant, schedule) {
  const noon = parisInstant(parisToday(instant), "12:00").getTime();
  for (let offset = 0; offset <= 8; offset += 1) {
    const date = parisToday(new Date(noon + offset * DAY));
    const start = parisInstant(date, daySchedule(schedule, date)?.start);
    if (start && start > instant) return start;
  }
  return null;
}

const digestRef = (db, uid, projectCode) => db.collection("pushDigests").doc(`${uid}_${projectCode}`);

// Une écriture par personne au repos. Idempotent si le déclencheur est rejoué. Renvoie le nombre de personnes.
// `until` : heure après laquelle l'alerte ne sert plus (début de la tâche rappelée) ; reprise plus tardive = rien.
async function deferPush(db, { notificationId, projectCode, project, uids, instant, until = null }) {
  const due = uids.length ? nextWorkingInstant(instant, project?.workSchedule) : null;
  if (!due || (until && due > until)) return 0;
  for (let index = 0; index < uids.length; index += 450) {
    const batch = db.batch();
    uids.slice(index, index + 450).forEach(uid => batch.set(digestRef(db, uid, projectCode), {
      userUid: uid, projectCode, dueAt: Timestamp.fromDate(due), notificationIds: FieldValue.arrayUnion(notificationId),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true }));
    await batch.commit();
  }
  return uids.length;
}

function digestPresentation({ notifications, projectName, language }) {
  if (notifications.length === 1) {
    const single = pushPresentation({ notification: notifications[0], projectName });
    return { ...single, headers: { ...single.headers, TTL: DIGEST_TTL } };
  }
  const site = String(projectName || "").trim() || String(notifications[0].projectCode || "").trim();
  const counts = Object.entries(MODULE_PREFIXES)
    .map(([tabName, icon]) => [icon, notifications.filter(item => item.tabName === tabName).length])
    .filter(([, count]) => count).map(([icon, count]) => `${icon} ${count}`);
  return {
    title: digestTitle(language, notifications.length),
    body: truncateUtf8([site, ...counts].filter(Boolean).join(" · "), 1200),
    language,
    headers: { TTL: DIGEST_TTL, Urgency: "normal" },
  };
}

// Retire l'entrée avant l'envoi : deux exécutions simultanées n'envoient jamais deux fois.
const claim = (db, ref, now) => db.runTransaction(async tx => {
  const data = (await tx.get(ref)).data();
  if (!data || data.dueAt.toMillis() > now.getTime()) return null;
  tx.delete(ref);
  return data;
});

async function runEntry(db, document, { send, now, loadProject }) {
  const entry = await claim(db, document.ref, now);
  if (!entry) return "moved";
  const { userUid: uid, projectCode, notificationIds = [] } = entry;
  try {
    const [project, membershipSnap, userSnap] = await Promise.all([
      loadProject(projectCode),
      db.doc(`chantier_members/${uid}_${projectCode}`).get(),
      db.doc(`users/${uid}`).get(),
    ]);
    if (!project || isClosed(project)) return "dropped";
    const eligible = (tabName, resting) => personalPushEligible({
      projectCode, tabName, uid, resting, membership: membershipSnap.data() || null, user: userSnap.data() || null,
      eventTime: now, workSchedule: project.workSchedule,
    });
    const ids = notificationIds.slice(-MAX_NOTIFICATIONS);
    const snapshots = ids.length ? await db.getAll(...ids.map(id => db.collection("notifications").doc(id))) : [];
    const unread = snapshots.filter(item => item.exists && !(item.data().readBy || []).includes(uid));
    // Tâche en retard, ou horaire du chantier changé entre-temps : on attend la reprise suivante.
    const resting = unread.filter(item => eligible(item.data().tabName, true));
    for (const item of resting) await deferPush(db, { notificationId: item.id, projectCode, project, uids: [uid], instant: now });
    const ready = unread.filter(item => eligible(item.data().tabName, false));
    if (!ready.length) return resting.length ? "moved" : "dropped";

    const last = ready[ready.length - 1];
    await send({
      uid, projectCode, tabName: last.data().tabName, notificationId: ready.length === 1 ? last.id : `digest-${projectCode}`,
      ...digestPresentation({
        notifications: ready.map(item => item.data()), projectName: project.name, language: notificationLanguage(userSnap.data()),
      }),
    });
    return "sent";
  } catch (error) {
    // Panne passagère : remis en file et retenté pendant une heure, puis abandonné (l'alerte reste dans la cloche).
    if (now.getTime() - entry.dueAt.toMillis() < RETRY) {
      await document.ref.set({
        userUid: uid, projectCode, dueAt: entry.dueAt, notificationIds: FieldValue.arrayUnion(...notificationIds),
      }, { merge: true });
    }
    throw error;
  }
}

// send({ uid, projectCode, tabName, notificationId, title, body, language, headers }) envoie aux appareils de la personne.
async function runDueDigests(db, { send, now = new Date(), onError = () => {} }) {
  const projects = new Map();
  const loadProject = code => {
    if (!projects.has(code)) projects.set(code, db.doc(`chantiers/${code}`).get().then(snapshot => snapshot.data() || null));
    return projects.get(code);
  };
  const result = { due: 0, sent: 0, failures: 0 };
  let cursor = null;
  for (;;) {
    let page = db.collection("pushDigests").where("dueAt", "<=", Timestamp.fromDate(now)).orderBy("dueAt").limit(PAGE);
    if (cursor) page = page.startAfter(cursor);
    const { docs } = await page.get();
    result.due += docs.length;
    for (let index = 0; index < docs.length; index += 20) {
      const chunk = docs.slice(index, index + 20);
      const settled = await Promise.allSettled(chunk.map(document => runEntry(db, document, { send, now, loadProject })));
      settled.forEach((outcome, position) => {
        if (outcome.status === "rejected") { result.failures += 1; onError(chunk[position].id, outcome.reason); }
        else if (outcome.value === "sent") result.sent += 1;
      });
    }
    if (docs.length < PAGE) return result;
    cursor = docs[docs.length - 1];
  }
}

module.exports = { deferPush, digestPresentation, nextWorkingInstant, runDueDigests };
