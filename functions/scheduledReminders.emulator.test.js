const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { planReminders, reclamationReminders, queueReminder, claimReminderPush } = require("./scheduledReminders");

test("transactions deduplicate reminders and recheck cancellation before queueing and sending",
  { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async () => {
    const app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `reminders-${Date.now()}`);
    const db = getFirestore(app);
    const now = new Date("2026-06-15T06:00:00Z");
    const claim = {
      projectCode: "SITE-1", hasRdv: true, rdvDate: "2026-06-15", rdvTime: "08:00",
      observation: "Fuite", status: "À faire", teamId: "a", targetTeamIds: ["a", "b"], createdByUid: "creator",
    };
    const claimRef = db.collection("reclamations").doc(`reminder-test-${Date.now()}`);
    try {
      await claimRef.set(claim);
      const candidate = reclamationReminders(claim, claimRef.id, now, 0)[0];
      const attempt = () => queueReminder({ db, sourceRef: claimRef, candidateId: candidate.id, kind: "reclamation", now, leadMinutes: 0 });
      const results = await Promise.all([attempt(), attempt(), attempt()]);
      assert.equal(results.filter(Boolean).length, 1);
      const source = await claimRef.get();
      assert.ok(source.data().scheduledReminders[candidate.id]);
      const first = db.collection("notifications").doc(`reminder-${candidate.id}-0`);
      const second = db.collection("notifications").doc(`reminder-${candidate.id}-1`);
      assert.equal((await first.get()).data().teamId, "a");
      assert.equal((await second.get()).data().teamId, "b");
      const forged = db.collection("notifications").doc(`forged-${candidate.id}`);
      await forged.set((await first.get()).data());
      assert.equal(await claimReminderPush({ db, notificationRef: forged, now, claimedAt: now }), false);
      await second.update({ projectCode: "OTHER" });
      assert.equal(await claimReminderPush({ db, notificationRef: second, now, claimedAt: now }), false);
      await second.update({ projectCode: "SITE-1" });
      const claimPush = () => claimReminderPush({ db, notificationRef: first, now, claimedAt: now });
      assert.equal((await Promise.all([claimPush(), claimPush()])).filter(Boolean).length, 1);
      await claimRef.update({ status: "Fait" });
      assert.equal(await claimReminderPush({ db, notificationRef: second, now, claimedAt: now }), false);

      const personalRef = db.collection("reclamations").doc(`reminder-personal-${Date.now()}`);
      const personalClaim = { ...claim, teamId: null, targetTeamIds: [] };
      await db.collection("users").doc("creator").set({ userIdNum: 301 });
      await personalRef.set(personalClaim);
      const personalId = reclamationReminders(personalClaim, personalRef.id, now, 0)[0].id;
      assert.equal(await queueReminder({ db, sourceRef: personalRef, candidateId: personalId, kind: "reclamation", now, leadMinutes: 0 }), true);
      const personalNotification = db.collection("notifications").doc(`reminder-${personalId}-0`);
      assert.equal((await personalNotification.get()).data().targetUserId, 301);
      assert.ok(await claimReminderPush({ db, notificationRef: personalNotification, now, claimedAt: now }));

      const other = db.collection("reclamations").doc(`reminder-cancel-${Date.now()}`);
      await other.set(claim);
      const oldId = reclamationReminders(claim, other.id, now, 0)[0].id;
      await other.update({ hasRdv: false });
      assert.equal(await queueReminder({ db, sourceRef: other, candidateId: oldId, kind: "reclamation", now, leadMinutes: 0 }), false);

      const planRef = db.collection("plans").doc(`reminder-plan-${Date.now()}`);
      const plan = {
        projectCode: "SITE-1", date: "2026-06-15", targetUserId: 301, teamId: null,
        tasksList: [{ timeLabel: "08h00 - 17h00", title: "Pose" }],
      };
      await planRef.set(plan);
      const planId = planReminders(plan, planRef.id, now, 0)[0].id;
      await planRef.update({ date: "2026-06-16" });
      assert.equal(await queueReminder({ db, sourceRef: planRef, candidateId: planId, kind: "plan", now, leadMinutes: 0 }), false);

      await planRef.set(plan);
      assert.equal(await queueReminder({ db, sourceRef: planRef, candidateId: planId, kind: "plan", now, leadMinutes: 0 }), true);
      const replacementRef = db.collection("plans").doc(`${planRef.id}-replacement`);
      await db.batch().delete(planRef).set(replacementRef, {
        ...plan, assignmentGroupId: planRef.id,
        tasksList: [{ ...plan.tasksList[0], reminderTaskId: "legacy-0", description: "Consigne actualisée" }],
      }).commit();
      const planNotification = db.collection("notifications").doc(`reminder-${planId}-0`);
      const claimed = await claimReminderPush({ db, notificationRef: planNotification, now, claimedAt: now });
      assert.match(claimed.message, /Consigne actualisée/);
    } finally {
      await deleteApp(app);
    }
  });
