// Accueil (/onboarding) et vue Entreprise contre l'émulateur Firestore.
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { startOnboarding } = require("./onboarding");
const { listCompanyChantiers, ensureCompanyAccess, setChantierAdmins } = require("./companyAdmin");
const { createChantier } = require("./projectAdmin");
const { createCheckoutSession, createPortalSession, getBillingOffers } = require("./stripeBilling");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = `O${Date.now().toString(36).toUpperCase()}`;
let app;
let db;
let counter = 0;
const nextCode = () => `CHT-${run}${(counter += 1)}`;
const reason = expected => error => error?.details?.reason === expected;

// Compte créateur tel que l'inscription le crée : profil, 1er chantier Essentiel, adhésion admin.
async function seedSignup(uid, { onboarding = { status: "pending" }, ...extra } = {}) {
  const code = nextCode();
  await db.doc(`users/${uid}`).set({
    status: "approved", accountTier: "creator", canCreateChantiers: true, firstName: "Alex", name: uid,
    projectCode: code, activeChantierCode: code, createdProjectCode: code,
    ...(onboarding ? { onboarding } : {}), ...extra,
  });
  await db.doc(`chantiers/${code}`).set({ code, name: "Chantier de test", createdByUid: uid, status: "active", billingPlan: "essentiel" });
  await db.doc(`chantier_members/${uid}_${code}`).set({ userUid: uid, projectCode: code, chantierRole: "admin", status: "approved" });
  return code;
}

async function seedMember(uid, code, extra = {}) {
  await db.doc(`users/${uid}`).set({ status: "approved", accountTier: "member", firstName: "Sam", name: uid, ...extra });
  await db.doc(`chantier_members/${uid}_${code}`).set({
    userUid: uid, projectCode: code, chantierRole: "member", terrainRole: "compagnon", status: "approved", firstName: "Sam", name: uid,
  });
}

const user = async uid => (await db.doc(`users/${uid}`).get()).data();
const member = async (uid, code) => (await db.doc(`chantier_members/${uid}_${code}`).get()).data();

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `onboarding-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("solo onboarding: billing company with scope account, chantier stays individual, idempotent", { skip }, async () => {
  const uid = `solo-${run}`;
  const code = await seedSignup(uid);
  const payload = { path: "solo", chantier: { name: "Maison Exemple", city: "Lyon", clientName: "Client Démo" } };

  const first = await startOnboarding(db, { uid }, payload);
  assert.equal(first.projectCode, code);
  assert.equal(first.scope, "account");
  assert.equal(first.status, "completed");
  // Ancien parcours avec paiement (awaiting_payment) : refaire l'accueil réutilise l'entreprise et le termine.
  await db.doc(`users/${uid}`).set({ onboarding: { status: "awaiting_payment", path: "solo" } }, { merge: true });
  const second = await startOnboarding(db, { uid }, payload);
  assert.equal(second.status, "completed");
  assert.equal(second.companyId, first.companyId, "same company on retry");
  assert.equal((await db.collection("companies").where("ownerUid", "==", uid).get()).size, 1);

  const profile = await user(uid);
  assert.equal(profile.companyRole, "company_admin");
  assert.equal(profile.onboarding.path, "solo");
  const chantier = (await db.doc(`chantiers/${code}`).get()).data();
  assert.equal(chantier.name, "Maison Exemple");
  assert.equal(chantier.city, "Lyon");
  assert.equal(chantier.billingCompanyId, first.companyId);
  assert.equal(chantier.companyId, undefined);
  assert.equal(chantier.mode, undefined);
  assert.equal(chantier.billingPlan, "essentiel");
  assert.equal((await db.doc(`chantier_private/${code}`).get()).data().clientName, "Client Démo");

  assert.equal((await user(uid)).onboarding.status, "completed");
  await assert.rejects(startOnboarding(db, { uid }, payload), reason("onboarding-closed"));
});

test("company onboarding attaches the chantier; switching back to solo detaches it; onboarding completes without payment", { skip }, async () => {
  const uid = `company-${run}`;
  const code = await seedSignup(uid);
  const company = { legalName: "Bâtiments Démo SAS", siret: "12345678900012" };
  const started = await startOnboarding(db, { uid }, { path: "company", company, chantier: { name: "Résidence Test" } });
  assert.equal(started.scope, "company");
  let chantier = (await db.doc(`chantiers/${code}`).get()).data();
  assert.equal(chantier.mode, "company");
  assert.equal(chantier.companyId, started.companyId);
  const companyDoc = (await db.doc(`companies/${started.companyId}`).get()).data();
  assert.equal(companyDoc.name, "Bâtiments Démo SAS");
  assert.equal(companyDoc.siret, "12345678900012");
  assert.deepEqual(companyDoc.adminUids, []);

  // Changement de parcours (ancien état ouvert) : même entreprise, chantier détaché.
  await db.doc(`users/${uid}`).set({ onboarding: { status: "awaiting_payment", path: "company" } }, { merge: true });
  const solo = await startOnboarding(db, { uid }, { path: "solo", chantier: { name: "Résidence Test" } });
  assert.equal(solo.companyId, started.companyId);
  assert.equal(solo.status, "completed");
  chantier = (await db.doc(`chantiers/${code}`).get()).data();
  assert.equal(chantier.mode, undefined);
  assert.equal(chantier.companyId, undefined);
  const after = (await db.doc(`companies/${started.companyId}`).get()).data();
  assert.equal(after.scope, "account");
  assert.equal(after.legalName, undefined);
});

test("onboarding is refused to invited members, accounts without onboarding and foreign companies", { skip }, async () => {
  const member = `invited-${run}`;
  const code = await seedSignup(`host-${run}`, { onboarding: null });
  await seedMember(member, code);
  await assert.rejects(startOnboarding(db, { uid: member }, { path: "solo", chantier: { name: "X" } }), reason("creator-required"));
  await assert.rejects(startOnboarding(db, { uid: `host-${run}` }, { path: "solo", chantier: { name: "X" } }), reason("onboarding-closed"));
});

test("company workspace: lists, opens and delegates chantiers; counter covers billing-only chantiers", { skip }, async () => {
  const owner = `owner-${run}`;
  const first = await seedSignup(owner);
  const { companyId } = await startOnboarding(db, { uid: owner }, {
    path: "company", company: { legalName: "Entreprise Démo" }, chantier: { name: "Chantier A" },
  });
  // Formule Pro (abonnement et report du webhook simulés) : quota illimité, délégation permise.
  await db.doc(`companies/${companyId}`).set({ subscriptionStatus: "active", plan: "pro" }, { merge: true });
  await db.doc(`chantiers/${first}`).set({ billingPlan: "pro" }, { merge: true });
  const second = (await createChantier(db, { uid: owner }, { name: "Chantier B" }, { generateCode: nextCode })).code;
  const createdB = (await db.doc(`chantiers/${second}`).get()).data();
  assert.equal(createdB.mode, "company", "new company chantiers are attached");
  assert.equal(createdB.companyId, companyId);
  // Ancien chantier payé seulement (créé avant la vue Entreprise) par un autre compte.
  const legacy = nextCode();
  await db.doc(`chantiers/${legacy}`).set({ code: legacy, name: "Chantier C", createdByUid: `other-${run}`, billingCompanyId: companyId, status: "archived", billingPlan: "pro" });

  const worker = `worker-${run}`;
  await seedMember(worker, first);
  const listed = await listCompanyChantiers(db, { uid: owner });
  assert.deepEqual(listed.chantiers.map(item => item.code).sort(), [first, second, legacy].sort());
  assert.equal(listed.chantiers.at(-1).status, "archived", "archived last");
  assert.equal(listed.chantiers.find(item => item.code === legacy).hasAccess, false);
  assert.equal(listed.chantiers.find(item => item.code === first).memberCount, 2);
  assert.ok(listed.people.some(person => person.uid === worker && !person.companyAdmin));
  assert.equal(listed.me.isOwner, true);
  assert.equal(listed.chantiers.find(item => item.code === first).plannedStartDate, "");
  // Comptes de la formule : propriétaire et membre salarié ; le chantier archivé n'ajoute personne.
  // Pro souscrit avant les plafonds : sans limite ; plafond posé côté serveur : repris tel quel.
  assert.deepEqual(listed.accounts, { used: 2, limit: null });
  await db.doc(`companies/${companyId}`).set({ accountLimit: 20 }, { merge: true });
  assert.deepEqual((await listCompanyChantiers(db, { uid: owner })).accounts, { used: 2, limit: 20 });
  await db.doc(`companies/${companyId}`).set({ accountLimit: null }, { merge: true });

  // Accès au tableau de bord d'un chantier sans adhésion.
  assert.equal((await ensureCompanyAccess(db, { uid: owner }, { projectCode: legacy })).created, true);
  assert.equal((await member(owner, legacy)).chantierRole, "admin");
  assert.equal((await ensureCompanyAccess(db, { uid: owner }, { projectCode: legacy })).created, false);
  await assert.rejects(ensureCompanyAccess(db, { uid: owner }, { projectCode: nextCode() }), reason("not-company-project"));
  await assert.rejects(listCompanyChantiers(db, { uid: worker }), reason("not-company-admin"));

  // Délégation sur un chantier, puis retrait ; le créateur et le dernier admin sont protégés.
  assert.deepEqual(await setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: { projectCodes: [first] }, action: "grant" }),
    { action: "grant", all: false, changed: 1, companyAdmins: 0 });
  assert.deepEqual(await setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: { projectCodes: [first] }, action: "grant" }),
    { action: "grant", all: false, changed: 0, companyAdmins: 0 }, "already admin: nothing changes");
  assert.equal((await member(worker, first)).chantierRole, "admin");
  assert.equal((await member(worker, first)).grantedVia, "delegation");
  await setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: { projectCodes: [first] }, action: "revoke" });
  assert.equal((await member(worker, first)).chantierRole, "member");
  assert.equal((await member(worker, first)).status, "approved", "stays on the chantier");
  await assert.rejects(setChantierAdmins(db, { uid: owner }, { userUids: [owner], target: { projectCodes: [first] }, action: "revoke" }), reason("cannot-revoke-owner"));
  await assert.rejects(setChantierAdmins(db, { uid: owner }, { userUids: [`stranger-${run}`], target: "all", action: "grant" }), reason("not-company-member"));

  // « Tous les chantiers » : rôle company_admin, accès créé partout, y compris aux chantiers suivants.
  await setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: { projectCodes: [second] }, action: "grant" });
  const grantedAll = await setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: "all", action: "grant" });
  assert.equal(grantedAll.all, true);
  assert.equal(grantedAll.companyAdmins, 1, "promotion counted even where already chantier admin");
  assert.equal((await setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: "all", action: "grant" })).companyAdmins, 0,
    "already company admin");
  let profile = await user(worker);
  assert.equal(profile.companyId, companyId);
  assert.equal(profile.companyRole, "company_admin");
  assert.equal((await member(worker, legacy)).grantedVia, "company");
  assert.deepEqual((await db.doc(`companies/${companyId}`).get()).data().adminUids, [worker]);
  const third = (await createChantier(db, { uid: owner }, { name: "Chantier D" }, { generateCode: nextCode })).code;
  assert.equal((await member(worker, third)).chantierRole, "admin", "future chantiers included");

  // Le délégué « tous chantiers » sans chantier créé n'a pas la vue Entreprise (créateurs seulement).
  await assert.rejects(listCompanyChantiers(db, { uid: worker }), reason("creator-required"));
  await assert.rejects(setChantierAdmins(db, { uid: worker }, { userUids: [worker], target: "all", action: "revoke" }), reason("creator-required"));
  const stripe = { secretKey: "sk_test_fake", allowedOrigins: ["https://app.example.test"],
    prices: { essentiel: { month: "p1", year: "p2" }, pro: { month: "p3", year: "p4" } } };
  await assert.rejects(createCheckoutSession(db, { uid: worker }, { plan: "pro", interval: "month" }, stripe), reason("not-company-owner"));

  // Retrait global : accès « company » retirés, nomination explicite conservée.
  const revokedAll = await setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: "all", action: "revoke" });
  assert.equal(revokedAll.companyAdmins, 1);
  profile = await user(worker);
  assert.equal(profile.companyId, undefined);
  assert.equal(profile.companyRole, undefined);
  assert.equal((await member(worker, legacy)).status, "revoked");
  assert.equal((await member(worker, third)).status, "revoked");
  assert.equal((await member(worker, second)).chantierRole, "admin", "explicit delegation kept");
  assert.deepEqual((await db.doc(`companies/${companyId}`).get()).data().adminUids, []);
});

test("new account: subscription chosen in the app after onboarding, for the onboarding company, without stripeCustomerId", { skip }, async () => {
  const uid = `newacct-${run}`;
  await seedSignup(uid);
  const started = await startOnboarding(db, { uid }, { path: "company", company: { legalName: "Entreprise Nouvelle" }, chantier: { name: "Chantier N" } });
  assert.equal(started.status, "completed", "onboarding ends without any payment step");
  assert.equal((await user(uid)).onboarding.status, "completed");
  const company = (await db.doc(`companies/${started.companyId}`).get()).data();
  assert.equal(company.stripeCustomerId, undefined, "no Stripe customer before the first checkout");

  const calls = [];
  const fetch = async (url, { method, body } = {}) => {
    const path = new URL(url).pathname.replace("/v1/", "");
    calls.push({ path, method, params: new URLSearchParams(body || "") });
    const json = path === "customers" ? { id: `cus_new_${run}` }
      : path.startsWith("prices/") ? { id: path.slice(7), unit_amount: 3900, currency: "eur", recurring: { interval: "month" }, active: true }
        : path === "billing_portal/sessions" ? { url: "https://billing.stripe.test/p_1" }
          : { id: "cs_new", url: "https://checkout.stripe.test/cs_new" };
    return { ok: true, status: 200, json: async () => json };
  };
  const config = { secretKey: "sk_test_fake", allowedOrigins: ["https://app.example.test"], fetch,
    prices: { essentiel: { month: "pn1", year: "pn2" }, pro: { month: "pn3", year: "pn4" } } };

  const offers = await getBillingOffers(db, { uid }, {}, config, { now: Date.now() + 10 * 60_000 });
  assert.equal(offers.configured, true);
  assert.equal(offers.offers.length, 2, "Pro monthly and yearly only");
  await assert.rejects(createPortalSession(db, { uid }, {}, config), reason("no-billing-account"), "no portal before the first payment");

  await createCheckoutSession(db, { uid, token: { email: "new@example.test" } }, { plan: "pro", interval: "month" }, config);
  const customer = calls.find(call => call.path === "customers").params;
  assert.equal(customer.get("metadata[companyId]"), started.companyId);
  const session = calls.find(call => call.method === "POST" && call.path === "checkout/sessions").params;
  assert.equal(session.get("client_reference_id"), started.companyId, "the onboarding company is billed");
  assert.equal(session.get("customer"), `cus_new_${run}`);
  assert.equal(session.get("success_url"), "https://app.example.test/?billing=success", "returns to the app");
  assert.equal((await db.doc(`companies/${started.companyId}`).get()).data().stripeCustomerId, `cus_new_${run}`);
  assert.equal((await user(uid)).companyId, started.companyId, "no second company created");

  const portal = await createPortalSession(db, { uid }, {}, config);
  assert.equal(portal.url, "https://billing.stripe.test/p_1");
});

test("Essentiel company (no subscription): delegating administrators requires Pro, removing stays possible", { skip }, async () => {
  const owner = `ess-owner-${run}`;
  const first = await seedSignup(owner);
  const { companyId } = await startOnboarding(db, { uid: owner }, {
    path: "company", company: { legalName: "Entreprise Essentiel" }, chantier: { name: "Chantier E1" },
  });
  const worker = `ess-worker-${run}`;
  await seedMember(worker, first);

  await assert.rejects(setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: { projectCodes: [first] }, action: "grant" }),
    reason("delegation-requires-pro"));
  await assert.rejects(setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: "all", action: "grant" }),
    reason("delegation-requires-pro"));
  assert.equal((await member(worker, first)).chantierRole, "member", "nothing granted");

  // Ancien délégué (nommé quand l'entreprise était Pro) : le retrait reste possible en Essentiel.
  await db.doc(`chantier_members/${worker}_${first}`).set({ chantierRole: "admin", grantedVia: "delegation" }, { merge: true });
  await setChantierAdmins(db, { uid: owner }, { userUids: [worker], target: { projectCodes: [first] }, action: "revoke" });
  assert.equal((await member(worker, first)).chantierRole, "member");

  // Administrateur « tous chantiers » resté d'une période Pro : pas d'accès ajouté sur un chantier Essentiel.
  await db.doc(`users/${worker}`).set({ status: "approved", companyId, companyRole: "company_admin" }, { merge: true });
  await assert.rejects(ensureCompanyAccess(db, { uid: worker }, { projectCode: first }), reason("creator-required"),
    "a delegate who never created a chantier has no company view");
  // Même délégué, créateur d'un chantier de l'entreprise : la limite Essentiel s'applique.
  const own = nextCode();
  await db.doc(`chantiers/${own}`).set({ code: own, name: "Chantier du délégué", createdByUid: worker, companyId, status: "active", billingPlan: "essentiel" });
  await db.doc(`users/${worker}`).set({ accountTier: "creator" }, { merge: true });
  await assert.rejects(ensureCompanyAccess(db, { uid: worker }, { projectCode: first }), reason("delegation-requires-pro"));
  assert.equal((await ensureCompanyAccess(db, { uid: owner }, { projectCode: first })).created, false, "the creator keeps access");
});

test("company workspace accounts: roles per chantier, pending requests apart, missions, staff pool, no foreign company", { skip }, async () => {
  const owner = `acc-owner-${run}`;
  const code = await seedSignup(owner);
  const { companyId } = await startOnboarding(db, { uid: owner }, {
    path: "company", company: { legalName: "Entreprise Comptes" }, chantier: { name: "Chantier Comptes" },
  });
  const conductor = `acc-cond-${run}`;
  const dispatcher = `acc-disp-${run}`;
  const interim = `acc-int-${run}`;
  const waiting = `acc-wait-${run}`;
  await seedMember(conductor, code);
  await db.doc(`chantier_members/${conductor}_${code}`).set({ terrainRole: "direction_chantier" }, { merge: true });
  await seedMember(dispatcher, code);
  await db.doc(`chantier_members/${dispatcher}_${code}`).set({ terrainRole: "chef_equipe", canDispatchReclamations: true, canManageEquipment: true }, { merge: true });
  await seedMember(interim, code);
  await db.doc(`chantier_members/${interim}_${code}`).set({ assignmentType: "interim", assignmentStatus: "active", endAt: "2027-01-31" }, { merge: true });
  await seedMember(waiting, code);
  await db.doc(`chantier_members/${waiting}_${code}`).set({ status: "pending", requestedAt: "2026-12-20T08:00:00.000Z", chantierRole: "member" }, { merge: true });
  await db.doc(`companies/${companyId}`).set({ staff: { [conductor]: { role: "foreman", status: "active", name: "Sam", validatedBy: owner } } }, { merge: true });
  // Autre entreprise : aucun de ses membres ni de ses demandes n'apparaît.
  const foreignCode = nextCode();
  await db.doc(`chantiers/${foreignCode}`).set({ code: foreignCode, name: "Ailleurs", createdByUid: `foreign-${run}`, companyId: `foreign-co-${run}`, status: "active" });
  await seedMember(`foreign-member-${run}`, foreignCode);
  await db.doc(`chantier_members/foreign-wait-${run}_${foreignCode}`).set({ userUid: `foreign-wait-${run}`, projectCode: foreignCode, status: "pending" });

  const listed = await listCompanyChantiers(db, { uid: owner });
  const site = listed.chantiers.find(item => item.code === code);
  assert.equal(site.memberCount, 4, "owner, conductor, dispatcher, interim");
  assert.equal(site.pendingCount, 1);
  const person = uid => listed.people.find(item => item.uid === uid);
  assert.equal(person(waiting), undefined, "pending accounts are never delegation candidates");
  assert.deepEqual(person(conductor).access, [{ code, admin: false, conductor: true, teamLead: false, dispatcher: false, toolManager: false, mission: null }]);
  assert.deepEqual(person(conductor).staff, { role: "foreman", status: "active" }, "staff pool: role and status only");
  assert.equal(person(dispatcher).access[0].dispatcher, true);
  assert.equal(person(dispatcher).access[0].teamLead, true);
  assert.equal(person(dispatcher).access[0].toolManager, true);
  assert.deepEqual(person(interim).access[0].mission, { type: "interim", endAt: "2027-01-31" });
  assert.equal(person(owner).access[0].admin, true);
  assert.equal(person(owner).staff, null);
  assert.deepEqual(listed.pendingRequests, [{ uid: waiting, name: `Sam ${waiting}`, code, requestedAt: "2026-12-20T08:00:00.000Z", mission: null }]);
  const everyone = JSON.stringify(listed);
  assert.ok(!everyone.includes(`foreign-member-${run}`) && !everyone.includes(`foreign-wait-${run}`), "nothing from another company");
  assert.ok(!/@/.test(everyone), "no e-mail address in the payload");
  await assert.rejects(listCompanyChantiers(db, { uid: conductor }), reason("not-company-admin"));
});

test("company workspace for a creator account (solo path): own chantiers listed, chantiers of another company excluded", { skip }, async () => {
  const owner = `solo-ws-${run}`;
  const code = await seedSignup(owner, { email: `solo-ws-${run}@demo.test` });
  const { companyId } = await startOnboarding(db, { uid: owner }, { path: "solo", chantier: { name: "Maison Solo" } });
  assert.equal((await user(owner)).companyRole, "company_admin");
  assert.equal((await db.doc(`companies/${companyId}`).get()).data().scope, "account");
  // Créés par le même propriétaire, mais rattaché / facturé à une autre entreprise : cloisonnés.
  const attachedElsewhere = nextCode();
  const billedElsewhere = nextCode();
  await db.doc(`chantiers/${attachedElsewhere}`).set({ code: attachedElsewhere, name: "Autre A", createdByUid: owner, companyId: `other-co-${run}`, status: "active" });
  await db.doc(`chantiers/${billedElsewhere}`).set({ code: billedElsewhere, name: "Autre B", createdByUid: owner, billingCompanyId: `other-co-${run}`, status: "active" });

  const listed = await listCompanyChantiers(db, { uid: owner });
  assert.deepEqual(listed.chantiers.map(item => item.code), [code]);
  assert.equal(listed.company.scope, "account");
  assert.ok(!/@/.test(JSON.stringify(listed)), "no e-mail address in the payload");
  await assert.rejects(ensureCompanyAccess(db, { uid: owner }, { projectCode: attachedElsewhere }), reason("not-company-project"));
  await assert.rejects(ensureCompanyAccess(db, { uid: owner }, { projectCode: billedElsewhere }), reason("not-company-project"));
});

test("company view for chantier creators only: legacy creator without company (fallback), non-creators refused", { skip }, async () => {
  // Ancien compte créateur (avant l'accueil et sans abonnement) : ni companyId ni companyRole ; son
  // chantier n'a aucun champ créateur, seule son adhésion d'administrateur le relie.
  const legacyOwner = `legacy-owner-${run}`;
  const legacyCode = nextCode();
  const doclessCode = nextCode();
  await db.doc(`users/${legacyOwner}`).set({ status: "approved", accountTier: "creator", firstName: "Lee", name: "Ancien", email: `legacy-${run}@demo.test` });
  await db.doc(`chantiers/${legacyCode}`).set({ code: legacyCode, name: "Ancien chantier", createdAt: "2026-11-01T00:00:00.000Z" });
  for (const code of [legacyCode, doclessCode]) {
    await db.doc(`chantier_members/${legacyOwner}_${code}`).set({ userUid: legacyOwner, projectCode: code, chantierRole: "admin", status: "approved" });
  }
  const listed = await listCompanyChantiers(db, { uid: legacyOwner });
  // Sans créateur ni entreprise, aucun quota ni formule ne couvre ce chantier : la vue ne l'affiche pas non plus.
  assert.deepEqual(listed.chantiers, [], "a chantier outside the billing scope is not listed");
  assert.equal(listed.company.scope, "account");
  assert.equal(listed.me.isOwner, true);
  assert.ok(!/@/.test(JSON.stringify(listed)), "no e-mail address in the payload");
  const profile = await user(legacyOwner);
  assert.equal(profile.companyRole, "company_admin");
  assert.equal(profile.companyId, listed.company.id);
  assert.equal((await db.doc(`chantiers/${legacyCode}`).get()).data().companyId, undefined, "chantier left untouched");
  assert.equal((await listCompanyChantiers(db, { uid: legacyOwner })).company.id, listed.company.id, "idempotent");

  // Compagnon nommé administrateur d'un ancien chantier, sans compte créateur : aucune entreprise créée.
  const promoted = `legacy-admin-member-${run}`;
  await db.doc(`users/${promoted}`).set({ status: "approved", accountTier: "member", canCreateChantiers: false, firstName: "Max", name: "Membre" });
  await db.doc(`chantier_members/${promoted}_${legacyCode}`).set({ userUid: promoted, projectCode: legacyCode, chantierRole: "admin", status: "approved" });
  await assert.rejects(listCompanyChantiers(db, { uid: promoted }), reason("not-company-admin"));
  assert.equal((await user(promoted)).companyId, undefined, "no company created for a non-creator");

  // Conducteur de l'entreprise : jamais la vue.
  const conductor = `legacy-conductor-${run}`;
  await db.doc(`users/${conductor}`).set({ status: "approved", accountTier: "member", companyId: listed.company.id, companyRole: "conducteur_travaux" });
  await assert.rejects(listCompanyChantiers(db, { uid: conductor }), reason("not-company-admin"));

  // Compte créateur rattaché à l'entreprise comme administrateur, mais sans chantier créé : refusé.
  const attached = `legacy-attached-${run}`;
  await db.doc(`users/${attached}`).set({ status: "approved", accountTier: "creator", companyId: listed.company.id, companyRole: "company_admin" });
  await db.doc(`chantier_members/${attached}_${legacyCode}`).set({ userUid: attached, projectCode: legacyCode, chantierRole: "member", status: "approved" });
  await assert.rejects(listCompanyChantiers(db, { uid: attached }), reason("creator-required"));
  await assert.rejects(ensureCompanyAccess(db, { uid: attached }, { projectCode: legacyCode }), reason("creator-required"));
});
