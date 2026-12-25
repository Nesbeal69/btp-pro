// File des rappels planifiés : reminderQueue/{collection}_{id}, une entrée par planning ou réclamation à rappeler,
// avec l'heure du prochain rappel (dueAt). La tâche de chaque minute ne lit que les entrées arrivées à échéance,
// au lieu de relire tous les plannings et rendez-vous du jour.
//
// - syncReminder       à chaque écriture d'un planning ou d'une réclamation : pose, déplace ou retire l'entrée ;
// - runDueReminders    chaque minute : rejoue les contrôles sur la source, crée les notifications, passe au suivant ;
// - fillQueue          une fois (reminderQueueState/current) : reprend les plannings et rendez-vous déjà enregistrés.
// Collections réservées au serveur (aucune règle ne les ouvre).

const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { parisToday } = require("./parisDate");
const {
  isClosedReclamation, parisInstant, parseStartTime, planReminders, queueReminder, reclamationReminders,
} = require("./scheduledReminders");

const CATCHUP = 5 * 60000;
const PAGE = 200;
const SOURCES = Object.freeze({
  plan: { collection: "plans", field: "date", candidates: planReminders },
  reclamation: { collection: "reclamations", field: "rdvDate", candidates: reclamationReminders },
});

// Heures de début d'une source (ms), sans doublon, dans l'ordre.
function sourceInstants(kind, data) {
  if (!data) return [];
  let instants;
  if (kind === "plan") {
    const tasks = Array.isArray(data.tasksList) && data.tasksList.length
      ? data.tasksList : [{ timeLabel: data.timeLabel || "08h00 - 17h00" }];
    instants = tasks.map(task => parisInstant(data.date, parseStartTime(task?.timeLabel)));
  } else {
    instants = data.hasRdv === true && !isClosedReclamation(data) ? [parisInstant(data.rdvDate, parseStartTime(data.rdvTime))] : [];
  }
  return [...new Set(instants.filter(Boolean).map(instant => instant.getTime()))].sort((a, b) => a - b);
}

// Prochain rappel (ms) strictement après `after`, ou null.
function nextDueAt(kind, data, { after, leadMinutes }) {
  return sourceInstants(kind, data).map(instant => instant - leadMinutes * 60000).find(due => due > after) ?? null;
}

const queueRef = (db, kind, id) => db.collection("reminderQueue").doc(`${SOURCES[kind].collection}_${id}`);
const entry = (kind, id, due) => ({
  kind, sourcePath: `${SOURCES[kind].collection}/${id}`, dueAt: Timestamp.fromMillis(due), updatedAt: FieldValue.serverTimestamp(),
});

// Rien à lire ni à écrire tant que les horaires ne changent pas. La source est relue : les événements peuvent arriver
// dans le désordre.
async function syncReminder(db, kind, id, before, after, { now = Date.now(), leadMinutes = 0 } = {}) {
  if (JSON.stringify(sourceInstants(kind, before)) === JSON.stringify(sourceInstants(kind, after))) return { action: "none" };
  return db.runTransaction(async tx => {
    const source = await tx.get(db.collection(SOURCES[kind].collection).doc(id));
    const due = nextDueAt(kind, source.data(), { after: now - CATCHUP, leadMinutes });
    const ref = queueRef(db, kind, id);
    if (due == null) tx.delete(ref);
    else tx.set(ref, entry(kind, id, due));
    return { action: due == null ? "removed" : "queued" };
  });
}

// Reprise des sources déjà enregistrées, à partir d'aujourd'hui. Refaite si l'avance des rappels change.
async function fillQueue(db, { now, leadMinutes }) {
  const writer = db.bulkWriter();
  let queued = 0;
  for (const [kind, source] of Object.entries(SOURCES)) {
    const documents = await db.collection(source.collection).where(source.field, ">=", parisToday(new Date(now))).get();
    documents.forEach(document => {
      const due = nextDueAt(kind, document.data(), { after: now - CATCHUP, leadMinutes });
      if (due == null) return;
      queued += 1;
      writer.set(queueRef(db, kind, document.id), entry(kind, document.id, due));
    });
  }
  await writer.close();
  await db.doc("reminderQueueState/current").set({ leadMinutes, filledAt: FieldValue.serverTimestamp() });
  return queued;
}

let filledFor = null; // avance déjà vérifiée par cette instance : évite une lecture par minute
async function ensureFilled(db, options) {
  if (filledFor === options.leadMinutes) return 0;
  const state = await db.doc("reminderQueueState/current").get();
  const queued = state.data()?.leadMinutes === options.leadMinutes ? 0 : await fillQueue(db, options);
  filledFor = options.leadMinutes;
  return queued;
}

async function runEntry(db, document, { now, leadMinutes }) {
  const { kind, sourcePath, dueAt } = document.data();
  const source = await db.doc(sourcePath).get();
  let queued = 0;
  if (source.exists) {
    for (const candidate of SOURCES[kind].candidates(source.data(), source.id, new Date(now), leadMinutes)) {
      if (await queueReminder({ db, sourceRef: source.ref, candidateId: candidate.id, kind, now: new Date(now), leadMinutes })) queued += 1;
    }
  }
  await db.runTransaction(async tx => {
    const [current, latest] = await Promise.all([tx.get(document.ref), tx.get(source.ref)]);
    // Horaire modifié entre-temps : l'entrée posée par syncReminder fait foi.
    if (!current.exists || current.data().dueAt.toMillis() !== dueAt.toMillis()) return;
    const due = nextDueAt(kind, latest.data(), { after: now, leadMinutes });
    if (due == null) tx.delete(document.ref);
    else tx.set(document.ref, entry(kind, source.id, due));
  });
  return queued;
}

async function runDueReminders(db, { now = Date.now(), leadMinutes = 0, onError = () => {} } = {}) {
  const filled = await ensureFilled(db, { now, leadMinutes });
  const result = { due: 0, queued: 0, failures: 0, filled };
  let cursor = null;
  for (;;) {
    let page = db.collection("reminderQueue").where("dueAt", "<=", Timestamp.fromMillis(now)).orderBy("dueAt").limit(PAGE);
    if (cursor) page = page.startAfter(cursor);
    const { docs } = await page.get();
    result.due += docs.length;
    for (let index = 0; index < docs.length; index += 20) {
      const chunk = docs.slice(index, index + 20);
      const settled = await Promise.allSettled(chunk.map(document => runEntry(db, document, { now, leadMinutes })));
      settled.forEach((outcome, position) => {
        if (outcome.status === "fulfilled") { result.queued += outcome.value; return; }
        // L'entrée reste en file : nouvel essai à la minute suivante, pendant cinq minutes.
        result.failures += 1;
        onError(chunk[position].data().sourcePath, outcome.reason);
      });
    }
    if (docs.length < PAGE) return result;
    cursor = docs[docs.length - 1];
  }
}

module.exports = { fillQueue, nextDueAt, runDueReminders, sourceInstants, syncReminder };
