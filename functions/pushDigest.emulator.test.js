// P1-03 : push créés pendant le repos, gardés puis envoyés en un seul résumé à la reprise.
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { deferPush, runDueDigests } = require("./pushDigest");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const at = value => new Date(value);
const EVENING = at("2026-12-22T20:00:00Z");
const MORNING = at("2026-12-23T07:00:00Z");
const S = "CHT-DGST22";
let app;
let db;

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-push-digest-test" }, `digest-${Date.now()}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });
test.beforeEach(async () => {
  if (skip) return;
  for (const name of ["pushDigests", "notifications", "users", "chantier_members", "chantiers"]) await db.recursiveDelete(db.collection(name));
  await db.doc(`chantiers/${S}`).set({ code: S, name: "Tour A", status: "active" });
  for (const uid of ["ana", "bob"]) {
    await db.doc(`users/${uid}`).set({ status: "approved", restModeEnabled: true, language: uid === "ana" ? "pt" : "fr" });
    await db.doc(`chantier_members/${uid}_${S}`).set({ userUid: uid, projectCode: S, status: "approved" });
  }
});

const notify = (id, extra = {}) => db.doc(`notifications/${id}`).set({
  projectCode: S, tabName: "planning", title: `Titre ${id}`, message: "Texte", language: "fr", read: false, readBy: [], ...extra,
});
const defer = (id, uids, instant = EVENING) => deferPush(db, { notificationId: id, projectCode: S, project: {}, uids, instant });
const queue = async () => (await db.collection("pushDigests").get()).docs.map(item => item.id).sort();
function outbox({ fail = false } = {}) {
  const sent = [];
  return { sent, send: async message => { if (fail) throw new Error("panne"); sent.push(message); } };
}

test("P1-03 : un seul push par personne à la reprise, et rien avant", { skip }, async () => {
  for (const id of ["n1", "n2", "n3"]) await notify(id);
  assert.equal(await defer("n1", ["ana", "bob"]), 2);
  await defer("n2", ["ana"]);
  await defer("n2", ["ana"]); // déclencheur rejoué
  await defer("n3", ["ana"], at("2026-12-23T03:00:00Z"));
  assert.deepEqual(await queue(), [`ana_${S}`, `bob_${S}`]);

  const early = outbox();
  await runDueDigests(db, { send: early.send, now: at("2026-12-23T06:55:00Z") });
  assert.equal(early.sent.length, 0);

  const { sent, send } = outbox();
  const result = await runDueDigests(db, { send, now: MORNING });
  assert.equal(result.sent, 2);
  const byUid = Object.fromEntries(sent.map(message => [message.uid, message]));
  assert.match(byUid.ana.title, /^3 /);
  assert.equal(byUid.bob.title, "📅 Titre n1");
  assert.equal(byUid.bob.notificationId, "n1");
  assert.equal(byUid.bob.projectCode, S);
  assert.deepEqual(await queue(), []);
  await runDueDigests(db, { send, now: MORNING });
  assert.equal(sent.length, 2, "jamais envoyé deux fois");
});

test("P1-03 : alerte déjà lue, supprimée ou onglet coupé entre-temps : pas de push", { skip }, async () => {
  await notify("lue", { readBy: ["ana"] });
  await notify("coupee", { tabName: "tools" });
  await db.doc("users/ana").update({ notifTabs: { tools: false } });
  for (const id of ["lue", "coupee", "supprimee"]) await defer(id, ["ana"]);
  const { sent, send } = outbox();
  await runDueDigests(db, { send, now: MORNING });
  assert.equal(sent.length, 0);
  assert.deepEqual(await queue(), []);
});

test("P1-03 : accès retiré ou chantier archivé pendant la nuit : rien n'est envoyé", { skip }, async () => {
  await notify("n1");
  await defer("n1", ["ana", "bob"]);
  await db.doc(`chantier_members/ana_${S}`).update({ status: "revoked" });
  const { sent, send } = outbox();
  await runDueDigests(db, { send, now: MORNING });
  assert.deepEqual(sent.map(message => message.uid), ["bob"]);
  await defer("n1", ["bob"]);
  await db.doc(`chantiers/${S}`).update({ status: "archived" });
  await runDueDigests(db, { send, now: MORNING });
  assert.equal(sent.length, 1);
  assert.deepEqual(await queue(), []);
});

test("P1-03 : tâche en retard hors horaires, le repos est respecté et l'envoi reporté", { skip }, async () => {
  await notify("n1");
  await defer("n1", ["bob"]);
  const { sent, send } = outbox();
  await runDueDigests(db, { send, now: at("2026-12-23T21:00:00Z") });
  assert.equal(sent.length, 0);
  const [entry] = (await db.collection("pushDigests").get()).docs;
  assert.equal(entry.data().dueAt.toDate().toISOString(), "2026-12-24T07:00:00.000Z");
});

test("P1-03 : envoi en panne, nouvel essai pendant une heure", { skip }, async () => {
  await notify("n1");
  await defer("n1", ["bob"]);
  const errors = [];
  const down = outbox({ fail: true });
  await runDueDigests(db, { send: down.send, now: MORNING, onError: (id, error) => errors.push(error.message) });
  assert.deepEqual(errors, ["panne"]);
  assert.deepEqual(await queue(), [`bob_${S}`]);
  const { sent, send } = outbox();
  await runDueDigests(db, { send, now: at("2026-12-23T07:05:00Z") });
  assert.equal(sent.length, 1);
  await defer("n1", ["bob"]);
  await runDueDigests(db, { send: down.send, now: at("2026-12-23T08:30:00Z"), onError: () => {} });
  assert.deepEqual(await queue(), [], "abandonné après une heure");
});
