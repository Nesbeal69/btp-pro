const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { planReminders, reclamationReminders, queueReminder, claimReminderPush } = require("./scheduledReminders");

test("transactions deduplicate reminders, write one notification per recipient UID and recheck before sending",
  { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async () => {
    const app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `reminders-${Date.now()}`);
    const db = getFirestore(app);
    const now = new Date("2026-06-15T06:00:00Z");
    const projectCode = `SITE-${Date.now()}`;
    const permissions = { status: "approved", canViewPlanning: true, canViewReclamations: true };
    const people = [
      { uid: "worker-a", teamId: "a", user: { ...permissions, language: "pt" } },
      { uid: "worker-b", teamId: "b", user: { ...permissions, userIdNum: 302 } },
      { uid: "creator", teamId: "a", user: { ...permissions, userIdNum: 301 } },
      { uid: "muted", teamId: "a", user: { ...permissions, notifTabs: { reclamations: false } } },
    ];
    const claim = {
      projectCode, hasRdv: true, rdvDate: "2026-06-15", rdvTime: "08:00",
      observation: "Fuite", status: "À faire", teamId: "a", targetTeamIds: ["a", "b"], createdByUid: "creator",
    };
    const claimRef = db.collection("reclamations").doc(`reminder-test-${Date.now()}`);
    const notificationRef = (eventId, uid) => db.collection("notifications").doc(`reminder-${eventId}-${uid}`);
    try {
      await Promise.all(people.flatMap(person => [
        db.collection("users").doc(person.uid).set(person.user),
        db.collection("chantier_members").doc(`${person.uid}_${projectCode}`).set({
          userUid: person.uid, projectCode, status: "approved", teamId: person.teamId,
        }),
      ]));
      await claimRef.set(claim);
      const candidate = reclamationReminders(claim, claimRef.id, now, 0)[0];
      const attempt = () => queueReminder({ db, sourceRef: claimRef, candidateId: candidate.id, kind: "reclamation", now, leadMinutes: 0 });
      const results = await Promise.all([attempt(), attempt(), attempt()]);
      assert.equal(results.filter(Boolean).length, 1);
      const source = await claimRef.get();
      assert.ok(source.data().scheduledReminders[candidate.id]);
      const event = await db.collection("scheduledReminderEvents").doc(candidate.id).get();
      assert.deepEqual([...event.data().recipientUids].sort(), ["creator", "worker-a", "worker-b"]);
      assert.equal((await notificationRef(candidate.id, "muted").get()).exists, false);

      const first = notificationRef(candidate.id, "worker-a");
      const second = notificationRef(candidate.id, "worker-b");
      const firstData = (await first.get()).data();
      assert.equal(firstData.targetUserUid, "worker-a");
      assert.equal(firstData.language, "pt");
      assert.equal(firstData.reminderScope.teamId, "a");
      assert.deepEqual(firstData.readBy, []);
      assert.ok(firstData.expireAt);
      assert.equal((await second.get()).data().reminderScope.teamId, "b");

      const forged = db.collection("notifications").doc(`forged-${candidate.id}`);
      await forged.set(firstData);
      assert.equal(await claimReminderPush({ db, notificationRef: forged, now, claimedAt: now }), false);
      const intruder = notificationRef(candidate.id, "muted");
      await intruder.set({ ...firstData, targetUserUid: "muted" });
      assert.equal(await claimReminderPush({ db, notificationRef: intruder, now, claimedAt: now }), false);
      await second.update({ projectCode: "OTHER" });
      assert.equal(await claimReminderPush({ db, notificationRef: second, now, claimedAt: now }), false);
      await second.update({ projectCode });
      const claimPush = () => claimReminderPush({ db, notificationRef: first, now, claimedAt: now });
      const claims = (await Promise.all([claimPush(), claimPush()])).filter(Boolean);
      assert.equal(claims.length, 1);
      assert.match(claims[0].title, /Visita de reclamação/);
      await claimRef.update({ status: "Fait" });
      assert.equal(await claimReminderPush({ db, notificationRef: second, now, claimedAt: now }), false);

      const personalRef = db.collection("reclamations").doc(`reminder-personal-${Date.now()}`);
      const personalClaim = { ...claim, teamId: null, targetTeamIds: [] };
      await personalRef.set(personalClaim);
      const personalId = reclamationReminders(personalClaim, personalRef.id, now, 0)[0].id;
      assert.equal(await queueReminder({ db, sourceRef: personalRef, candidateId: personalId, kind: "reclamation", now, leadMinutes: 0 }), true);
      const personalNotification = notificationRef(personalId, "creator");
      assert.equal((await personalNotification.get()).data().targetUserUid, "creator");
      assert.ok(await claimReminderPush({ db, notificationRef: personalNotification, now, claimedAt: now }));

      const other = db.collection("reclamations").doc(`reminder-cancel-${Date.now()}`);
      await other.set(claim);
      const oldId = reclamationReminders(claim, other.id, now, 0)[0].id;
      await other.update({ hasRdv: false });
      assert.equal(await queueReminder({ db, sourceRef: other, candidateId: oldId, kind: "reclamation", now, leadMinutes: 0 }), false);

      // Planning ancien format : le destinataire est retrouvé par son identifiant numérique, puis visé par son UID.
      const planRef = db.collection("plans").doc(`reminder-plan-${Date.now()}`);
      const plan = {
        projectCode, date: "2026-06-15", targetUserId: 301, teamId: null,
        tasksList: [{ timeLabel: "08h00 - 17h00", title: "Pose" }],
      };
      await planRef.set(plan);
      const planId = planReminders(plan, planRef.id, now, 0)[0].id;
      await planRef.update({ date: "2026-06-16" });
      assert.equal(await queueReminder({ db, sourceRef: planRef, candidateId: planId, kind: "plan", now, leadMinutes: 0 }), false);

      await planRef.set(plan);
      assert.equal(await queueReminder({ db, sourceRef: planRef, candidateId: planId, kind: "plan", now, leadMinutes: 0 }), true);
      const planNotification = notificationRef(planId, "creator");
      assert.equal((await planNotification.get()).data().targetUserUid, "creator");
      const replacementRef = db.collection("plans").doc(`${planRef.id}-replacement`);
      await db.batch().delete(planRef).set(replacementRef, {
        ...plan, assignmentGroupId: planRef.id,
        tasksList: [{ ...plan.tasksList[0], reminderTaskId: "legacy-0", description: "Consigne actualisée" }],
      }).commit();
      const claimed = await claimReminderPush({ db, notificationRef: planNotification, now, claimedAt: now });
      assert.match(claimed.message, /Consigne actualisée/);
    } finally {
      await deleteApp(app);
    }
  });
