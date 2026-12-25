const assert = require("node:assert/strict");
const test = require("node:test");
const { digestPresentation, nextWorkingInstant } = require("./pushDigest");
const { personalPushEligible, selectEligibleRecipients } = require("./notificationRecipients");

const iso = (instant, schedule) => nextWorkingInstant(new Date(instant), schedule)?.toISOString() ?? null;
const days = { mon: { start: "07:30", end: "16:00" }, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null };
const schedule = { days, lunchStart: "12:00", breakMinutes: 60, quietHours: "workingHours" };

test("P1-03 : reprise suivante, heure de Paris, week-end et changement d'heure compris", () => {
  assert.equal(iso("2026-12-22T20:00:00Z"), "2026-12-23T07:00:00.000Z", "soir, reprise le lendemain à 8 h");
  assert.equal(iso("2026-12-22T04:00:00Z"), "2026-12-22T07:00:00.000Z", "tôt le matin, reprise le jour même");
  assert.equal(iso("2026-12-18T14:00:00Z"), "2026-12-21T07:00:00.000Z", "vendredi après-midi, reprise lundi");
  assert.equal(iso("2026-03-27T18:00:00Z"), "2026-03-30T06:00:00.000Z", "passage à l'heure d'été");
  assert.equal(iso("2026-12-22T20:00:00Z", schedule), "2026-12-28T06:30:00.000Z", "horaire du chantier");
});

test("P1-03 : seules les personnes bloquées par le mode repos sont mises en attente", () => {
  const member = uid => ({ firestoreId: `${uid}_S`, userUid: uid, projectCode: "S", status: "approved", teamId: "a" });
  const user = (id, extra) => ({ status: "approved", userIdNum: id, canViewPlanning: true, ...extra });
  const input = {
    projectCode: "S", project: {}, tabName: "planning", targetUserId: "all", eventTime: "2026-12-22T20:00:00Z",
    memberships: ["repos", "actif", "muet", "sans-droit"].map(member),
    usersByUid: new Map([
      ["repos", user(1, { restModeEnabled: true })], ["actif", user(2, { restModeEnabled: false })],
      ["muet", user(3, { restModeEnabled: true, notifTabs: { planning: false } })], ["sans-droit", user(4, { canViewPlanning: false })],
    ]),
  };
  assert.deepEqual(selectEligibleRecipients(input), ["actif"]);
  assert.deepEqual(selectEligibleRecipients({ ...input, resting: true }), ["repos"]);
  assert.deepEqual(selectEligibleRecipients({ ...input, resting: true, eventTime: "2026-12-22T10:00:00Z" }), []);
  const personal = { projectCode: "S", tabName: "planning", uid: "repos", membership: member("repos"), user: user(1), eventTime: input.eventTime };
  assert.equal(personalPushEligible(personal), false);
  assert.equal(personalPushEligible({ ...personal, resting: true }), true);
  assert.equal(personalPushEligible({ ...personal, resting: true, user: user(1, { notifTabs: { planning: false } }) }), false);
});

test("P1-03 : une alerte garde son texte ; plusieurs deviennent un résumé dans la langue de la personne", () => {
  const plan = { tabName: "planning", title: "Nouvelle feuille de route", message: "Pour le 23/12", projectCode: "S", language: "fr" };
  const claim = { ...plan, tabName: "reclamations", title: "Nouvelle réclamation" };
  assert.deepEqual(digestPresentation({ notifications: [plan], projectName: "Tour A", language: "fr" }).title, "📅 Nouvelle feuille de route");
  const summary = digestPresentation({ notifications: [plan, claim, plan], projectName: "Tour A", language: "fr" });
  assert.equal(summary.title, "3 alertes depuis la fin de journée");
  assert.equal(summary.body, "Tour A · 📅 2 · ⚠️ 1");
  assert.match(digestPresentation({ notifications: [plan, claim], projectName: "", language: "en" }).title, /^2 alerts/);
  for (const language of ["pt", "ro"]) assert.ok(digestPresentation({ notifications: [plan, claim], language }).title.startsWith("2 "));
});
