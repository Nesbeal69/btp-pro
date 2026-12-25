// Lot 2 (points 3, 14, 15, 16, 17, 18) contre l'émulateur Firestore ; Stripe et le bucket sont simulés.
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { createCheckoutSession, expirePaymentGrace, processStripeEvent } = require("./stripeBilling");
const { createChantier, revokeMember, setChantierArchived, updateMemberAssignment } = require("./projectAdmin");
const { chooseActiveChantiers, listCompanyChantiers } = require("./companyAdmin");
const { lockExcessProjects } = require("./projectLock");
const { recountStorage, releaseStorage, reserveDocumentUpload } = require("./storageQuota");
const { auditBillingPlans, readAuditData } = require("./auditBillingPlans");
const { migrateBillingPlans } = require("./migrateBillingPlans");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = `L${Date.now().toString(36).toUpperCase()}`;
const DAY = 24 * 60 * 60 * 1000;
const GB = 1024 ** 3;
const prices = { equipe: { month: "eq_m", year: "eq_y" }, pro: { month: "pro_m", year: "pro_y" } };
let app;
let db;
let counter = 0;
const next = tag => `${tag}-${run}-${(counter += 1)}`;
const nextCode = () => next("CHT");
const read = async path => (await db.doc(path).get()).data();

// Stripe simulé : abonnements et pages de paiement modifiables pendant le test. onCall permet de changer l'état.
function fakeStripe({ subscriptions = [], sessions = [], onCall = null } = {}) {
  const state = { subscriptions, sessions, calls: [] };
  const fetch = async (url, { method, body } = {}) => {
    const target = new URL(url);
    const path = target.pathname.replace("/v1/", "");
    const params = new URLSearchParams(body || "");
    state.calls.push({ method, path, params });
    const [root, id, action] = path.startsWith("checkout/") ? ["sessions", ...path.split("/").slice(2)] : path.split("/");
    let json;
    if (root === "customers") json = { id: next("cus") };
    else if (root === "sessions" && action === "expire") {
      state.sessions = state.sessions.filter(session => session.id !== id);
      json = { id, status: "expired" };
    } else if (root === "sessions" && method === "GET") json = { data: state.sessions };
    else if (root === "sessions") {
      json = {
        id: next("cs"), mode: "subscription", customer: params.get("customer"), success_url: params.get("success_url"),
        metadata: { plan: params.get("metadata[plan]"), interval: params.get("metadata[interval]") },
        expires_at: Math.floor(Date.now() / 1000) + 86400,
      };
      json.url = `https://checkout.stripe.test/${json.id}`;
      state.sessions = [...state.sessions, json];
    } else if (root === "subscriptions" && !id) {
      json = { data: state.subscriptions.filter(item => item.customer === target.searchParams.get("customer")) };
    } else if (root === "subscriptions") json = state.subscriptions.find(item => item.id === id);
    // Réponse figée avant onCall : un changement arrive après la lecture chez Stripe.
    const answer = json && structuredClone(json);
    await onCall?.({ method, path, state });
    return answer ? { ok: true, status: 200, json: async () => answer }
      : { ok: false, status: 404, json: async () => ({ error: { message: "not found" } }) };
  };
  return Object.assign(state, { config: { secretKey: "sk_test_fake", prices, allowedOrigins: ["https://app.example.test"], fetch } });
}

const subscription = (id, customer, companyId, status, price, created = 1) => ({
  id, customer, status, created, metadata: companyId ? { companyId } : {}, cancel_at_period_end: false,
  items: { data: [{ current_period_end: 1_900_000_000, price: { id: price, recurring: { interval: "month" } } }] },
});
const event = (type, subscriptionId) => ({ id: next("evt"), type, created: 1, livemode: false, data: { object: { id: subscriptionId } } });

async function rejectsWith(promise, reason) {
  await assert.rejects(promise, error => {
    assert.equal(error.details?.reason, reason, `${error.details?.reason} (${error.message})`);
    return true;
  });
}

// Entreprise abonnée avec ses chantiers, du plus ancien au plus récent.
async function seedCompany({ projects = 0, plan = "pro", company = {} } = {}) {
  const companyId = next("co");
  const uid = next("own");
  const customer = next("cus");
  await db.doc(`users/${uid}`).set({ status: "approved", accountTier: "creator", firstName: "Test", name: uid, companyId, companyRole: "company_admin" });
  await db.doc(`companies/${companyId}`).set({
    name: companyId, scope: "account", ownerUid: uid, adminUids: [], stripeCustomerId: customer,
    ...(plan ? { plan, effectivePlan: plan, subscriptionStatus: "active", stripeSubscriptionId: `sub-${companyId}` } : {}), ...company,
  });
  const codes = [];
  for (let index = 0; index < projects; index += 1) codes.push(await seedProject(uid, { billingCompanyId: companyId, billingPlan: plan || "essentiel", createdAt: `2026-0${index + 1}-01T00:00:00.000Z` }));
  return { companyId, uid, customer, codes, auth: { uid, token: {} }, sub: `sub-${companyId}` };
}
async function seedProject(uid, project = {}) {
  const code = nextCode();
  await db.doc(`chantiers/${code}`).set({ code, name: code, createdByUid: uid, status: "active", ...project });
  await db.doc(`chantier_members/${uid}_${code}`).set({ userUid: uid, projectCode: code, chantierRole: "admin", terrainRole: "chef_equipe", status: "approved" });
  return code;
}
const statuses = codes => Promise.all(codes.map(async code => (await read(`chantiers/${code}`)).status));
const cancel = (w, now) => processStripeEvent(db, event("customer.subscription.deleted", w.sub),
  fakeStripe({ subscriptions: [subscription(w.sub, w.customer, w.companyId, "canceled", "pro_m")] }).config, { now });

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `billing-lot2-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("point 3 : page de paiement réutilisée ou fermée, abonnement Stripe existant refusé même si le webhook n'est pas arrivé", { skip }, async () => {
  const w = await seedCompany({ plan: null });
  const stripe = fakeStripe();
  const checkout = (plan, interval = "month") => createCheckoutSession(db, w.auth, { plan, interval }, stripe.config);
  const first = await checkout("pro");
  assert.equal((await checkout("pro")).url, first.url, "même offre : même page");
  const other = await checkout("equipe");
  assert.notEqual(other.url, first.url);
  assert.deepEqual(stripe.sessions.map(session => session.url), [other.url], "l'ancienne page ne peut plus être payée");
  assert.equal(stripe.calls.filter(call => call.method === "POST" && call.path === "checkout/sessions").length, 2);

  // Payé chez Stripe, webhook pas encore reçu : l'entreprise n'a pas d'abonnement connu ici.
  stripe.subscriptions = [subscription("sub_early", w.customer, w.companyId, "active", "pro_m")];
  await rejectsWith(checkout("pro"), "subscription-exists");
  assert.equal((await read(`companies/${w.companyId}`)).checkoutLockUntil, null, "verrou retiré après un refus");
});

test("point 3 : deux demandes simultanées n'ouvrent qu'une page de paiement", { skip }, async () => {
  const w = await seedCompany({ plan: null });
  const stripe = fakeStripe({ onCall: () => new Promise(resolve => { setTimeout(resolve, 50); }) });
  const results = await Promise.allSettled([1, 2, 3].map(() => createCheckoutSession(db, w.auth, { plan: "pro", interval: "month" }, stripe.config)));
  assert.ok(results.some(result => result.status === "fulfilled"));
  for (const result of results.filter(item => item.status === "rejected")) assert.equal(result.reason.details?.reason, "checkout-in-progress");
  assert.equal(stripe.sessions.length, 1);
});

test("point 3 : deux abonnements payés lèvent une alerte et la plus grande formule est gardée", { skip }, async () => {
  const w = await seedCompany({ plan: null, projects: 1 });
  const stripe = fakeStripe({ subscriptions: [
    subscription("sub_a", w.customer, w.companyId, "active", "pro_m", 1), subscription("sub_b", w.customer, w.companyId, "active", "eq_m", 2),
  ] });
  assert.equal(await processStripeEvent(db, event("customer.subscription.created", "sub_b"), stripe.config), "ignored");
  const company = await read(`companies/${w.companyId}`);
  assert.equal(company.effectivePlan, "pro");
  assert.equal(company.stripeSubscriptionId, "sub_a");
  const alerts = await db.collection("billingAlerts").where("companyId", "==", w.companyId).get();
  assert.equal(alerts.size, 1);
  assert.equal(alerts.docs[0].data().type, "duplicate-subscription");
  assert.deepEqual(alerts.docs[0].data().subscriptionIds.sort(), ["sub_a", "sub_b"]);
});

test("point 14 : paiement sans entreprise : alerte, puis même événement rejoué une fois l'entreprise corrigée", { skip }, async () => {
  const w = await seedCompany({ plan: null, projects: 1, company: { stripeCustomerId: "" } });
  const customer = next("cus");
  const id = next("sub");
  const stripe = fakeStripe({ subscriptions: [subscription(id, customer, "", "active", "pro_m")] });
  const paid = event("customer.subscription.created", id);
  assert.equal(await processStripeEvent(db, paid, stripe.config), "unmatched");
  const alert = await read(`billingAlerts/unmatched_${id}`);
  assert.equal(alert.status, "open");
  assert.equal(alert.customerId, customer);
  assert.equal(alert.reason, "company-not-found");

  await db.doc(`companies/${w.companyId}`).update({ stripeCustomerId: customer });
  assert.equal(await processStripeEvent(db, paid, stripe.config), "processed", "« Renvoyer » dans Stripe suffit");
  assert.equal((await read(`billingAlerts/unmatched_${id}`)).status, "resolved");
  assert.equal((await read(`chantiers/${w.codes[0]}`)).billingPlan, "pro");
  assert.equal(await processStripeEvent(db, paid, stripe.config), "duplicate");

  // Abonnement déjà terminé : rien à traiter, pas d'alerte.
  const ended = next("sub");
  await processStripeEvent(db, event("customer.subscription.deleted", ended), fakeStripe({ subscriptions: [subscription(ended, next("cus"), "", "canceled", "pro_m")] }).config);
  assert.equal(await read(`billingAlerts/unmatched_${ended}`), undefined);
});

test("point 15 : un webhook lent ne remet pas un état périmé ; la résiliation reçue entre-temps l'emporte", { skip }, async () => {
  const w = await seedCompany({ plan: null, projects: 1 });
  let raced = false;
  const stripe = fakeStripe({
    subscriptions: [subscription(w.sub, w.customer, w.companyId, "active", "pro_m")],
    onCall: async ({ method, path, state }) => {
      if (raced || method !== "GET" || path !== "subscriptions") return;
      raced = true;
      // Résiliation traitée entièrement pendant que le premier webhook tient encore l'ancien état.
      state.subscriptions = [subscription(w.sub, w.customer, w.companyId, "canceled", "pro_m")];
      assert.equal(await processStripeEvent(db, event("customer.subscription.deleted", w.sub), stripe.config), "processed");
    },
  });
  assert.equal(await processStripeEvent(db, event("customer.subscription.updated", w.sub), stripe.config), "processed");
  const company = await read(`companies/${w.companyId}`);
  assert.equal(company.subscriptionStatus, "canceled");
  assert.equal(company.effectivePlan, "essentiel");
  assert.equal(company.stripeSyncVersion, 2);
});

test("point 16 : résiliation, 15 jours pour choisir, puis lecture seule ; rien n'est supprimé, le réabonnement rouvre tout", { skip }, async () => {
  const w = await seedCompany({ projects: 3 });
  const now = Date.now();
  assert.equal(await cancel(w, now), "processed");
  let company = await read(`companies/${w.companyId}`);
  assert.equal(company.projectsLockAt.toMillis(), now + 15 * DAY);
  assert.deepEqual(await statuses(w.codes), ["active", "active", "active"], "délai en cours");

  const listed = await listCompanyChantiers(db, w.auth);
  assert.equal(listed.projectChoice.limit, 1);
  assert.equal(listed.projectChoice.lockAt, now + 15 * DAY);

  await rejectsWith(chooseActiveChantiers(db, w.auth, { codes: w.codes.slice(0, 2) }), "invalid-choice");
  const other = await seedCompany({ projects: 1 });
  await rejectsWith(chooseActiveChantiers(db, w.auth, { codes: other.codes }), "not-company-project");
  assert.deepEqual(await chooseActiveChantiers(db, w.auth, { codes: [w.codes[0]] }), { codes: [w.codes[0]], applied: false });

  await lockExcessProjects(db, { now: now + 14 * DAY });
  assert.deepEqual(await statuses(w.codes), ["active", "active", "active"]);
  await lockExcessProjects(db, { now: now + 15 * DAY });
  assert.deepEqual(await statuses(w.codes), ["active", "readonly", "readonly"], "le chantier choisi reste actif");
  assert.equal((await listCompanyChantiers(db, w.auth)).projectChoice.readOnly, 2);

  // Écritures serveur refusées, retrait d'un accès permis, pas de réouverture détournée.
  const locked = w.codes[1];
  const member = `${next("m")}_${locked}`;
  await db.doc(`chantier_members/${member}`).set({ userUid: member.split("_")[0], projectCode: locked, chantierRole: "member", terrainRole: "compagnon", status: "approved" });
  await rejectsWith(updateMemberAssignment(db, w.auth, { membershipId: member, terrainRole: "chef_equipe" }), "project-read-only");
  await revokeMember(db, w.auth, { projectCode: locked, memberUid: member.split("_")[0], userUid: member.split("_")[0] });
  await rejectsWith(createChantier(db, w.auth, { name: "Encore" }, { generateCode: nextCode }), "limit-projects");
  await setChantierArchived(db, w.auth, { projectCode: locked, archived: true });
  await rejectsWith(setChantierArchived(db, w.auth, { projectCode: locked, archived: false }), "limit-projects");

  // Changement de choix après l'échéance : appliqué tout de suite.
  assert.equal((await chooseActiveChantiers(db, w.auth, { codes: [w.codes[2]] })).applied, true);
  assert.deepEqual(await statuses(w.codes), ["readonly", "archived", "active"]);

  await processStripeEvent(db, event("customer.subscription.created", "sub_new"),
    fakeStripe({ subscriptions: [subscription("sub_new", w.customer, w.companyId, "active", "pro_m")] }).config);
  assert.deepEqual(await statuses(w.codes), ["active", "archived", "active"], "archivé par l'utilisateur : reste archivé");
  company = await read(`companies/${w.companyId}`);
  assert.equal(company.projectsLockAt, null);
});

test("point 16 : une place libérée permet de rouvrir un chantier en lecture seule", { skip }, async () => {
  const w = await seedCompany({ projects: 2 });
  await cancel(w, Date.now() - 16 * DAY);
  await lockExcessProjects(db);
  assert.deepEqual(await statuses(w.codes), ["readonly", "active"], "sans choix : le plus récent reste actif");
  await setChantierArchived(db, w.auth, { projectCode: w.codes[1], archived: true });
  assert.ok((await listCompanyChantiers(db, w.auth)).projectChoice, "le choix reste proposé");
  await chooseActiveChantiers(db, w.auth, { codes: [w.codes[0]] });
  assert.deepEqual(await statuses(w.codes), ["active", "archived"]);
});

test("point 16 : Pro vers Équipe (3 chantiers), et impayé verrouillé à la fin du délai de grâce", { skip }, async () => {
  const w = await seedCompany({ projects: 5 });
  const now = Date.now();
  await processStripeEvent(db, event("customer.subscription.updated", w.sub),
    fakeStripe({ subscriptions: [subscription(w.sub, w.customer, w.companyId, "active", "eq_m")] }).config, { now });
  await lockExcessProjects(db, { now: now + 15 * DAY });
  assert.deepEqual(await statuses(w.codes), ["readonly", "readonly", "active", "active", "active"]);

  const late = await seedCompany({ projects: 2 });
  await processStripeEvent(db, event("invoice.payment_failed", late.sub), fakeStripe().config).catch(() => {});
  await processStripeEvent(db, event("customer.subscription.updated", late.sub),
    fakeStripe({ subscriptions: [subscription(late.sub, late.customer, late.companyId, "past_due", "pro_m")] }).config, { now });
  assert.equal((await read(`companies/${late.companyId}`)).projectsLockAt, null, "délai de grâce : rien à choisir");
  await expirePaymentGrace(db, { now: now + 15 * DAY });
  assert.deepEqual(await statuses(late.codes), ["readonly", "active"], "pas de second délai");
});

test("point 17 : place réservée avant l'envoi, refus au-delà de la formule, libérée à la suppression, recomptée la nuit", { skip }, async () => {
  const w = await seedCompany({ projects: 1, plan: null });
  const [code] = w.codes;
  const add = async (id, size, extra = {}) => {
    await db.doc(`chantiers/${code}/documents/${id}`).set({ kind: "file", ownerId: w.uid, uploadState: "pending", size, ...extra });
    return { projectCode: code, itemId: id };
  };
  const usage = async () => (await read(`storageUsage/${w.companyId}`))?.bytes;
  await db.doc(`storageUsage/${w.companyId}`).set({ bytes: GB - 100 });
  const ok = await add("ok", 60);
  assert.deepEqual(await reserveDocumentUpload(db, w.auth, ok), { used: GB - 40, limit: GB });
  await reserveDocumentUpload(db, w.auth, ok);
  assert.equal(await usage(), GB - 40, "un second appel ne compte pas deux fois");
  assert.equal((await read(`chantiers/${code}/documents/ok`)).quotaReserved, true);

  await rejectsWith(reserveDocumentUpload(db, w.auth, await add("big", 41)), "limit-storage");
  assert.equal(await read(`chantiers/${code}/documents/big`), undefined, "fiche refusée retirée");
  // Deux envois simultanés pour une seule place restante.
  const pair = [await add("p1", 30), await add("p2", 30)];
  const results = await Promise.allSettled(pair.map(item => reserveDocumentUpload(db, w.auth, item)));
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);

  await rejectsWith(reserveDocumentUpload(db, w.auth, await add("foreign", 1, { ownerId: "someone" })), "invalid-item");
  await rejectsWith(reserveDocumentUpload(db, { uid: next("out") }, ok), "not-a-member");
  await releaseStorage(db, code, [{ size: 60 }]);
  assert.equal(await usage(), GB - 70);

  // Total réel du bucket, sur deux pages ; le dossier « rehab/ » n'est jamais lu.
  const prefixes = [];
  const bucket = { getFiles: async query => {
    prefixes.push(query.prefix);
    if (query.prefix === "chantierDocs/" && !query.pageToken) return [[{ name: `chantierDocs/${code}/a/x.pdf`, metadata: { size: "10" } }], { ...query, pageToken: "2" }];
    if (query.prefix === "rehab/") throw new Error("lecture interdite");
    return [[{ name: `${query.prefix}${code}/b/y.jpg`, metadata: { size: 5 } }], null];
  } };
  await recountStorage(db, { bucket, now: Date.now() + 1000 });
  assert.equal(await usage(), 10 + 5 * new Set(prefixes).size);
  assert.deepEqual((await listCompanyChantiers(db, w.auth)).storage, { used: await usage(), limit: GB });

  await db.doc(`chantiers/${code}`).update({ status: "readonly" });
  await rejectsWith(reserveDocumentUpload(db, w.auth, await add("late", 1)), "project-read-only");
});

test("point 18 : quota par entreprise, quel que soit le créateur, sans compter ceux d'une autre entreprise", { skip }, async () => {
  const w = await seedCompany({ plan: "equipe", projects: 1 });
  const colleague = next("adm");
  await db.doc(`users/${colleague}`).set({ status: "approved", accountTier: "creator", firstName: "Test", name: colleague, companyId: w.companyId, companyRole: "company_admin" });
  await db.doc(`companies/${w.companyId}`).update({ adminUids: [colleague] });
  await seedProject(colleague, { companyId: w.companyId, billingPlan: "equipe" });
  await seedProject(w.uid, { companyId: next("autre"), billingPlan: "pro" });
  await createChantier(db, { uid: colleague, token: {} }, { name: "Troisième" }, { generateCode: nextCode });
  await rejectsWith(createChantier(db, { uid: colleague, token: {} }, { name: "Quatrième" }, { generateCode: nextCode }), "limit-projects");
  await rejectsWith(createChantier(db, w.auth, { name: "Quatrième" }, { generateCode: nextCode }), "limit-projects");
});

test("point 18 : audit sans écriture, puis migration des chantiers sans formule (simulation par défaut)", { skip }, async () => {
  const w = await seedCompany({ projects: 1 });
  const covered = await seedProject(w.uid, { billingCompanyId: w.companyId });
  const alone = await seedProject(next("solo"));
  await db.doc(`equipment/${next("eq")}`).set({ projectCode: alone });
  const before = (await db.doc(`chantiers/${alone}`).get()).updateTime;
  const report = auditBillingPlans(await readAuditData(db));
  const found = code => report.details.find(item => item.code === code);
  assert.equal(found(covered).subscribedPlan, "pro");
  assert.deepEqual(found(covered).effects, []);
  assert.equal(found(alone).subscribedPlan, null);
  assert.deepEqual(found(alone).effects, ["tools-closed"]);

  await assert.rejects(migrateBillingPlans(db, {}), /--default/);
  assert.equal((await migrateBillingPlans(db, { defaultPlan: "equipe" })).updated, 0);
  assert.ok((await db.doc(`chantiers/${alone}`).get()).updateTime.isEqual(before), "simulation : aucune écriture");
  await migrateBillingPlans(db, { defaultPlan: "equipe", apply: true });
  assert.equal((await read(`chantiers/${covered}`)).billingPlan, "pro");
  assert.equal((await read(`chantiers/${alone}`)).billingPlan, "equipe");
});
