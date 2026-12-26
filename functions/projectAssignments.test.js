// Sas d'entrée par code chantier : demande → attente, validation salarié, intérim (ajout, transfert,
// clôture), refus, anciens membres. Base Firestore simulée en mémoire, transactions appliquées à la fin
// (lectures avant écritures, comme Firestore). Comptes et chantiers fictifs.
const test = require("node:test");
const assert = require("node:assert/strict");
const { FieldValue } = require("firebase-admin/firestore");
const {
  approveMember, assignInterim, endMission, promoteToEmployee, setChantierEntryPolicy, syncMembershipRequest,
} = require("./projectAdmin");
const {
  assignmentOf, assignmentType, companyStaff, countsAsSeat, parseAssignmentRequest,
} = require("./projectAssignments");

const DELETE = FieldValue.delete();
const isSentinel = (value, sentinel) => value && typeof value.isEqual === "function" && value.isEqual(sentinel);
const isPlain = value => value && typeof value === "object" && !Array.isArray(value) && typeof value.isEqual !== "function";

function deepMerge(target, source) {
  const out = { ...(target || {}) };
  for (const [key, value] of Object.entries(source)) {
    if (isSentinel(value, DELETE)) delete out[key];
    else if (isPlain(value)) out[key] = deepMerge(isPlain(out[key]) ? out[key] : {}, value);
    else out[key] = typeof value?.isEqual === "function" ? "<server-timestamp>" : value;
  }
  return out;
}

function applyUpdate(data, updates) {
  const out = structuredClone(data);
  for (const [path, value] of Object.entries(updates)) {
    const keys = path.split(".");
    let node = out;
    keys.slice(0, -1).forEach(key => { node[key] = isPlain(node[key]) ? node[key] : {}; node = node[key]; });
    const last = keys.at(-1);
    if (isSentinel(value, DELETE)) delete node[last];
    else node[last] = typeof value?.isEqual === "function" ? "<server-timestamp>" : value;
  }
  return out;
}

function fakeDb(initial) {
  const store = new Map(Object.entries(structuredClone(initial)));
  const ref = (collection, id) => ({ collection, id, path: `${collection}/${id}` });
  const query = (collection, filters = []) => ({
    collection, filters, where: (field, op, value) => query(collection, [...filters, [field, value, op]]), limit: () => query(collection, filters),
  });
  const db = {
    store,
    collection: name => ({ doc: id => ref(name, id), where: (field, op, value) => query(name).where(field, op, value) }),
    runTransaction: async fn => {
      const writes = [];
      const tx = {
        get: async target => {
          assert.equal(writes.length, 0, "toutes les lectures avant les écritures");
          if (target.filters) {
            const docs = [...store.entries()]
              .filter(([path, data]) => path.startsWith(`${target.collection}/`)
                && target.filters.every(([field, value, op]) => (op === "in" && target.collection === "users" ? value.includes(data[field]) : data[field] === value)))
              .map(([path, data]) => ({ id: path.split("/")[1], ref: ref(target.collection, path.split("/")[1]), data: () => structuredClone(data) }));
            return { docs, size: docs.length };
          }
          const data = store.get(target.path);
          return { exists: data !== undefined, id: target.id, ref: target, data: () => (data === undefined ? undefined : structuredClone(data)) };
        },
        update: (target, data) => writes.push(() => {
          assert.ok(store.has(target.path), `mise à jour d'un document absent : ${target.path}`);
          store.set(target.path, applyUpdate(store.get(target.path), data));
        }),
        set: (target, data, options) => writes.push(() => {
          store.set(target.path, options?.merge ? deepMerge(store.get(target.path), data) : deepMerge({}, data));
        }),
        create: (target, data) => writes.push(() => {
          assert.ok(!store.has(target.path), `document déjà présent : ${target.path}`);
          store.set(target.path, deepMerge({}, data));
        }),
      };
      const result = await fn(tx);
      writes.forEach(write => write());
      return result;
    },
  };
  return db;
}

const A = "CHT-AAAAAA";
const B = "CHT-BBBBBB";
const NOW = () => new Date("2026-03-02T08:00:00.000Z");
const ADMIN = { uid: "adm1" };
const account = (status = "approved", extra = {}) => ({ status, firstName: "Prénom", name: "Fictif", ...extra });
const adminMembership = code => ({ userUid: "adm1", projectCode: code, chantierRole: "admin", status: "approved" });
const pendingRequest = (uid, code) => ({ userUid: uid, projectCode: code, chantierRole: "member", status: "pending", userName: `Compte ${uid}` });
const seatMember = (uid, code, extra = {}) => ({ userUid: uid, projectCode: code, chantierRole: "member", status: "approved", ...extra });

function world(extra = {}) {
  return fakeDb({
    "users/adm1": account("approved", { companyId: "co1", companyRole: "company_admin" }),
    "companies/co1": { scope: "company", ownerUid: "adm1" },
    [`chantiers/${A}`]: { code: A, billingPlan: "essentiel", mode: "company", companyId: "co1", createdByUid: "adm1", status: "active" },
    [`chantiers/${B}`]: { code: B, billingPlan: "essentiel", mode: "company", companyId: "co1", createdByUid: "adm1", status: "active" },
    [`chantier_members/adm1_${A}`]: adminMembership(A),
    [`chantier_members/adm1_${B}`]: adminMembership(B),
    "users/w1": account(),
    [`chantier_members/w1_${A}`]: pendingRequest("w1", A),
    ...extra,
  });
}

const member = (db, id) => db.store.get(`chantier_members/${id}`);
const staffOf = db => db.store.get("companies/co1").staff || {};
const rejectsWith = reason => error => error.details?.reason === reason;
const fullChantier = code => Object.fromEntries([1, 2, 3, 4, 5].map(index => [`chantier_members/s${index}_${code}`, seatMember(`s${index}`, code)]));

// ---------- Module pur ----------

test("ancien membre sans type : salarié actif, occupe une place", () => {
  const legacy = seatMember("x", A);
  assert.equal(assignmentType(legacy), "permanent");
  assert.deepEqual(assignmentOf(legacy), { type: "permanent", status: "active", startAt: null, endAt: null });
  assert.equal(countsAsSeat(legacy), true);
  assert.equal(countsAsSeat({ ...legacy, chantierRole: "admin" }), false);
  assert.equal(countsAsSeat({ ...legacy, assignmentType: "interim" }), false);
  assert.equal(countsAsSeat({ ...legacy, status: "pending" }), false);
  assert.equal(assignmentOf({ ...legacy, status: "revoked", assignmentStatus: "ended" }).status, "ended");
  assert.equal(assignmentOf({ ...legacy, status: "rejected" }).status, "refused");
});

test("demande de validation : type, dates bornées, chantiers supplémentaires réservés aux salariés", () => {
  assert.deepEqual(parseAssignmentRequest({}).values, { type: "permanent", startAt: "", endAt: "", extraProjectCodes: [] });
  assert.deepEqual(parseAssignmentRequest({}).errors, []);
  assert.ok(parseAssignmentRequest({ type: "interim" }).errors.includes("endAt:required"));
  assert.ok(parseAssignmentRequest({ type: "interim", startAt: "2026-03-10", endAt: "2026-03-01" }).errors.includes("endAt:beforeStart"));
  assert.ok(parseAssignmentRequest({ type: "interim", endAt: "2026-02-30" }).errors.includes("endAt:invalid"));
  assert.ok(parseAssignmentRequest({ type: "chef" }).errors.includes("type:invalid"));
  assert.ok(parseAssignmentRequest({ type: "interim", endAt: "2026-04-01", extraProjectCodes: [B] }).errors.includes("extraProjectCodes:permanentOnly"));
  assert.deepEqual(parseAssignmentRequest({ extraProjectCodes: [" cht-bbbbbb", B] }).values.extraProjectCodes, [B]);
});

test("vivier : anciennes entreprises sans staff → propriétaire et délégués administrateurs actifs", () => {
  const staff = companyStaff({ ownerUid: "o", adminUids: ["d"], staff: { w: { role: "employee", status: "pending" }, bad: null } });
  assert.deepEqual(staff.map(entry => [entry.uid, entry.role, entry.status]), [["w", "employee", "pending"], ["o", "admin", "active"], ["d", "admin", "active"]]);
});

// ---------- Code → attente ----------

test("code chantier → reste en attente, demande d'accès dans le vivier (intérim d'office désactivé par défaut)", async () => {
  const db = world();
  const result = await syncMembershipRequest(db, `w1_${A}`, { now: NOW });
  assert.equal(result.action, "pool-request");
  assert.equal(member(db, `w1_${A}`).status, "pending");
  assert.equal(member(db, `w1_${A}`).assignmentType, undefined);
  assert.deepEqual(staffOf(db).w1, { role: "employee", status: "pending", name: "Compte w1", requestedAt: NOW().toISOString(), originProjectCode: A });
  // Rejouer le déclencheur ne change rien.
  assert.equal((await syncMembershipRequest(db, `w1_${A}`, { now: NOW })).action, "pending");
});

test("intérim d'office : seulement si le chantier l'active et que la personne est déjà connue de l'entreprise", async () => {
  const db = world({
    "users/n1": account("pending", { projectCode: A }),
    [`chantier_members/n1_${A}`]: pendingRequest("n1", A),
  });
  await assert.rejects(setChantierEntryPolicy(db, { uid: "w1" }, { projectCode: A, autoInterim: true }), rejectsWith("not-project-admin"));
  await assert.rejects(setChantierEntryPolicy(db, ADMIN, { projectCode: A, autoInterim: "oui" }), rejectsWith("invalid-policy"));
  await setChantierEntryPolicy(db, ADMIN, { projectCode: A, autoInterim: true });
  assert.equal(db.store.get(`chantiers/${A}`).autoInterim, true);

  // Compte validé ailleurs, inconnu ici : il attend.
  assert.equal((await syncMembershipRequest(db, `w1_${A}`, { now: NOW })).action, "pool-request");
  db.store.set("companies/co1", { ...db.store.get("companies/co1"), staff: { w1: { role: "employee", status: "active" } } });
  assert.equal((await syncMembershipRequest(db, `w1_${A}`, { now: NOW })).action, "auto-interim");
  const auto = member(db, `w1_${A}`);
  assert.equal(auto.status, "approved");
  assert.equal(auto.assignmentType, "interim");
  assert.equal(auto.approvedBy, "auto-interim");
  assert.equal(auto.endAt, "2026-04-01", "30 jours, jamais sans date de fin");
  assert.equal(countsAsSeat(auto), false);
  // Nouveau compte : jamais d'office, il attend la validation de son profil.
  assert.equal((await syncMembershipRequest(db, `n1_${A}`, { now: NOW })).action, "pool-request");
  assert.equal(member(db, `n1_${A}`).status, "pending");
});

// ---------- Validation comme salarié ----------

test("valider comme salarié : place comptée, vivier actif, autres chantiers affectés", async () => {
  const db = world();
  await syncMembershipRequest(db, `w1_${A}`, { now: NOW });
  const result = await approveMember(db, ADMIN, { membershipId: `w1_${A}`, extraProjectCodes: [B] }, { now: NOW });
  assert.deepEqual(result, { membershipId: `w1_${A}`, projectCode: A, type: "permanent", terrainRole: "compagnon", teamId: null, members: 1, limit: 5, extraProjectCodes: [B], accounts: { limit: 6, used: 2 } });
  for (const code of [A, B]) {
    const assigned = member(db, `w1_${code}`);
    assert.equal(assigned.status, "approved");
    assert.equal(assigned.assignmentType, "permanent");
    assert.equal(assigned.assignmentStatus, "active");
    assert.equal(assigned.terrainRole, "compagnon");
    assert.equal(countsAsSeat(assigned), true);
  }
  assert.equal(staffOf(db).w1.status, "active");
  assert.equal(staffOf(db).w1.role, "employee");
  assert.equal(staffOf(db).w1.originProjectCode, A, "la demande d'origine reste tracée");
  // Le déclencheur suivant (statut approuvé, salarié) ne retire pas l'entrée.
  assert.equal((await syncMembershipRequest(db, `w1_${A}`, { now: NOW })).action, "none");
  assert.equal(staffOf(db).w1.status, "active");
});

test("seul un administrateur du chantier valide ; chaque chantier supplémentaire doit être administré", async () => {
  const db = world({ "users/w2": account(), [`chantier_members/w2_${A}`]: seatMember("w2", A) });
  await assert.rejects(approveMember(db, { uid: "w2" }, { membershipId: `w1_${A}` }), rejectsWith("not-project-admin"));
  db.store.delete(`chantier_members/adm1_${B}`);
  db.store.set("users/adm1", account("approved"));
  await assert.rejects(approveMember(db, ADMIN, { membershipId: `w1_${A}`, extraProjectCodes: [B] }), rejectsWith("not-project-admin"));
  assert.equal(member(db, `w1_${A}`).status, "pending", "rien n'est écrit si un chantier échoue");
});

test("Essentiel plein : salarié refusé, intérimaire accepté sans place", async () => {
  const db = world(fullChantier(A));
  await assert.rejects(approveMember(db, ADMIN, { membershipId: `w1_${A}` }), rejectsWith("limit-members"));
  await assert.rejects(approveMember(db, ADMIN, { membershipId: `w1_${A}`, type: "interim" }), rejectsWith("invalid-assignment"));
  const result = await approveMember(db, ADMIN, { membershipId: `w1_${A}`, type: "interim", endAt: "2026-04-30" }, { now: NOW });
  assert.equal(result.members, 5);
  const interim = member(db, `w1_${A}`);
  assert.deepEqual(assignmentOf(interim), { type: "interim", status: "active", startAt: "2026-03-02", endAt: "2026-04-30" });
  assert.equal(staffOf(db).w1, undefined, "un intérimaire n'entre pas dans le vivier");
  // Passer salarié demande une place.
  await assert.rejects(promoteToEmployee(db, ADMIN, { membershipId: `w1_${A}` }), rejectsWith("limit-members"));
});

test("chantier supplémentaire plein : refus avec le chantier en cause", async () => {
  const db = world(fullChantier(B));
  await assert.rejects(
    approveMember(db, ADMIN, { membershipId: `w1_${A}`, extraProjectCodes: [B] }),
    error => error.details?.reason === "limit-members" && error.details.projectCode === B,
  );
});

// ---------- Intérim : ajout, transfert, clôture ----------

test("intérimaire : transfert vers un autre chantier puis clôture, historique conservé", async () => {
  const db = world({ [`pointages/p1`]: { userUid: "w1", projectCode: A, date: "2026-03-02" } });
  await syncMembershipRequest(db, `w1_${A}`, { now: NOW });
  await approveMember(db, ADMIN, { membershipId: `w1_${A}`, type: "interim", endAt: "2026-04-30" }, { now: NOW });
  // Le déclencheur retire la demande d'accès au vivier (gardé en intérimaire).
  assert.equal((await syncMembershipRequest(db, `w1_${A}`, { now: NOW })).action, "pool-request-cleared");
  assert.equal(staffOf(db).w1, undefined);

  const later = () => new Date("2026-03-16T08:00:00.000Z");
  const moved = await assignInterim(db, ADMIN, { membershipId: `w1_${A}`, targetProjectCode: B, mode: "transfer" }, { now: later });
  assert.equal(moved.targetMembershipId, `w1_${B}`);
  const source = member(db, `w1_${A}`);
  assert.equal(source.status, "revoked");
  assert.equal(source.endReason, "transfer");
  assert.equal(source.transferredTo, B);
  assert.equal(assignmentOf(source).status, "ended");
  const target = member(db, `w1_${B}`);
  assert.deepEqual(assignmentOf(target), { type: "interim", status: "active", startAt: "2026-03-16", endAt: "2026-04-30" });
  assert.equal(target.assignedFrom, A);
  assert.equal(countsAsSeat(target), false);

  await endMission(db, ADMIN, { membershipId: `w1_${B}` }, { now: later });
  assert.equal(member(db, `w1_${B}`).status, "revoked");
  assert.equal(member(db, `w1_${B}`).endReason, "mission-ended");
  assert.equal(assignmentOf(member(db, `w1_${B}`)).status, "ended");
  assert.ok(db.store.has("pointages/p1"), "les pointages restent");
  assert.ok(db.store.has(`chantier_members/w1_${A}`), "l'adhésion d'origine reste");
  await assert.rejects(endMission(db, ADMIN, { membershipId: `w1_${B}` }), rejectsWith("member-not-assignable"));
});

test("intérimaire : ajout sur un second chantier sans clore le premier ; contrôles d'accès", async () => {
  const db = world({ "users/w2": account(), [`chantier_members/w2_${A}`]: seatMember("w2", A) });
  await approveMember(db, ADMIN, { membershipId: `w1_${A}`, type: "external", endAt: "2026-05-31" }, { now: NOW });
  await assignInterim(db, ADMIN, { membershipId: `w1_${A}`, targetProjectCode: B, mode: "add", endAt: "2026-04-15" }, { now: NOW });
  assert.equal(member(db, `w1_${A}`).status, "approved");
  assert.deepEqual(assignmentOf(member(db, `w1_${B}`)), { type: "external", status: "active", startAt: "2026-03-02", endAt: "2026-04-15" });
  await assert.rejects(assignInterim(db, ADMIN, { membershipId: `w1_${A}`, targetProjectCode: B }, { now: NOW }), rejectsWith("already-member"));
  // Un salarié ne passe pas par ces actions ; un non-administrateur non plus.
  await assert.rejects(assignInterim(db, ADMIN, { membershipId: `w2_${A}`, targetProjectCode: B }), rejectsWith("not-a-mission"));
  await assert.rejects(endMission(db, ADMIN, { membershipId: `w2_${A}` }), rejectsWith("not-a-mission"));
  await assert.rejects(endMission(db, { uid: "w2" }, { membershipId: `w1_${A}` }), rejectsWith("not-project-admin"));
  await assert.rejects(assignInterim(db, ADMIN, { membershipId: `w1_${A}`, targetProjectCode: A }), rejectsWith("invalid-assignment"));
});

test("intérimaire validé ensuite comme salarié : place comptée et vivier actif", async () => {
  const db = world();
  await approveMember(db, ADMIN, { membershipId: `w1_${A}`, type: "interim", endAt: "2026-04-30" }, { now: NOW });
  const result = await promoteToEmployee(db, ADMIN, { membershipId: `w1_${A}` }, { now: NOW });
  assert.equal(result.members, 1);
  assert.deepEqual(assignmentOf(member(db, `w1_${A}`)), { type: "permanent", status: "active", startAt: null, endAt: null });
  assert.equal(staffOf(db).w1.status, "active");
});

// ---------- Refus ----------

test("refus : la demande d'accès est retirée, plus aucune action possible sur la demande", async () => {
  const db = world();
  await syncMembershipRequest(db, `w1_${A}`, { now: NOW });
  // Refus côté navigateur (règles : administrateur du chantier seulement), puis déclencheur.
  db.store.set(`chantier_members/w1_${A}`, { ...member(db, `w1_${A}`), status: "rejected", rejectedBy: "adm1" });
  assert.equal((await syncMembershipRequest(db, `w1_${A}`, { now: NOW })).action, "pool-request-cleared");
  assert.equal(staffOf(db).w1, undefined);
  await assert.rejects(approveMember(db, ADMIN, { membershipId: `w1_${A}` }), rejectsWith("request-not-pending"));
  await assert.rejects(endMission(db, ADMIN, { membershipId: `w1_${A}` }), rejectsWith("member-not-assignable"));
});

test("refus d'une demande : un salarié déjà actif dans le vivier n'en est pas retiré", async () => {
  const db = world({ "companies/co1": { scope: "company", ownerUid: "adm1", staff: { w1: { role: "employee", status: "active" } } } });
  db.store.set(`chantier_members/w1_${A}`, { ...member(db, `w1_${A}`), status: "rejected" });
  assert.equal((await syncMembershipRequest(db, `w1_${A}`, { now: NOW })).action, "none");
  assert.equal(staffOf(db).w1.status, "active");
});

// ---------- Compatibilité ----------

test("anciens membres : comptés comme salariés, validation sans type identique à avant", async () => {
  const legacy = Object.fromEntries([1, 2, 3, 4].map(index => [`chantier_members/s${index}_${A}`, seatMember(`s${index}`, A, { terrainRole: "compagnon" })]));
  const db = world({ ...legacy, [`chantier_members/i1_${A}`]: seatMember("i1", A, { assignmentType: "interim", endAt: "2026-04-30" }) });
  const result = await approveMember(db, ADMIN, { membershipId: `w1_${A}` }, { now: NOW });
  assert.equal(result.members, 5, "4 anciens + le nouveau ; l'intérimaire n'est pas compté");
  const approved = member(db, `w1_${A}`);
  for (const [key, value] of Object.entries({
    status: "approved", chantierRole: "member", teamId: null, terrainRole: "compagnon",
    canManageEquipment: false, canManageQuitus: false, canDispatchReclamations: false, approvedBy: "adm1",
  })) assert.deepEqual(approved[key], value, key);
  assert.deepEqual(approved.allowedTeamIds, []);
  // Les anciens membres ne sont pas modifiés.
  assert.equal(member(db, `s1_${A}`).assignmentType, undefined);
  assert.equal(countsAsSeat(member(db, `s1_${A}`)), true);
});

test("chantier sans entreprise (compte individuel historique) : pas de vivier, validation inchangée", async () => {
  const db = world({ [`chantiers/${A}`]: { code: A, ownerId: "adm1", createdByUid: "adm1", status: "active" } });
  assert.equal((await syncMembershipRequest(db, `w1_${A}`, { now: NOW })).action, "pending");
  await approveMember(db, ADMIN, { membershipId: `w1_${A}` }, { now: NOW });
  assert.equal(member(db, `w1_${A}`).status, "approved");
  assert.equal(staffOf(db).w1, undefined);
});

// ---------- Garde-fou Essentiel : missions en cours ----------

const missions = (code, count, extra = {}) => Object.fromEntries(Array.from({ length: count }, (_, index) => [
  `chantier_members/m${index}_${code}`, seatMember(`m${index}`, code, { assignmentType: "interim", assignmentStatus: "active", endAt: "2026-04-30", ...extra }),
]));

test("Essentiel : 3 missions en cours au plus par chantier ; une mission close libère la place ; Pro sans plafond", async () => {
  const db = world(missions(A, 3));
  await assert.rejects(
    approveMember(db, ADMIN, { membershipId: `w1_${A}`, type: "external", endAt: "2026-04-30" }),
    error => error.details?.reason === "limit-missions" && error.details.limit === 3,
  );
  assert.equal(member(db, `w1_${A}`).status, "pending");
  // Salarié : non concerné par le plafond de missions.
  await approveMember(db, ADMIN, { membershipId: `w1_${A}` }, { now: NOW });
  assert.equal(member(db, `w1_${A}`).assignmentType, "permanent");

  const closed = world({ ...missions(A, 2), ...missions(A, 1, { status: "revoked", assignmentStatus: "ended" }) });
  await approveMember(closed, ADMIN, { membershipId: `w1_${A}`, type: "interim", endAt: "2026-04-30" }, { now: NOW });
  assert.equal(member(closed, `w1_${A}`).status, "approved");

  const pro = world({ ...missions(A, 3), [`chantiers/${A}`]: { code: A, billingPlan: "pro", mode: "company", companyId: "co1", status: "active" } });
  await approveMember(pro, ADMIN, { membershipId: `w1_${A}`, type: "interim", endAt: "2026-04-30" }, { now: NOW });
  assert.equal(member(pro, `w1_${A}`).status, "approved");
});

test("Essentiel : ajout / transfert refusé vers un chantier au plafond de missions", async () => {
  const db = world({ ...missions(B, 3), [`chantier_members/w1_${A}`]: seatMember("w1", A, { assignmentType: "interim", endAt: "2026-04-30" }) });
  await assert.rejects(
    assignInterim(db, ADMIN, { membershipId: `w1_${A}`, targetProjectCode: B, mode: "transfer" }, { now: NOW }),
    error => error.details?.reason === "limit-missions" && error.details.projectCode === B,
  );
  assert.equal(member(db, `w1_${A}`).status, "approved", "rien n'est clos si le transfert échoue");
  assert.equal(member(db, `w1_${B}`), undefined);
});

test("intérim d'office : plafond atteint → la demande reste en attente de l'administrateur", async () => {
  const db = world({ ...missions(A, 3), "companies/co1": { scope: "company", ownerUid: "adm1", staff: { w1: { role: "employee", status: "active" } } } });
  db.store.set(`chantiers/${A}`, { ...db.store.get(`chantiers/${A}`), autoInterim: true });
  assert.equal((await syncMembershipRequest(db, `w1_${A}`, { now: NOW })).action, "pending");
  assert.equal(member(db, `w1_${A}`).status, "pending");
});
