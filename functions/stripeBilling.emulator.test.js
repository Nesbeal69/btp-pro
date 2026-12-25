// Abonnements Stripe contre l'émulateur Firestore ; l'API Stripe est simulée (aucun appel réseau).
// Lancement : npm run test:functions-emulator (depuis la racine du dépôt).
const assert = require("node:assert/strict");
const test = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { createCheckoutSession, createPortalSession, expirePaymentGrace, processStripeEvent } = require("./stripeBilling");
const { createChantier } = require("./projectAdmin");

const skip = !process.env.FIRESTORE_EMULATOR_HOST;
const run = `S${Date.now().toString(36).toUpperCase()}`;
let app;
let db;
let counter = 0;
const nextCode = () => `CHT-${run}${(counter += 1)}`;
const prices = {
  essentiel: { month: "price_ess_m", year: "price_ess_y" },
  pro: { month: "price_pro_m", year: "price_pro_y" },
  entreprise: { month: "price_en_m", year: "price_en_y" },
};

// Faux Stripe : enregistre les appels, renvoie les abonnements définis par le test.
function fakeStripe(subscriptions = {}) {
  const calls = [];
  const fetch = async (url, { method, body } = {}) => {
    const path = new URL(url).pathname.replace("/v1/", "");
    const params = new URLSearchParams(body || "");
    calls.push({ method, path, params });
    let json = {};
    if (method === "GET" && path === "subscriptions") json = { data: Object.values(subscriptions).filter(item => item.customer === new URL(url).searchParams.get("customer")) };
    else if (method === "GET" && path === "checkout/sessions") json = { data: [] };
    else if (path === "customers") json = { id: `cus_${run}_${calls.length}` };
    else if (path === "checkout/sessions") json = { id: "cs_1", url: "https://checkout.stripe.test/cs_1" };
    else if (path === "billing_portal/sessions") json = { url: "https://billing.stripe.test/p_1" };
    else if (path.startsWith("subscriptions/")) json = subscriptions[decodeURIComponent(path.split("/")[1])];
    if (!json) return { ok: false, status: 404, json: async () => ({ error: { message: "No such subscription" } }) };
    return { ok: true, status: 200, json: async () => json };
  };
  return { calls, config: { secretKey: "sk_test_fake", prices, allowedOrigins: ["https://app.example.test"], fetch } };
}

const subscription = (id, customer, companyId, status, priceId) => ({
  id, customer, status, metadata: { companyId }, cancel_at_period_end: false,
  items: { data: [{ current_period_end: 1_900_000_000, price: { id: priceId, recurring: { interval: "month" } } }] },
});
const event = (id, type, object) => ({ id: `evt_${run}_${id}`, type, created: 1_800_000_000, livemode: false, data: { object } });

async function seedCreator(uid, extra = {}) {
  await db.collection("users").doc(uid).set({ status: "approved", accountTier: "creator", firstName: "Test", name: uid, ...extra });
}

test.before(() => {
  if (skip) return;
  app = initializeApp({ projectId: "demo-btp-pro-team-rules-test" }, `stripe-billing-${run}`);
  db = getFirestore(app);
});
test.after(async () => { if (app) await deleteApp(app); });

test("checkout creates the company once, reuses the Stripe customer and refuses a second subscription", { skip }, async () => {
  const uid = `stripe-owner-${run}`;
  await seedCreator(uid);
  const stripe = fakeStripe();

  const first = await createCheckoutSession(db, { uid, token: { email: "owner@example.test" } },
    { plan: "pro", interval: "year", returnOrigin: "https://evil.example" }, stripe.config);
  assert.equal(first.url, "https://checkout.stripe.test/cs_1");
  const user = (await db.doc(`users/${uid}`).get()).data();
  assert.ok(user.companyId);
  assert.equal(user.companyRole, "company_admin");
  const company = (await db.doc(`companies/${user.companyId}`).get()).data();
  assert.equal(company.ownerUid, uid);
  assert.match(company.stripeCustomerId, /^cus_/);

  const session = stripe.calls.find(call => call.method === "POST" && call.path === "checkout/sessions").params;
  assert.equal(session.get("mode"), "subscription");
  assert.equal(session.get("allow_promotion_codes"), "true", "promotion code field on Checkout");
  assert.equal(session.get("line_items[0][price]"), "price_pro_y");
  assert.equal(session.get("customer"), company.stripeCustomerId);
  assert.equal(session.get("subscription_data[metadata][companyId]"), user.companyId);
  assert.equal(session.get("subscription_data[metadata][offersVersion]"), "2", "new caps apply to new subscriptions only");
  assert.equal(session.get("success_url"), "https://app.example.test/?billing=success", "unknown origin falls back");

  await assert.rejects(createCheckoutSession(db, { uid, token: {} }, { plan: "essentiel", interval: "month" }, stripe.config),
    error => error.details?.reason === "invalid-offer", "Essentiel is free: no checkout");
  await createCheckoutSession(db, { uid, token: {} }, { plan: "pro", interval: "month" }, stripe.config);
  assert.equal(stripe.calls.filter(call => call.path === "customers").length, 1, "customer reused");
  assert.equal((await db.collection("companies").where("ownerUid", "==", uid).get()).size, 1, "single company");

  await db.doc(`companies/${user.companyId}`).set({ stripeSubscriptionId: "sub_live", subscriptionStatus: "active" }, { merge: true });
  await assert.rejects(
    createCheckoutSession(db, { uid, token: {} }, { plan: "pro", interval: "month" }, stripe.config),
    error => error.details?.reason === "subscription-exists",
  );
  const portal = await createPortalSession(db, { uid }, {}, stripe.config);
  assert.equal(portal.url, "https://billing.stripe.test/p_1");
});

test("members and company users without the admin role cannot open checkout or the portal", { skip }, async () => {
  const stripe = fakeStripe();
  const member = `stripe-member-${run}`;
  await seedCreator(member, { accountTier: "member" });
  await assert.rejects(createCheckoutSession(db, { uid: member }, { plan: "pro", interval: "month" }, stripe.config),
    error => error.details?.reason === "not-company-admin");
  const conductor = `stripe-conductor-${run}`;
  await seedCreator(conductor, { companyId: `co-${run}`, companyRole: "conducteur_travaux" });
  await assert.rejects(createPortalSession(db, { uid: conductor }, {}, stripe.config),
    error => error.details?.reason === "not-company-admin");
  assert.equal(stripe.calls.length, 0);
});

test("webhook: subscription drives the company and its chantiers; duplicates, foreign customers and stale events are ignored", { skip }, async () => {
  const uid = `stripe-hook-${run}`;
  await seedCreator(uid);
  const stripe = fakeStripe();
  await createCheckoutSession(db, { uid, token: {} }, { plan: "pro", interval: "month" }, stripe.config);
  const { companyId } = (await db.doc(`users/${uid}`).get()).data();
  const customer = (await db.doc(`companies/${companyId}`).get()).data().stripeCustomerId;

  // Chantier d'avant l'abonnement (créé par le propriétaire) et chantier créé ensuite.
  const before = nextCode();
  await db.doc(`chantiers/${before}`).set({ code: before, createdByUid: uid, status: "active", billingPlan: "essentiel" });

  stripe.config.fetch = fakeStripe({
    sub_1: subscription("sub_1", customer, companyId, "active", "price_pro_m"),
  }).config.fetch;
  const completed = event("1", "checkout.session.completed", { mode: "subscription", subscription: "sub_1", client_reference_id: companyId });
  assert.equal(await processStripeEvent(db, completed, stripe.config), "processed");
  assert.equal(await processStripeEvent(db, completed, stripe.config), "duplicate");

  let company = (await db.doc(`companies/${companyId}`).get()).data();
  assert.equal(company.plan, "pro");
  assert.equal(company.billingInterval, "month");
  assert.equal(company.subscriptionStatus, "active");
  assert.equal(company.effectivePlan, "pro");
  assert.equal(company.stripeSubscriptionId, "sub_1");
  assert.equal(company.currentPeriodEnd.toMillis(), 1_900_000_000_000);
  assert.equal((await db.doc(`chantiers/${before}`).get()).data().billingPlan, "pro");
  assert.equal((await db.doc(`chantiers/${before}`).get()).data().billingPlanUpdatedBy, "stripe");

  // Pro payé : plusieurs chantiers actifs autorisés, rattachés à l'entreprise pour la facturation.
  const { code: created } = await createChantier(db, { uid, token: {} }, { name: "Second" }, { generateCode: nextCode });
  const createdDoc = (await db.doc(`chantiers/${created}`).get()).data();
  assert.equal(createdDoc.billingPlan, "pro");
  assert.equal(createdDoc.billingCompanyId, companyId);
  assert.equal(createdDoc.companyId, undefined, "administration scope unchanged");

  // Paiement échoué : Pro conservé 15 jours, puis limites Essentiel sur tous les chantiers de l'entreprise.
  stripe.config.fetch = fakeStripe({ sub_1: subscription("sub_1", customer, companyId, "past_due", "price_pro_m") }).config.fetch;
  const failed = event("2", "invoice.payment_failed", { parent: { subscription_details: { subscription: "sub_1" } } });
  const failedAt = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const plansOf = async () => Promise.all([before, created].map(async code => (await db.doc(`chantiers/${code}`).get()).data().billingPlan));
  assert.equal(await processStripeEvent(db, failed, stripe.config, { now: failedAt }), "processed");
  company = (await db.doc(`companies/${companyId}`).get()).data();
  assert.equal(company.effectivePlan, "pro", "grace period");
  assert.equal(company.graceUntil.toMillis(), failedAt + 15 * day);
  assert.deepEqual(await plansOf(), ["pro", "pro"]);
  // Une relance 10 jours plus tard ne prolonge pas le délai.
  assert.equal(await processStripeEvent(db, event("2b", "invoice.payment_failed", { subscription: "sub_1" }), stripe.config, { now: failedAt + 10 * day }), "processed");
  assert.equal((await db.doc(`companies/${companyId}`).get()).data().graceUntil.toMillis(), failedAt + 15 * day);
  await expirePaymentGrace(db, { now: failedAt + 14 * day });
  assert.deepEqual(await plansOf(), ["pro", "pro"], "not expired yet");
  await expirePaymentGrace(db, { now: failedAt + 15 * day });
  // Relance après la fin du délai : il ne repart pas.
  assert.equal(await processStripeEvent(db, event("2c", "invoice.payment_failed", { subscription: "sub_1" }), stripe.config, { now: failedAt + 16 * day }), "processed");
  company = (await db.doc(`companies/${companyId}`).get()).data();
  assert.equal(company.subscriptionStatus, "past_due");
  assert.equal(company.effectivePlan, "essentiel");
  assert.ok(company.lastPaymentFailedAt);
  for (const code of [before, created]) assert.equal((await db.doc(`chantiers/${code}`).get()).data().billingPlan, "essentiel");

  // Régularisé puis nouvel abonnement : la fin de l'ancien ne repasse pas l'entreprise en Essentiel.
  stripe.config.fetch = fakeStripe({
    sub_1: subscription("sub_1", customer, companyId, "canceled", "price_pro_m"),
    sub_2: subscription("sub_2", customer, companyId, "active", "price_ess_m"),
  }).config.fetch;
  assert.equal(await processStripeEvent(db, event("3", "customer.subscription.updated", { id: "sub_2" }), stripe.config), "processed");
  assert.equal(await processStripeEvent(db, event("4", "customer.subscription.deleted", { id: "sub_1" }), stripe.config), "ignored");
  company = (await db.doc(`companies/${companyId}`).get()).data();
  assert.equal(company.stripeSubscriptionId, "sub_2");
  assert.equal(company.plan, "essentiel");
  assert.equal(company.subscriptionStatus, "active");

  // Un autre client Stripe ne peut pas modifier cette entreprise, même avec ses métadonnées.
  stripe.config.fetch = fakeStripe({ sub_x: subscription("sub_x", "cus_foreign", companyId, "active", "price_pro_y") }).config.fetch;
  assert.equal(await processStripeEvent(db, event("5", "customer.subscription.updated", { id: "sub_x" }), stripe.config), "unmatched");
  assert.equal((await db.doc(`companies/${companyId}`).get()).data().plan, "essentiel");

  // Résiliation de l'abonnement en cours : Essentiel.
  stripe.config.fetch = fakeStripe({ sub_2: subscription("sub_2", customer, companyId, "canceled", "price_ess_m") }).config.fetch;
  assert.equal(await processStripeEvent(db, event("6", "customer.subscription.deleted", { id: "sub_2" }), stripe.config), "processed");
  assert.equal((await db.doc(`companies/${companyId}`).get()).data().effectivePlan, "essentiel");
  assert.equal((await db.doc(`stripeEvents/evt_${run}_1`).get()).data().outcome, "processed");
  assert.equal(await processStripeEvent(db, event("7", "invoice.paid", {}), stripe.config), "ignored");
});

test("purchase order: a subscription created in Stripe activates Entreprise", { skip }, async () => {
  const companyId = `co-bc-${run}`;
  const code = nextCode();
  await db.doc(`companies/${companyId}`).set({ name: "BC", scope: "account", ownerUid: `bc-${run}` });
  await db.doc(`chantiers/${code}`).set({ code, status: "active", billingCompanyId: companyId, billingPlan: "essentiel" });
  const sub = { ...subscription(`sub_bc_${run}`, `cus_bc_${run}`, companyId, "active", "price_en_y"), collection_method: "send_invoice" };
  const stripe = fakeStripe({ [sub.id]: sub });
  assert.equal(await processStripeEvent(db, event("bc", "customer.subscription.created", { id: sub.id }), stripe.config), "processed");
  assert.equal((await db.doc(`companies/${companyId}`).get()).data().effectivePlan, "entreprise");
  assert.equal((await db.doc(`chantiers/${code}`).get()).data().billingPlan, "entreprise");
});
