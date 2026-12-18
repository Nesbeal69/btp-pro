// Abonnements Stripe au niveau de l'entreprise (companies/{companyId}), sans SDK : appels REST avec
// fetch et vérification de signature du webhook en HMAC-SHA256 (procédure documentée par Stripe).
//
// - La formule payée (Essentiel / Pro, mensuelle / annuelle) vient du price de l'abonnement ; les
//   4 price ids sont fournis par la configuration (functions/.env.<projet>), jamais écrits ici.
// - Le webhook relit l'abonnement chez Stripe avant d'écrire : l'ordre d'arrivée des événements
//   n'a donc pas d'importance. Chaque événement n'est appliqué qu'une fois (stripeEvents/{id}).
// - La formule effective est reportée sur les chantiers de l'entreprise (billingPlan) : les
//   contrôles de quotas existants (Cloud Functions et règles Firestore) s'appliquent tels quels.
// - « Sur devis / BDC » reste hors Stripe.

const { createHmac, timingSafeEqual } = require("node:crypto");
const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const { PAID_PLAN_IDS, PAID_SUBSCRIPTION_STATUSES, PLAN_IDS, planId, subscriptionPlanId } = require("./billingPlans");

const clean = value => String(value ?? "").trim();
const STRIPE_API = "https://api.stripe.com/v1/";
const INTERVALS = Object.freeze(["month", "year"]);
const CHECKOUT_LOCALES = Object.freeze({ fr: "fr", en: "en", pt: "pt", ro: "ro" });
// Pages de l'application où Stripe peut renvoyer (liste fermée) ; « / » par défaut.
const RETURN_PATHS = Object.freeze(["/", "/onboarding"]);
// Statuts d'un abonnement encore en vie : une nouvelle souscription passe alors par le portail client.
const OPEN_SUBSCRIPTION_STATUSES = Object.freeze(["active", "trialing", "past_due", "unpaid", "paused"]);
const HANDLED_EVENTS = Object.freeze([
  "checkout.session.completed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_failed",
]);

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
}

// ---------- Configuration ----------

// prices : { pro: { month, year } } (price ids Stripe). Essentiel est gratuit : aucun prix, aucune
// souscription possible ; une clé essentiel éventuelle est ignorée.
function priceIdFor(prices, plan, interval) {
  return clean(prices?.[plan]?.[interval]) || null;
}

function priceCatalog(prices) {
  const catalog = new Map();
  for (const plan of PAID_PLAN_IDS) {
    for (const interval of INTERVALS) {
      const priceId = priceIdFor(prices, plan, interval);
      if (priceId) catalog.set(priceId, { plan, interval });
    }
  }
  return catalog;
}

// Mode attendu (STRIPE_MODE) : « live » ou « test » par défaut. Une clé de l'autre mode est refusée,
// pour qu'une clé Test ne puisse jamais servir en production (et inversement).
function stripeMode(config) {
  return config?.mode === "live" ? "live" : "test";
}

// Clé secrète (sk_) ou restreinte (rk_) du mode attendu.
function keyMatchesMode(config) {
  const suffix = stripeMode(config) === "live" ? "_live_" : "_test_";
  const key = clean(config?.secretKey);
  return key.startsWith("sk" + suffix) || key.startsWith("rk" + suffix);
}

function isConfigured(config) {
  return keyMatchesMode(config) && priceCatalog(config?.prices).size === PAID_PLAN_IDS.length * INTERVALS.length;
}

function requireConfigured(config) {
  if (!isConfigured(config)) {
    throw fail("failed-precondition", "billing-not-configured", "Le paiement en ligne n'est pas encore configuré.");
  }
}

// Adresse de retour après Stripe : l'origine du navigateur si elle est autorisée, sinon la première autorisée.
function returnPath(requested) {
  const path = clean(requested);
  return RETURN_PATHS.includes(path) ? path : "/";
}

function returnOrigin(config, requested) {
  const allowed = (config?.allowedOrigins || []).map(origin => clean(origin).replace(/\/+$/, "")).filter(Boolean);
  const wanted = clean(requested).replace(/\/+$/, "");
  if (wanted && allowed.includes(wanted)) return wanted;
  if (!allowed.length) throw fail("failed-precondition", "billing-not-configured", "Adresse de l'application non configurée.");
  return allowed[0];
}

// ---------- API REST Stripe ----------

// Encodage application/x-www-form-urlencoded de Stripe : a[b][0][c]=…
function formEncode(params, prefix = "", out = new URLSearchParams()) {
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (item !== null && typeof item === "object") formEncode(item, `${name}[${index}]`, out);
        else out.append(`${name}[${index}]`, String(item));
      });
    } else if (typeof value === "object") {
      formEncode(value, name, out);
    } else {
      out.append(name, String(value));
    }
  }
  return out;
}

async function stripeRequest(config, method, path, params, { idempotencyKey } = {}) {
  const url = new URL(path, STRIPE_API);
  const headers = { Authorization: `Bearer ${config.secretKey}` };
  let body;
  if (params && method === "GET") {
    url.search = formEncode(params).toString();
  } else if (params) {
    body = formEncode(params).toString();
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  }
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const response = await (config.fetch || fetch)(url, { method, headers, body });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Jamais la clé ni les en-têtes dans l'erreur : seulement ce que Stripe renvoie.
    const error = new Error(`Stripe ${method} ${url.pathname} : ${json?.error?.message || response.status}`);
    error.stripe = { status: response.status, type: json?.error?.type, code: json?.error?.code };
    throw error;
  }
  return json;
}

// ---------- Signature du webhook ----------

// En-tête Stripe-Signature : « t=<horodatage>,v1=<hmac>[,v1=…] » ; HMAC-SHA256 de « t.corps_brut ».
function verifyStripeSignature(rawBody, header, secret, { toleranceSeconds = 300, now = Date.now() } = {}) {
  if (!rawBody || !clean(header) || !clean(secret)) return false;
  let timestamp = NaN;
  const signatures = [];
  for (const part of String(header).split(",")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === "t") timestamp = Number(value);
    if (key === "v1" && /^[0-9a-f]+$/i.test(value)) signatures.push(value);
  }
  if (!Number.isFinite(timestamp) || !signatures.length) return false;
  if (Math.abs(now / 1000 - timestamp) > toleranceSeconds) return false;
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), "utf8");
  const expected = createHmac("sha256", secret).update(Buffer.concat([Buffer.from(`${timestamp}.`), body])).digest();
  return signatures.some(signature => {
    const candidate = Buffer.from(signature, "hex");
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  });
}

// ---------- Lecture d'un abonnement ----------

const idOf = value => (typeof value === "string" ? value : clean(value?.id)) || null;

// Selon la version d'API Stripe, la fin de période est sur l'abonnement ou sur ses lignes.
function subscriptionState(subscription, catalog) {
  const item = subscription?.items?.data?.[0];
  const priceId = idOf(item?.price);
  const entry = catalog.get(priceId) || null;
  const periodEnd = Number(subscription?.current_period_end ?? item?.current_period_end);
  return {
    subscriptionId: idOf(subscription),
    customerId: idOf(subscription?.customer),
    status: clean(subscription?.status) || null,
    priceId,
    // Prix inconnu (ex. ancien abonnement Essentiel payant) : aucune formule payante, donc Essentiel.
    plan: entry?.plan || PLAN_IDS.ESSENTIEL,
    interval: entry?.interval || clean(item?.price?.recurring?.interval) || null,
    currentPeriodEnd: Number.isFinite(periodEnd) && periodEnd > 0 ? periodEnd : null,
    cancelAtPeriodEnd: subscription?.cancel_at_period_end === true,
  };
}

function subscriptionIdFromEvent(event) {
  const object = event?.data?.object || {};
  switch (event?.type) {
    case "checkout.session.completed":
      return object.mode === "subscription" ? idOf(object.subscription) : null;
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return idOf(object);
    case "invoice.payment_failed":
      return idOf(object.subscription)
        || idOf(object.parent?.subscription_details?.subscription)
        || idOf(object.lines?.data?.[0]?.parent?.subscription_item_details?.subscription);
    default:
      return null;
  }
}

function companyIdHint(event, subscription) {
  const object = event?.data?.object || {};
  return clean(subscription?.metadata?.companyId)
    || clean(object.metadata?.companyId)
    || clean(object.client_reference_id)
    || null;
}

// ---------- Entreprise et droits ----------

// Gérer l'abonnement : propriétaire de son entreprise, ou compte créateur pas encore rattaché.
// Un administrateur délégué (« tous les chantiers ») n'a pas accès à la facturation.
async function loadBillingUser(db, uid) {
  const user = (await db.collection("users").doc(uid).get()).data();
  if (!user || user.status !== "approved") throw fail("permission-denied", "account-not-approved", "Compte non validé.");
  const companyId = clean(user.companyId);
  if (companyId) {
    if (user.companyRole !== "company_admin") {
      throw fail("permission-denied", "not-company-admin", "Réservé à l'administrateur de l'entreprise.");
    }
    const owner = clean((await db.collection("companies").doc(companyId).get()).data()?.ownerUid);
    if (owner && owner !== uid) {
      throw fail("permission-denied", "not-company-owner", "Réservé au propriétaire de l'entreprise.");
    }
  } else if (!["creator", "enterprise"].includes(user.accountTier) && user.canCreateChantiers !== true) {
    throw fail("permission-denied", "not-company-admin", "Réservé à l'administrateur de l'entreprise.");
  }
  return user;
}

const displayName = user => clean(`${clean(user?.firstName)} ${clean(user?.name)}`) || "Entreprise";

// Crée l'entreprise d'un compte créateur à sa première souscription : il en devient l'administrateur.
// Ses chantiers ne changent pas de périmètre (ils restent « individuels ») ; seul l'abonnement est commun.
async function ensureCompany(db, uid) {
  return db.runTransaction(async tx => {
    const userRef = db.collection("users").doc(uid);
    const user = (await tx.get(userRef)).data() || {};
    const existingId = clean(user.companyId);
    const companyRef = existingId ? db.collection("companies").doc(existingId) : db.collection("companies").doc();
    const snap = existingId ? await tx.get(companyRef) : null;
    if (snap?.exists) return { companyId: companyRef.id, company: snap.data() };

    const company = {
      name: displayName(user),
      scope: "account",
      adminUids: [],
      ownerUid: uid,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: uid,
    };
    tx.create(companyRef, company);
    if (!existingId) tx.update(userRef, { companyId: companyRef.id, companyRole: "company_admin" });
    return { companyId: companyRef.id, company };
  });
}

async function ensureCustomer(db, config, companyId, company, email) {
  if (clean(company.stripeCustomerId)) return company.stripeCustomerId;
  // Clé d'idempotence : deux clics rapprochés ne créent qu'un seul client Stripe.
  const customer = await stripeRequest(config, "POST", "customers", {
    name: clean(company.name) || undefined,
    email: clean(email) || undefined,
    metadata: { companyId, ownerUid: clean(company.ownerUid) || undefined },
  }, { idempotencyKey: `company-customer-${companyId}` });
  await db.collection("companies").doc(companyId).set({ stripeCustomerId: customer.id }, { merge: true });
  return customer.id;
}

// ---------- Callables ----------

async function createCheckoutSession(db, auth, data = {}, config) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  requireConfigured(config);
  const requested = planId(data.plan);
  const plan = PAID_PLAN_IDS.includes(requested) ? requested : null;
  const interval = INTERVALS.includes(clean(data.interval)) ? clean(data.interval) : null;
  const priceId = plan && interval ? priceIdFor(config.prices, plan, interval) : null;
  if (!priceId) throw fail("invalid-argument", "invalid-offer", "Formule inconnue.");

  const user = await loadBillingUser(db, uid);
  const { companyId, company } = await ensureCompany(db, uid);
  if (clean(company.stripeSubscriptionId) && OPEN_SUBSCRIPTION_STATUSES.includes(clean(company.subscriptionStatus))) {
    throw fail("failed-precondition", "subscription-exists", "Un abonnement existe déjà : modifiez-le depuis le portail client.");
  }
  const customerId = await ensureCustomer(db, config, companyId, company, auth.token?.email);
  const origin = returnOrigin(config, data.returnOrigin);
  const locale = CHECKOUT_LOCALES[clean(data.language || user.language)] || "auto";

  const session = await stripeRequest(config, "POST", "checkout/sessions", {
    mode: "subscription",
    customer: customerId,
    client_reference_id: companyId,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: { companyId, plan, interval },
    subscription_data: { metadata: { companyId } },
    billing_address_collection: "required",
    customer_update: { address: "auto", name: "auto" },
    tax_id_collection: { enabled: true },
    locale,
    success_url: `${origin}${returnPath(data.returnPath)}?billing=success`,
    cancel_url: `${origin}${returnPath(data.returnPath)}?billing=cancel`,
  });
  return { url: session.url };
}

async function createPortalSession(db, auth, data = {}, config) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  requireConfigured(config);
  const user = await loadBillingUser(db, uid);
  const companyId = clean(user.companyId);
  const company = companyId ? (await db.collection("companies").doc(companyId).get()).data() : null;
  if (!clean(company?.stripeCustomerId)) {
    throw fail("failed-precondition", "no-billing-account", "Aucun abonnement à gérer pour le moment.");
  }
  const session = await stripeRequest(config, "POST", "billing_portal/sessions", {
    customer: company.stripeCustomerId,
    return_url: `${returnOrigin(config, data.returnOrigin)}/?billing=portal`,
    locale: CHECKOUT_LOCALES[clean(data.language || user.language)] || "auto",
  });
  return { url: session.url };
}

// Tarifs affichés = tarifs facturés : lus chez Stripe (mis en cache quelques minutes par instance).
let offersCache = { key: "", expiresAt: 0, offers: null };
async function getBillingOffers(db, auth, data = {}, config, { now = Date.now() } = {}) {
  if (!clean(auth?.uid)) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  if (!isConfigured(config)) return { configured: false, offers: [] };
  const catalog = priceCatalog(config.prices);
  const key = [...catalog.keys()].join(",");
  if (offersCache.key === key && offersCache.expiresAt > now) return { configured: true, offers: offersCache.offers };
  const offers = await Promise.all([...catalog.entries()].map(async ([priceId, { plan, interval }]) => {
    const price = await stripeRequest(config, "GET", `prices/${encodeURIComponent(priceId)}`);
    return { plan, interval, amount: Number(price.unit_amount), currency: clean(price.currency).toUpperCase() };
  }));
  offersCache = { key, expiresAt: now + 10 * 60 * 1000, offers };
  return { configured: true, offers };
}

// ---------- Webhook ----------

// Chantiers payés par l'entreprise : ceux de son propriétaire, ceux créés par un de ses comptes
// (billingCompanyId) et ceux rattachés à l'entreprise (companyId).
async function companyProjectRefs(tx, db, companyId, company) {
  const queries = [
    db.collection("chantiers").where("billingCompanyId", "==", companyId),
    db.collection("chantiers").where("companyId", "==", companyId),
  ];
  if (clean(company.ownerUid)) queries.push(db.collection("chantiers").where("createdByUid", "==", clean(company.ownerUid)));
  const snapshots = await Promise.all(queries.map(query => tx.get(query)));
  const byId = new Map();
  for (const snapshot of snapshots) for (const document of snapshot.docs) byId.set(document.id, document);
  return [...byId.values()];
}

async function findCompany(tx, db, companyId, customerId) {
  if (companyId) {
    const snap = await tx.get(db.collection("companies").doc(companyId));
    if (snap.exists) return snap;
  }
  if (customerId) {
    const result = await tx.get(db.collection("companies").where("stripeCustomerId", "==", customerId).limit(1));
    if (!result.empty) return result.docs[0];
  }
  return null;
}

// Renvoie « processed », « duplicate », « ignored » ou « unmatched ». Une erreur fait répondre 500 :
// Stripe renverra alors l'événement.
async function processStripeEvent(db, event, config) {
  const eventId = clean(event?.id);
  if (!eventId || !HANDLED_EVENTS.includes(event.type)) return "ignored";
  // Événement de l'autre mode (Test reçu en Live ou l'inverse) : aucune écriture.
  if ((event.livemode === true) !== (stripeMode(config) === "live")) return "ignored";
  const eventRef = db.collection("stripeEvents").doc(eventId);
  if ((await eventRef.get()).exists) return "duplicate";

  const record = extra => ({
    type: event.type,
    stripeCreatedAt: Number(event.created) || null,
    livemode: event.livemode === true,
    processedAt: FieldValue.serverTimestamp(),
    ...extra,
  });

  const subscriptionId = subscriptionIdFromEvent(event);
  if (!subscriptionId) {
    await eventRef.create(record({ outcome: "ignored" })).catch(() => {});
    return "ignored";
  }
  // État à jour chez Stripe plutôt que le contenu de l'événement (événements possiblement désordonnés).
  const subscription = await stripeRequest(config, "GET", `subscriptions/${encodeURIComponent(subscriptionId)}`);
  const state = subscriptionState(subscription, priceCatalog(config.prices));
  const hint = companyIdHint(event, subscription);

  return db.runTransaction(async tx => {
    if ((await tx.get(eventRef)).exists) return "duplicate";
    const companySnap = await findCompany(tx, db, hint, state.customerId);
    const company = companySnap?.data();
    // Un client Stripe ne peut modifier que l'entreprise à laquelle il est déjà lié.
    if (!company || (clean(company.stripeCustomerId) && company.stripeCustomerId !== state.customerId)) {
      tx.create(eventRef, record({ outcome: "unmatched", subscriptionId, customerId: state.customerId }));
      return "unmatched";
    }
    // Fin d'un ancien abonnement alors qu'un autre, payé, est en place : on ne touche à rien.
    const current = clean(company.stripeSubscriptionId);
    if (current && current !== state.subscriptionId
      && PAID_SUBSCRIPTION_STATUSES.includes(clean(company.subscriptionStatus))
      && !PAID_SUBSCRIPTION_STATUSES.includes(state.status)) {
      tx.create(eventRef, record({ outcome: "stale", companyId: companySnap.id, subscriptionId }));
      return "ignored";
    }

    const effectivePlan = subscriptionPlanId(state.plan, state.status);
    const projects = await companyProjectRefs(tx, db, companySnap.id, company);
    tx.set(companySnap.ref, {
      plan: state.plan,
      billingInterval: state.interval,
      subscriptionStatus: state.status,
      effectivePlan,
      stripeCustomerId: state.customerId,
      stripeSubscriptionId: state.subscriptionId,
      stripePriceId: state.priceId,
      currentPeriodEnd: state.currentPeriodEnd ? Timestamp.fromMillis(state.currentPeriodEnd * 1000) : null,
      cancelAtPeriodEnd: state.cancelAtPeriodEnd,
      subscriptionUpdatedAt: FieldValue.serverTimestamp(),
      lastStripeEventId: eventId,
      ...(event.type === "invoice.payment_failed" ? { lastPaymentFailedAt: FieldValue.serverTimestamp() } : {}),
    }, { merge: true });
    for (const project of projects) {
      if (project.data().billingPlan === effectivePlan) continue;
      tx.update(project.ref, {
        billingPlan: effectivePlan,
        billingPlanUpdatedAt: FieldValue.serverTimestamp(),
        billingPlanUpdatedBy: "stripe",
      });
    }
    tx.create(eventRef, record({ outcome: "processed", companyId: companySnap.id, subscriptionId, status: state.status }));
    return "processed";
  });
}

async function handleStripeWebhook(db, request, response, config) {
  if (request.method !== "POST") {
    response.status(405).send("Method Not Allowed");
    return;
  }
  if (!verifyStripeSignature(request.rawBody, request.get("stripe-signature"), config.webhookSecret)) {
    response.status(400).send("Invalid signature");
    return;
  }
  let event;
  try {
    event = JSON.parse(request.rawBody.toString("utf8"));
  } catch {
    response.status(400).send("Invalid payload");
    return;
  }
  try {
    const outcome = await processStripeEvent(db, event, config);
    response.status(200).json({ received: true, outcome });
  } catch (error) {
    console.error("Webhook Stripe : échec du traitement", { eventId: event?.id, type: event?.type, message: error?.message });
    response.status(500).send("Processing failed");
  }
}

module.exports = {
  HANDLED_EVENTS,
  OPEN_SUBSCRIPTION_STATUSES,
  priceIdFor,
  priceCatalog,
  isConfigured,
  keyMatchesMode,
  stripeMode,
  returnOrigin,
  returnPath,
  formEncode,
  stripeRequest,
  verifyStripeSignature,
  subscriptionState,
  subscriptionIdFromEvent,
  createCheckoutSession,
  createPortalSession,
  getBillingOffers,
  processStripeEvent,
  handleStripeWebhook,
};
