// Point 6 de l'audit : la tâche de chaque minute ne lit que les rappels arrivés à échéance.
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { fillQueue, runDueReminders, syncReminder } = require("./reminderQueue");

test("file des rappels : reprise, échéances, déplacement et annulation", { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async () => {
  const app = initializeApp({ projectId: "demo-reminder-queue-test" }, `queue-${Date.now()}`);
  const db = getFirestore(app);
  const at = value => Date.parse(value);
  const code = "SITE-Q";
  const task = (timeLabel, id) => ({ timeLabel, title: id, reminderTaskId: id });
  const plan = { projectCode: code, date: "2026-06-15", targetUserId: 301, targetUserIds: [301], teamId: "a", scopeType: "team", tasksList: [task("08h00 - 12h00", "matin"), task("14h00 - 17h00", "apres-midi")] };
  const claim = { projectCode: code, hasRdv: true, rdvDate: "2026-06-15", rdvTime: "08:00", observation: "Fuite", status: "À faire", teamId: "a", targetTeamIds: ["a"], createdByUid: "worker" };
  const queue = async () => Object.fromEntries((await db.collection("reminderQueue").get()).docs
    .map(item => [item.id, item.data().dueAt.toDate().toISOString()]));
  const count = async () => (await db.collection("notifications").get()).size;
  const change = async (kind, path, after) => {
    const ref = db.doc(path);
    const before = (await ref.get()).data();
    if (after) await ref.set(after); else await ref.delete();
    return syncReminder(db, kind, ref.id, before, after, { now: at("2026-06-15T05:00:00Z") });
  };
  try {
    for (const name of ["reminderQueue", "reminderQueueState", "notifications", "plans", "reclamations", "scheduledReminderEvents"]) {
      await db.recursiveDelete(db.collection(name));
    }
    await db.doc("users/worker").set({ status: "approved", userIdNum: 301, canViewPlanning: true, canViewReclamations: true });
    await db.doc(`chantier_members/worker_${code}`).set({ userUid: "worker", projectCode: code, status: "approved", teamId: "a" });
    await db.doc("plans/p1").set(plan);
    await db.doc("plans/passe").set({ ...plan, date: "2026-06-01" });

    // Première minute après la mise en ligne : les plannings déjà enregistrés entrent dans la file, sans migration.
    const first = await runDueReminders(db, { now: at("2026-06-15T05:59:00Z") });
    assert.deepEqual([first.filled, first.due, first.queued], [1, 0, 0]);
    assert.deepEqual(await queue(), { plans_p1: "2026-06-15T06:00:00.000Z" });

    assert.equal((await change("reclamation", "reclamations/r1", claim)).action, "queued");
    assert.equal((await change("reclamation", "reclamations/r1", { ...claim, observation: "Fuite au plafond" })).action, "none");

    const morning = await runDueReminders(db, { now: at("2026-06-15T06:00:00Z") });
    assert.deepEqual([morning.due, morning.queued, morning.failures], [2, 2, 0]);
    assert.equal(await count(), 2);
    assert.deepEqual(await queue(), { plans_p1: "2026-06-15T12:00:00.000Z" });
    const quiet = await runDueReminders(db, { now: at("2026-06-15T06:01:00Z") });
    assert.deepEqual([quiet.due, quiet.queued], [0, 0]);

    // Tâche de l'après-midi avancée d'une heure, puis RDV reposé et clôturé.
    await change("plan", "plans/p1", { ...plan, tasksList: [plan.tasksList[0], task("13h00 - 17h00", "apres-midi")] });
    assert.equal((await queue()).plans_p1, "2026-06-15T06:00:00.000Z"); // matin à nouveau en file, sans second rappel
    await runDueReminders(db, { now: at("2026-06-15T06:02:00Z") });
    assert.equal(await count(), 2);
    assert.equal((await queue()).plans_p1, "2026-06-15T11:00:00.000Z");
    await change("reclamation", "reclamations/r1", { ...claim, rdvTime: "10:00" });
    assert.equal((await queue()).reclamations_r1, "2026-06-15T08:00:00.000Z");
    assert.equal((await change("reclamation", "reclamations/r1", { ...claim, rdvTime: "10:00", status: "Fait" })).action, "removed");
    assert.equal((await change("plan", "plans/p1", null)).action, "removed");
    assert.deepEqual(await queue(), {});

    // Interruption de plus de cinq minutes : pas de rappel périmé, et la file repart sur la suite.
    await db.doc("plans/p2").set({ ...plan, assignmentGroupId: "p2" });
    await fillQueue(db, { now: at("2026-06-15T05:00:00Z"), leadMinutes: 0 });
    const late = await runDueReminders(db, { now: at("2026-06-15T07:00:00Z") });
    assert.deepEqual([late.due, late.queued], [1, 0]);
    assert.deepEqual(await queue(), { plans_p2: "2026-06-15T12:00:00.000Z" });
  } finally {
    await deleteApp(app);
  }
});
