// Suppression des archives contre l'émulateur Firestore. Lancement : npm run test:functions-emulator.
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { purgeArchives, START } = require("./archivePurge");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const DAY = 86400000;
// Les écritures du test sont datées d'aujourd'hui par le serveur : la purge est jouée dans le futur.
const base = Math.max(Date.now(), START) + DAY;
const at = days => new Date(base + days * DAY).toISOString();
const stamp = days => Timestamp.fromMillis(base + days * DAY);
let app;
let db;
test.before(() => { if (!skip) { app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, "archive-purge"); db = getFirestore(app); } });
test.after(async () => { if (app) await deleteApp(app); });

const recordingBucket = () => { const prefixes = []; return { prefixes, deleteFiles: async ({ prefix }) => { prefixes.push(prefix); } }; };
const exists = async path => (await db.doc(path).get()).exists;

test("réclamations : 30 jours révolus seulement, jamais une réclamation active ou restaurée", { skip }, async () => {
  const code = `CHT-P${Date.now().toString(36)}`;
  const put = (id, data) => db.doc(`reclamations/${code}-${id}`).set({ projectCode: code, ...data });
  await put("old", { archivedAt: at(0) });
  await put("recent", { archivedAt: at(10) });
  await put("restored", { archivedAt: null, isArchived: false });
  await put("active", {});
  await put("flag", { isArchived: true });
  const bucket = recordingBucket();
  await purgeArchives(db, { now: base + 29 * DAY, bucket });
  assert.equal(await exists(`reclamations/${code}-old`), true, "29 jours : gardée");
  await purgeArchives(db, { now: base + 31 * DAY, bucket });
  assert.equal(await exists(`reclamations/${code}-old`), false);
  for (const id of ["recent", "restored", "active", "flag"]) assert.equal(await exists(`reclamations/${code}-${id}`), true, id);
  assert.deepEqual(bucket.prefixes.filter(prefix => prefix.includes(code)), [`reclamations/${code}/${code}-old/`]);
});

test("réclamation : horloge de l'appareil fausse, la date du serveur protège", { skip }, async () => {
  const id = `clock-${Date.now().toString(36)}`;
  await db.doc(`reclamations/${id}`).set({ projectCode: "CHT-X", archivedAt: "2020-01-01T00:00:00.000Z" });
  const written = (await db.doc(`reclamations/${id}`).get()).updateTime.toMillis();
  if (written + 29 * DAY - 30 * DAY >= START) await purgeArchives(db, { now: written + 29 * DAY });
  assert.equal(await exists(`reclamations/${id}`), true);
  await db.doc(`reclamations/${id}`).delete();
});

test("dossiers de quitus : signé, brouillon récent, actif et « Réclamations » conservés", { skip }, async () => {
  const code = `CHT-Q${Date.now().toString(36)}`;
  const form = (id, data = {}) => db.doc(`chantiers/${code}/quitusForms/${id}`).set({ name: id, archived: true, updatedAt: stamp(0), ...data });
  const quitus = (id, formId, data = {}) => db.doc(`chantiers/${code}/quitus/${id}`).set({ formId, status: "draft", updatedAt: stamp(0), ...data });
  await form("drafts"); await form("empty"); await form("signed"); await form("busy"); await form("reclamations");
  await form("recent", { updatedAt: stamp(10) }); await form("active", { archived: false });
  await quitus("d1", "drafts", { reclamationId: `${code}-r` }); await quitus("s1", "signed", { status: "signed" }); await quitus("s2", "signed");
  await quitus("b1", "busy", { updatedAt: stamp(20) }); await quitus("a1", "active");
  await db.doc(`reclamations/${code}-r`).set({ projectCode: code, quitusId: "d1", quitusStatus: "draft", quitusFolderId: "drafts" });
  const bucket = recordingBucket();
  await purgeArchives(db, { now: base + 31 * DAY, bucket });
  const left = async name => (await db.collection(`chantiers/${code}/${name}`).get()).docs.map(item => item.id).sort();
  assert.deepEqual(await left("quitusForms"), ["active", "busy", "recent", "reclamations", "signed"]);
  assert.deepEqual(await left("quitus"), ["a1", "b1", "s1", "s2"]);
  assert.deepEqual((await db.doc(`reclamations/${code}-r`).get()).data(), { projectCode: code, quitusFolderId: "drafts" });
  assert.deepEqual(bucket.prefixes.filter(prefix => prefix.includes(code)), [`quitus/${code}/d1/`]);
});

test("rien n'est supprimé avant 30 jours de mise en service", { skip }, async () => {
  assert.deepEqual(await purgeArchives(db, { now: START + 30 * DAY - 1 }), { reclamations: 0, folders: 0, drafts: 0 });
});
