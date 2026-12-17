const assert = require("node:assert/strict");
const test = require("node:test");
const {
  parseStartTime, parisInstant, reminderConfig, reminderDateRange, isDue,
  planReminders, reclamationReminders,
} = require("./scheduledReminders");

const now = new Date("2026-06-15T06:00:00Z");
const plan = {
  projectCode: "SITE-1", date: "2026-06-15", assignmentGroupId: "group",
  targetUserId: 301, teamId: "team-a", createdByUid: "admin",
  tasksList: [
    { reminderTaskId: "task-1", timeLabel: "08h00 - 12h00", title: "Radiateur", description: "Appartement 12" },
    { reminderTaskId: "task-2", timeLabel: "13:00 - 17:00", title: "SDB" },
  ],
};
const reclamation = {
  projectCode: "SITE-1", hasRdv: true, rdvDate: "2026-06-15", rdvTime: "08:00",
  observation: "Fuite", building: "B", apartment: "12", floor: "2",
  status: "À faire", teamId: "team-a", targetTeamIds: ["team-a", "team-b"], createdByUid: "author",
};

test("parses supported planning time labels and rejects malformed values", () => {
  assert.equal(parseStartTime("8h - 12:00"), "08:00");
  assert.equal(parseStartTime(" 13:15 – 17:00"), "13:15");
  for (const invalid of ["matin", "25h00", "08:99", "08:", "08:000", "", null]) {
    assert.equal(parseStartTime(invalid), null, String(invalid));
  }
});

test("uses Paris local time including daylight-saving gaps and repeated hours", () => {
  assert.equal(parisInstant("2026-01-15", "08:00").toISOString(), "2026-01-15T07:00:00.000Z");
  assert.equal(parisInstant("2026-06-15", "08:00").toISOString(), "2026-06-15T06:00:00.000Z");
  assert.equal(parisInstant("2026-03-29", "02:30"), null);
  assert.equal(parisInstant("2026-10-25", "02:30").toISOString(), "2026-10-25T00:30:00.000Z");
  assert.equal(parisInstant("2026-02-30", "08:00"), null);
});

test("validates deployment configuration, offsets and bounded catch-up", () => {
  assert.deepEqual(reminderConfig({}), { enabled: true, leadMinutes: 0 });
  assert.deepEqual(reminderConfig({ SCHEDULED_REMINDERS_ENABLED: "false", SCHEDULED_REMINDER_LEAD_MINUTES: "15" }),
    { enabled: false, leadMinutes: 15 });
  assert.throws(() => reminderConfig({ SCHEDULED_REMINDERS_ENABLED: "no" }));
  assert.throws(() => reminderConfig({ SCHEDULED_REMINDER_LEAD_MINUTES: "-1" }));
  assert.throws(() => reminderConfig({ SCHEDULED_REMINDER_LEAD_MINUTES: "1441" }));
  assert.equal(isDue(new Date("2026-06-15T06:15:00Z"), now, 15), true);
  assert.equal(isDue(new Date("2026-06-15T06:15:01Z"), now, 15), false);
  assert.equal(isDue(new Date("2026-06-15T05:55:00Z"), now, 0), false);
  assert.deepEqual(reminderDateRange(new Date("2026-06-15T21:59:00Z"), 2),
    { start: "2026-06-15", end: "2026-06-16" });
});

test("produces one targeted reminder per due task, with stable IDs across group edits", () => {
  const [candidate] = planReminders(plan, "original-doc", now, 0);
  assert.ok(candidate);
  assert.deepEqual(candidate.notifications[0].readBy, []);
  assert.ok(candidate.notifications[0].expireAt instanceof Date);
  assert.equal(candidate.notifications[0].targetUserId, 301);
  assert.equal(candidate.notifications[0].teamId, "team-a");
  assert.match(candidate.notifications[0].title, /Radiateur/);
  assert.match(candidate.notifications[0].message, /Appartement 12/);
  const edited = { ...plan, tasksList: [{ ...plan.tasksList[0], description: "Nouvelle consigne" }] };
  assert.equal(planReminders(edited, "replacement-doc", now, 0)[0].id, candidate.id);
  assert.notEqual(planReminders({ ...plan, targetUserId: 302 }, "other", now, 0)[0].id, candidate.id);
  assert.notEqual(planReminders({ ...plan, tasksList: [{ ...plan.tasksList[0], timeLabel: "08h01" }] },
    "doc", new Date("2026-06-15T06:01:00Z"), 0)[0].id, candidate.id);
});

test("legacy task IDs survive assigning them during an edit and removing other tasks", () => {
  const first = { timeLabel: "13h00 - 17h00", title: "Avant" };
  const second = { timeLabel: "08h00 - 12h00", title: "Après" };
  const original = { ...plan, assignmentGroupId: null, tasksList: [first, second] };
  const edited = { ...plan, assignmentGroupId: "original-doc", tasksList: [{ ...second, reminderTaskId: "legacy-1" }] };
  assert.equal(planReminders(original, "original-doc", now, 0)[0].id,
    planReminders(edited, "replacement-doc", now, 0)[0].id);
  const legacy = { ...plan, tasksList: undefined, timeLabel: undefined, title: "Ancienne feuille" };
  assert.equal(planReminders(legacy, "legacy-doc", now, 0)[0].notifications[0].title,
    "Tâche à 08:00 : Ancienne feuille");
});

test("never broadens unscoped all-recipient plans", () => {
  assert.equal(planReminders({ ...plan, teamId: null, targetUserId: "all" }, "doc", now, 0).length, 0);
  const broadcast = planReminders({
    ...plan, teamId: null, targetUserId: "all", scopeType: "project", isGlobalAdminBroadcast: true,
  }, "doc", now, 0);
  assert.equal(broadcast[0].notifications[0].scopeType, "project");
  assert.equal(planReminders({ ...plan, teamId: 4 }, "doc", now, 0).length, 0);
});

test("sends a claim appointment to each concerned team with location, time and object", () => {
  const [candidate] = reclamationReminders(reclamation, "claim", now, 0);
  assert.deepEqual(candidate.notifications.map(item => item.teamId), ["team-a", "team-b"]);
  assert.match(candidate.notifications[0].message, /SITE-1.*Bâtiment B.*Logement 12.*08:00.*Fuite/);
  assert.ok(candidate.notifications.every(item => item.targetUserId === "all" && item.scopeType === "team"));
  const [personal] = reclamationReminders({ ...reclamation, teamId: null, targetTeamIds: [] }, "claim", now, 0);
  assert.equal(personal.notifications[0].targetUserUid, "author");
  assert.equal(personal.notifications[0].scopeType, "user");
});

test("does not remind cancelled, closed, archived, undated or unaddressed claims", () => {
  for (const changes of [
    { status: "Fait" }, { status: "Annulée" }, { status: "Clôturé" }, { archivedAt: "2026-06-01" },
    { hasRdv: false }, { rdvTime: "" }, { targetTeamIds: "bad" },
    { teamId: null, targetTeamIds: [], createdByUid: "" },
  ]) {
    assert.deepEqual(reclamationReminders({ ...reclamation, ...changes }, "claim", now, 0), []);
  }
});
