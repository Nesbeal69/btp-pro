const assert = require("node:assert/strict");
const test = require("node:test");
const { createHmac } = require("node:crypto");
const {
  formEncode, isConfigured, priceCatalog, priceIdFor, returnOrigin, subscriptionIdFromEvent, subscriptionState,
  verifyStripeSignature, createCheckoutSession, getBillingOffers, keyMatchesMode, processStripeEvent,
} = require("./stripeBilling");
const { companyPlanId, subscriptionPlanId } = require("./billingPlans");

const prices = {
  essentiel: { month: "price_ess_m", year: "price_ess_y" },
  pro: { month: "price_pro_m", year: "price_pro_y" },
};
const secret = "whsec_test_secret";
const sign = (body, timestamp, key = secret) =>
  `t=${timestamp},v1=${createHmac("sha256", key).update(`${timestamp}.${body}`).digest("hex")}`;

test("webhook signature: valid, tampered, wrong secret, expired, several v1", () => {
  const body = JSON.stringify({ id: "evt_1", type: "customer.subscription.updated" });
  const now = 1_800_000_000_000;
  const t = Math.floor(now / 1000);
  assert.equal(verifyStripeSignature(Buffer.from(body), sign(body, t), secret, { now }), true);
  assert.equal(verifyStripeSignature(Buffer.from(`${body} `), sign(body, t), secret, { now }), false);
  assert.equal(verifyStripeSignature(Buffer.from(body), sign(body, t, "whsec_other"), secret, { now }), false);
  assert.equal(verifyStripeSignature(Buffer.from(body), sign(body, t - 301), secret, { now }), false);
  const rotated = `${sign(body, t, "whsec_old")},${sign(body, t).split(",")[1]}`;
  assert.equal(verifyStripeSignature(Buffer.from(body), rotated, secret, { now }), true);
  assert.equal(verifyStripeSignature(Buffer.from(body), "", secret, { now }), false);
  assert.equal(verifyStripeSignature(Buffer.from(body), sign(body, t), "", { now }), false);
  assert.equal(verifyStripeSignature(Buffer.from(body), `t=${t},v1=zz`, secret, { now }), false);
});

test("form encoding follows Stripe nested parameters", () => {
  const encoded = formEncode({
    mode: "subscription",
    line_items: [{ price: "price_x", quantity: 1 }],
    metadata: { companyId: "c1" },
    skipped: undefined,
    flag: true,
  }).toString();
  assert.equal(
    decodeURIComponent(encoded),
    "mode=subscription&line_items[0][price]=price_x&line_items[0][quantity]=1&metadata[companyId]=c1&flag=true",
  );
});

test("price catalogue and configuration", () => {
  assert.equal(priceIdFor(prices, "pro", "year"), "price_pro_y");
  assert.equal(priceIdFor(prices, "pro", "week"), null);
  assert.equal(priceCatalog(prices).get("price_ess_m"), undefined, "Essentiel is free: no price");
  assert.deepEqual(priceCatalog(prices).get("price_pro_m"), { plan: "pro", interval: "month" });
  assert.equal(priceCatalog(prices).size, 2);
  assert.equal(isConfigured({ secretKey: "sk_test_x", prices }), true);
  assert.equal(isConfigured({ secretKey: "sk_test_x", prices: { pro: prices.pro } }), true, "Pro prices are enough");
  assert.equal(isConfigured({ secretKey: "", prices }), false);
  assert.equal(isConfigured({ secretKey: "sk_test_x", prices: { ...prices, pro: { month: "price_pro_m" } } }), false);
});

test("Stripe mode: a key from the other mode keeps billing closed", () => {
  assert.equal(keyMatchesMode({ secretKey: "sk_test_x" }), true);
  assert.equal(keyMatchesMode({ mode: "live", secretKey: "sk_test_x" }), false);
  assert.equal(keyMatchesMode({ mode: "live", secretKey: "sk_live_x" }), true);
  assert.equal(keyMatchesMode({ mode: "test", secretKey: "sk_live_x" }), false);
  assert.equal(keyMatchesMode({ mode: "live", secretKey: "rk_live_x" }), true);
  assert.equal(keyMatchesMode({ mode: "test", secretKey: "rk_live_x" }), false);
  assert.equal(keyMatchesMode({ mode: "live", secretKey: "rk_test_x" }), false);
  assert.equal(keyMatchesMode({ mode: "live", secretKey: "pk_live_x" }), false);
  assert.equal(isConfigured({ mode: "live", secretKey: "sk_test_x", prices }), false);
  assert.equal(isConfigured({ mode: "live", secretKey: "sk_live_x", prices }), true);
});

test("webhook: events from the other Stripe mode are ignored without any write", async () => {
  const db = { collection: () => { throw new Error("no Firestore access expected"); } };
  const event = livemode => ({ id: "evt_x", type: "customer.subscription.updated", livemode, data: { object: { id: "sub_x" } } });
  assert.equal(await processStripeEvent(db, event(false), { mode: "live", secretKey: "sk_live_x", prices }), "ignored");
  assert.equal(await processStripeEvent(db, event(true), { mode: "test", secretKey: "sk_test_x", prices }), "ignored");
});

test("return origin: only allowed origins, first one by default", () => {
  const config = { allowedOrigins: ["https://app.example.test", "http://localhost:5173/"] };
  assert.equal(returnOrigin(config, "http://localhost:5173"), "http://localhost:5173");
  assert.equal(returnOrigin(config, "https://evil.example"), "https://app.example.test");
  assert.throws(() => returnOrigin({ allowedOrigins: [] }, "https://app.example.test"), /configurée/);
});

test("subscription state reads both API shapes", () => {
  const catalog = priceCatalog(prices);
  const legacy = subscriptionState({
    id: "sub_1", customer: "cus_1", status: "active", current_period_end: 1_900_000_000, cancel_at_period_end: true,
    items: { data: [{ price: { id: "price_pro_y", recurring: { interval: "year" } } }] },
  }, catalog);
  assert.deepEqual(legacy, {
    subscriptionId: "sub_1", customerId: "cus_1", status: "active", priceId: "price_pro_y",
    plan: "pro", interval: "year", currentPeriodEnd: 1_900_000_000, cancelAtPeriodEnd: true, collectionMethod: "charge_automatically", offersVersion: null,
  });
  const recent = subscriptionState({
    id: "sub_2", customer: { id: "cus_2" }, status: "past_due",
    items: { data: [{ current_period_end: 1_900_000_500, price: { id: "price_unknown", recurring: { interval: "month" } } }] },
  }, catalog);
  assert.equal(recent.currentPeriodEnd, 1_900_000_500);
  assert.equal(recent.customerId, "cus_2");
  assert.equal(recent.plan, "essentiel", "unknown price (e.g. a former paid Essentiel) never grants a paid plan");
  assert.equal(recent.interval, "month");
});

test("subscription id from each handled event", () => {
  assert.equal(subscriptionIdFromEvent({ type: "checkout.session.completed", data: { object: { mode: "subscription", subscription: "sub_a" } } }), "sub_a");
  assert.equal(subscriptionIdFromEvent({ type: "checkout.session.completed", data: { object: { mode: "payment" } } }), null);
  assert.equal(subscriptionIdFromEvent({ type: "customer.subscription.deleted", data: { object: { id: "sub_b" } } }), "sub_b");
  assert.equal(subscriptionIdFromEvent({ type: "invoice.payment_failed", data: { object: { subscription: "sub_c" } } }), "sub_c");
  assert.equal(subscriptionIdFromEvent({
    type: "invoice.payment_failed",
    data: { object: { parent: { subscription_details: { subscription: "sub_d" } } } },
  }), "sub_d");
  assert.equal(subscriptionIdFromEvent({ type: "invoice.paid", data: { object: { subscription: "sub_e" } } }), null);
});

test("effective plan: only active or trialing subscriptions pay for Pro", () => {
  assert.equal(subscriptionPlanId("pro", "active"), "pro");
  assert.equal(subscriptionPlanId("pro", "trialing"), "pro");
  for (const status of ["past_due", "unpaid", "canceled", "incomplete", "incomplete_expired", "paused", ""]) {
    assert.equal(subscriptionPlanId("pro", status), "essentiel", status);
  }
  assert.equal(companyPlanId(null), null);
  assert.equal(companyPlanId({ name: "Sans abonnement" }), null, "never subscribed: previous rule applies");
  assert.equal(companyPlanId({ plan: "pro", subscriptionStatus: "canceled" }), "essentiel");
});

test("checkout refuses unauthenticated calls, missing configuration and unknown offers", async () => {
  const config = { secretKey: "sk_test_x", prices, allowedOrigins: ["http://localhost:5173"] };
  const reason = async (promise, expected) => {
    await assert.rejects(promise, error => error.details?.reason === expected);
  };
  await reason(createCheckoutSession(null, null, { plan: "pro", interval: "month" }, config), "unauthenticated");
  await reason(createCheckoutSession(null, { uid: "u1" }, { plan: "pro", interval: "month" }, { ...config, secretKey: "" }), "billing-not-configured");
  await reason(createCheckoutSession(null, { uid: "u1" }, { plan: "gold", interval: "month" }, config), "invalid-offer");
  await reason(createCheckoutSession(null, { uid: "u1" }, { plan: "essentiel", interval: "month" }, config), "invalid-offer");
  await reason(createCheckoutSession(null, { uid: "u1" }, { plan: "pro", interval: "week" }, config), "invalid-offer");
});

test("offers are read from Stripe prices, and reported as not configured otherwise", async () => {
  const calls = [];
  const fakeFetch = async url => {
    calls.push(String(url));
    const id = String(url).split("/").pop();
    const amounts = { price_ess_m: 3900, price_ess_y: 39000, price_pro_m: 8900, price_pro_y: 89000 };
    return { ok: true, json: async () => ({ id, unit_amount: amounts[id], currency: "eur" }) };
  };
  const config = { secretKey: "sk_test_x", prices, fetch: fakeFetch };
  const result = await getBillingOffers(null, { uid: "u1" }, {}, config, { now: 1 });
  assert.equal(result.configured, true);
  assert.deepEqual(result.offers.find(offer => offer.plan === "pro" && offer.interval === "year"),
    { plan: "pro", interval: "year", amount: 89000, currency: "EUR" });
  assert.equal(calls.length, 2, "only the paid plan (Pro) is read");
  assert.equal(result.offers.some(offer => offer.plan === "essentiel"), false);
  await getBillingOffers(null, { uid: "u1" }, {}, config, { now: 2 });
  assert.equal(calls.length, 2, "cached");
  assert.deepEqual(await getBillingOffers(null, { uid: "u1" }, {}, { prices }), { configured: false, offers: [] });
});

test("Équipe and Entreprise are sold only once their prices are set; a broken one never closes Pro", async () => {
  const all = { ...prices, equipe: { month: "price_eq_m", year: "price_eq_y" }, entreprise: { month: "price_en_m", year: "price_en_y" } };
  assert.equal(priceCatalog(all).size, 6);
  assert.equal(isConfigured({ secretKey: "sk_test_x", prices: { equipe: all.equipe } }), false, "Pro prices are required");
  const config = { secretKey: "sk_test_x", prices, allowedOrigins: ["http://localhost:5173"] };
  await assert.rejects(createCheckoutSession(null, { uid: "u1" }, { plan: "equipe", interval: "month" }, config),
    error => error.details?.reason === "invalid-offer");
  const fetch = async url => {
    const id = String(url).split("/").pop();
    return id === "price_en_y"
      ? { ok: false, status: 404, json: async () => ({ error: { message: "No such price" } }) }
      : { ok: true, json: async () => ({ id, unit_amount: 4900, currency: "eur" }) };
  };
  const { offers } = await getBillingOffers(null, { uid: "u1" }, {}, { ...config, prices: all, fetch }, { now: 1 });
  assert.deepEqual(offers.map(offer => `${offer.plan}:${offer.interval}`).sort(),
    ["entreprise:month", "equipe:month", "equipe:year", "pro:month", "pro:year"]);
  assert.equal(subscriptionIdFromEvent({ type: "customer.subscription.created", data: { object: { id: "sub_bc" } } }), "sub_bc");
});
