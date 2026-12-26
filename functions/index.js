const { getApps, initializeApp } = require("firebase-admin/app");
const { FieldValue, getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const logger = require("firebase-functions/logger");
const { onDocumentCreated, onDocumentUpdated, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { HttpsError, onCall, onRequest } = require("firebase-functions/v2/https");
const { defineSecret, defineString } = require("firebase-functions/params");
const projectAdmin = require("./projectAdmin");
const accountAdmin = require("./accountAdmin");
const { appCheckEnforced, requireCallRate } = require("./callGuard");
const { emailUnconfirmed } = require("./emailConfirmation");
const stripeBilling = require("./stripeBilling");
const onboarding = require("./onboarding");
const companyAdmin = require("./companyAdmin");
const equipmentAdmin = require("./equipmentAdmin");
const equipmentMode = require("./equipmentMode");
const equipmentAssignee = require("./equipmentAssignee");
const chantierDocuments = require("./chantierDocuments");
const archivePurge = require("./archivePurge");
const projectLock = require("./projectLock");
const storageQuota = require("./storageQuota");
const { isClosed } = require("./billingPlans");
const { buildSecurityTalkNotifications } = require("./securityTalkNotifications");
const { personalPushEligible, selectEligibleRecipients, tabPermissions } = require("./notificationRecipients");
const {
  equipmentCreatedIntent, equipmentEventIntents, planCreatedIntent, reclamationCreatedIntent,
  membershipIntent, reclamationTransferIntents, requestCreatedIntent, requestReceivedIntent,
} = require("./businessNotifications");
const { dispatchIntent, loadProjectAudience } = require("./notificationDispatch");
const { pushPresentation } = require("./pushPresentation");
const { reminderConfig, claimReminderPush } = require("./scheduledReminders");
const reminderQueue = require("./reminderQueue");
const { deferPush, runDueDigests } = require("./pushDigest");
const { deliver, pastRetryWindow } = require("./pushDelivery");
const { runSteps } = require("./runSteps");
const { handleClientReport } = require("./clientReports");

if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();
const messaging = getMessaging();
const region = "europe-west9";

// Mutations soumises aux limites de la formule : le serveur est la seule source de vérité.
const callableOptions = { region, enforceAppCheck: appCheckEnforced() };
function adminCallable(handler, options = () => undefined) {
  return onCall(callableOptions, async request => {
    requireCallRate(request);
    return handler(db, request.auth, request.data || {}, await options(request));
  });
}
const authAdmin = () => ({ authAdmin: require("firebase-admin/auth").getAuth() });
// Créateur à l'adresse non confirmée : ni validation de membre, ni abonnement (emailConfirmation.js).
const emailState = async request => ({ emailUnconfirmed: await emailUnconfirmed(request.auth, authAdmin().authAdmin) });
const bucketAdmin = () => ({ bucket: require("firebase-admin/storage").getStorage().bucket() });
exports.createChantier = adminCallable(projectAdmin.createChantier);
exports.updateChantierDetails = adminCallable(projectAdmin.updateChantierDetails);
exports.setChantierArchived = adminCallable(projectAdmin.setChantierArchived);
exports.createProjectTeam = adminCallable(projectAdmin.createProjectTeam);
exports.archiveProjectTeam = adminCallable(projectAdmin.archiveProjectTeam);
exports.updateMemberAssignment = adminCallable(projectAdmin.updateMemberAssignment);
exports.revokeMember = adminCallable(projectAdmin.revokeMember);
exports.updateMemberPermissions = adminCallable(projectAdmin.updateMemberPermissions);
exports.updateMemberProfile = adminCallable(projectAdmin.updateMemberProfile);
exports.approveMember = adminCallable(projectAdmin.approveMember, emailState);
// Refus d'une inscription et suppression de son compte : fiche, coordonnées et compte de connexion ensemble.
exports.rejectAccount = adminCallable(accountAdmin.rejectAccount, authAdmin);
exports.deleteMyAccount = adminCallable(accountAdmin.deleteMyAccount, authAdmin);
// Mot de passe oublié sans accès à sa boîte mail : lien remis au membre par l'administrateur de son chantier.
exports.createPasswordLink = adminCallable(accountAdmin.createPasswordLink, authAdmin);
// Sas d'entrée par code chantier : intérim / mission, politique d'entrée.
exports.assignInterim = adminCallable(projectAdmin.assignInterim);
exports.endMission = adminCallable(projectAdmin.endMission);
exports.promoteToEmployee = adminCallable(projectAdmin.promoteToEmployee);
exports.setChantierEntryPolicy = adminCallable(projectAdmin.setChantierEntryPolicy, emailState);

// Outillage de l'entreprise : transfert entre chantiers et dépôt ; entreprise posée à la création.
exports.transferEquipment = adminCallable(equipmentAdmin.transferEquipment);
// Prêt temporaire à un autre chantier de l'entreprise : la propriété ne change pas, retour confirmé.
exports.lendEquipment = adminCallable(equipmentAdmin.lendEquipment);
exports.returnEquipment = adminCallable(equipmentAdmin.returnEquipment);
// Mode de gestion de l'outillage (par chantier / par personne) : lu à l'ouverture, choisi par l'entreprise.
exports.getEquipmentSetup = adminCallable(equipmentMode.getEquipmentSetup);
exports.setEquipmentMode = adminCallable(equipmentMode.setEquipmentMode);
// Mode « assignee » : outil confié à une personne, gestionnaires du parc de l'entreprise, personnes actives.
exports.assignToHolder = adminCallable(equipmentAssignee.assignToHolder);
exports.setEquipmentManagers = adminCallable(equipmentAssignee.setEquipmentManagers);
exports.listEquipmentHolders = adminCallable(equipmentAssignee.listEquipmentHolders);
// Documents du chantier : partage (avec héritage), archivage et suppression définitive, jamais écrits par le navigateur.
exports.setDocumentShare = adminCallable(chantierDocuments.setDocumentShare);
exports.setDocumentArchived = adminCallable(chantierDocuments.setDocumentArchived);
exports.deleteDocumentItem = adminCallable(chantierDocuments.deleteDocumentItem, bucketAdmin);
// Stockage de la formule : place comptée avant chaque envoi (storage.rules refuse un envoi non réservé).
exports.reserveDocumentUpload = adminCallable(storageQuota.reserveDocumentUpload);
// Changement d'équipe ou fin d'adhésion : équipe recopiée sur les outils détenus (lecture du chef d'équipe).
exports.syncHolderEquipment = onDocumentWritten(
  { document: "chantier_members/{membershipId}", region, retry: true },
  async event => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (before && after && before.status === after.status && (before.teamId || null) === (after.teamId || null)) return;
    if (!before) return;
    const result = await equipmentAssignee.syncHolderEquipment(db, event.params.membershipId);
    if (result.action !== "none") logger.info("Holder equipment", { membershipId: event.params.membershipId, ...result });
  }
);
exports.syncEquipmentCompany = onDocumentCreated(
  { document: "equipment/{equipmentId}", region, retry: true },
  async event => {
    const result = await equipmentAdmin.syncEquipmentCompany(db, event.params.equipmentId);
    if (result.action !== "none") logger.info("Equipment company", { equipmentId: event.params.equipmentId, ...result });
  }
);

// Missions arrivées à échéance (date de fin passée) : closes chaque nuit, historique conservé.
exports.closeExpiredMissions = onSchedule(
  { schedule: "every day 01:00", timeZone: "Europe/Paris", region },
  async () => {
    const result = await projectAdmin.closeExpiredMissions(db);
    if (result.closed) logger.info("Expired missions closed", result);
  }
);

// Réclamations et dossiers de quitus archivés depuis 30 jours : supprimés définitivement (quitus signés conservés).
exports.purgeArchives = onSchedule(
  { schedule: "every day 02:00", timeZone: "Europe/Paris", region, timeoutSeconds: 540 },
  async () => {
    const { getStorage } = require("firebase-admin/storage");
    const result = await archivePurge.purgeArchives(db, { bucket: getStorage().bucket() });
    if (result.reclamations || result.folders) logger.info("Archives purged", result);
  }
);

// Total réel des fichiers par entreprise, après la purge des archives.
exports.recountStorage = onSchedule(
  { schedule: "every day 03:00", timeZone: "Europe/Paris", region, timeoutSeconds: 540 },
  async () => {
    const result = await storageQuota.recountStorage(db, bucketAdmin());
    logger.info("Storage recounted", result);
  }
);

// Retards de paiement dont le délai de grâce est terminé : retour aux limites Essentiel. Puis chantiers en trop dont
// le délai de choix est terminé : lecture seule. L'un ne bloque pas l'autre.
exports.expirePaymentGrace = onSchedule(
  { schedule: "every day 01:15", timeZone: "Europe/Paris", region },
  () => runSteps([
    ["payment-grace", async () => {
      const result = await stripeBilling.expirePaymentGrace(db);
      if (result.expired) logger.info("Payment grace expired", result);
    }],
    ["excess-chantiers", async () => {
      const excess = await projectLock.lockExcessProjects(db);
      if (excess.locked) logger.info("Excess chantiers set to read-only", excess);
    }],
  ], { onError: (step, error) => logger.error("Nightly billing step failed", { step, error }) })
);

// Demande par code (création ou changement de statut d'une adhésion) : demande d'accès dans le vivier
// de l'entreprise, intérim d'office si le chantier l'a activé. Idempotent : relit l'état courant.
exports.syncMembershipRequest = onDocumentWritten(
  { document: "chantier_members/{membershipId}", region, retry: true },
  async event => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!after || (before && before.status === after.status)) return;
    const result = await projectAdmin.syncMembershipRequest(db, event.params.membershipId);
    if (result.action !== "none") logger.info("Membership request", { membershipId: event.params.membershipId, ...result });
    // Acceptée d'office ou refusée à l'instant : l'administrateur n'a rien à décider, il n'est pas alerté.
    if (after.status === "pending" && !["pending", "pool-request"].includes(result.action)) return;
    await dispatchIntents([membershipIntent(before, after, event.id, event.time)], "Membership", { membershipId: event.params.membershipId });
  }
);

// Nom corrigé dans le profil : recopié sur les adhésions. Aucune lecture pour les autres modifications du profil.
exports.syncMemberName = onDocumentUpdated(
  { document: "users/{uid}", region, retry: true },
  async event => {
    const result = await accountAdmin.syncMemberName(db, event.params.uid, event.data?.before.data(), event.data?.after.data());
    if (result.updated) logger.info("Member name", { uid: event.params.uid, ...result });
  }
);

// Chantier fermé ou rouvert : état recopié sur ses adhésions, lu par storage.rules (projectLock.js).
exports.syncClosedChantier = onDocumentUpdated(
  { document: "chantiers/{projectCode}", region, retry: true },
  async event => {
    if (isClosed(event.data?.before.data()) === isClosed(event.data?.after.data())) return;
    const result = await projectLock.syncClosedChantier(db, event.params.projectCode);
    logger.info("Chantier closed state", { projectCode: event.params.projectCode, ...result });
  }
);

// Accueil d'un compte créateur (/onboarding) et vue Entreprise (/entreprise).
exports.startOnboarding = adminCallable(onboarding.startOnboarding);
exports.listCompanyChantiers = adminCallable(companyAdmin.listCompanyChantiers);
exports.ensureCompanyAccess = adminCallable(companyAdmin.ensureCompanyAccess);
exports.setChantierAdmins = adminCallable(companyAdmin.setChantierAdmins);
exports.updateCompanyProfile = adminCallable(companyAdmin.updateCompanyProfile);
exports.chooseActiveChantiers = adminCallable(companyAdmin.chooseActiveChantiers);

// ---------- Abonnements Stripe (entreprise) ----------
// Secrets (Secret Manager, jamais dans le code ni côté navigateur) :
//   firebase functions:secrets:set STRIPE_SECRET_KEY      (clé secrète sk_test_… / sk_live_…)
//   firebase functions:secrets:set STRIPE_WEBHOOK_SECRET  (whsec_… du point de terminaison webhook)
// Paramètres non secrets : functions/.env.batirplus (price ids Équipe, Pro et Entreprise, origines autorisées pour le retour).
const stripeSecretKey = defineSecret("STRIPE_SECRET_KEY");
const stripeWebhookSecret = defineSecret("STRIPE_WEBHOOK_SECRET");
const stripeParams = {
  equipeMonth: defineString("STRIPE_PRICE_EQUIPE_MONTHLY", { default: "" }),
  equipeYear: defineString("STRIPE_PRICE_EQUIPE_YEARLY", { default: "" }),
  entrepriseMonth: defineString("STRIPE_PRICE_ENTREPRISE_MONTHLY", { default: "" }),
  entrepriseYear: defineString("STRIPE_PRICE_ENTREPRISE_YEARLY", { default: "" }),
  proMonth: defineString("STRIPE_PRICE_PRO_MONTHLY", { default: "" }),
  proYear: defineString("STRIPE_PRICE_PRO_YEARLY", { default: "" }),
  allowedOrigins: defineString("APP_ALLOWED_ORIGINS", { default: "" }),
  // « live » en production réelle : la clé doit alors être sk_live_… ou rk_live_…, sinon le paiement reste fermé.
  mode: defineString("STRIPE_MODE", { default: "test" }),
};

function stripeConfig({ withWebhookSecret = false } = {}) {
  const config = {
    mode: stripeParams.mode.value(),
    secretKey: stripeSecretKey.value(),
    ...(withWebhookSecret ? { webhookSecret: stripeWebhookSecret.value() } : {}),
    prices: {
      equipe: { month: stripeParams.equipeMonth.value(), year: stripeParams.equipeYear.value() },
      entreprise: { month: stripeParams.entrepriseMonth.value(), year: stripeParams.entrepriseYear.value() },
      pro: { month: stripeParams.proMonth.value(), year: stripeParams.proYear.value() },
    },
    allowedOrigins: stripeParams.allowedOrigins.value().split(",").map(origin => origin.trim()).filter(Boolean),
  };
  if (config.secretKey && !stripeBilling.keyMatchesMode(config)) {
    logger.error("Stripe : la clé secrète ne correspond pas à STRIPE_MODE, paiement fermé", { mode: stripeBilling.stripeMode(config) });
  }
  return config;
}

function billingCallable(handler, options = () => undefined) {
  return onCall({ ...callableOptions, secrets: [stripeSecretKey] }, async request => {
    requireCallRate(request);
    try {
      return await handler(db, request.auth, request.data || {}, stripeConfig(), await options(request));
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      logger.error("Stripe : échec de l'appel", { message: error?.message, stripe: error?.stripe });
      throw new HttpsError("unavailable", "Service de paiement indisponible.", { reason: "billing-unavailable" });
    }
  });
}
exports.createCheckoutSession = billingCallable(stripeBilling.createCheckoutSession, emailState);
exports.createPortalSession = billingCallable(stripeBilling.createPortalSession);
exports.getBillingOffers = billingCallable(stripeBilling.getBillingOffers);
// Erreurs du navigateur et alertes CSP. Instances limitées : une avalanche de rapports ne coûte rien.
exports.clientReport = onRequest(
  { region, maxInstances: 1, concurrency: 40, memory: "256MiB", timeoutSeconds: 10 },
  (request, response) => handleClientReport(request, response, logger),
);
exports.stripeWebhook = onRequest(
  { region, secrets: [stripeSecretKey, stripeWebhookSecret] },
  (request, response) => stripeBilling.handleStripeWebhook(db, request, response, stripeConfig({ withWebhookSecret: true })),
);

// Notifications métier créées côté serveur : le client n'écrit plus jamais de notification.
async function dispatchIntents(intents, label, context) {
  const valid = intents.filter(Boolean);
  if (valid.length === 0) return;
  const audiences = new Map();
  for (const intent of valid) {
    if (!audiences.has(intent.projectCode)) audiences.set(intent.projectCode, await loadProjectAudience(db, intent.projectCode));
    const result = await dispatchIntent(db, intent, audiences.get(intent.projectCode));
    logger.info(`${label} notifications`, { ...context, kind: intent.kind, ...result });
  }
}

exports.notifyPlanCreated = onDocumentCreated(
  { document: "plans/{planId}", region, retry: true },
  async event => dispatchIntents(
    [planCreatedIntent(event.data?.data(), event.params.planId, event.time)], "Plan", { planId: event.params.planId }
  )
);

exports.notifyRequestCreated = onDocumentCreated(
  { document: "requests/{requestId}", region, retry: true },
  async event => dispatchIntents(
    [requestCreatedIntent(event.data?.data(), event.params.requestId, event.time)], "Request", { requestId: event.params.requestId }
  )
);

exports.notifyRequestReceived = onDocumentUpdated(
  { document: "requests/{requestId}", region, retry: true },
  async event => dispatchIntents(
    [requestReceivedIntent(event.data?.before.data(), event.data?.after.data(), event.params.requestId, event.time)],
    "Request received", { requestId: event.params.requestId }
  )
);

exports.notifyReclamationCreated = onDocumentCreated(
  { document: "reclamations/{reclamationId}", region, retry: true },
  async event => dispatchIntents(
    [reclamationCreatedIntent(event.data?.data(), event.params.reclamationId, event.time)],
    "Reclamation", { reclamationId: event.params.reclamationId }
  )
);

exports.notifyReclamationTransfer = onDocumentUpdated(
  { document: "reclamations/{reclamationId}", region, retry: true },
  async event => dispatchIntents(
    reclamationTransferIntents(
      event.data?.before.data(), event.data?.after.data(), event.params.reclamationId, event.id, event.time
    ),
    "Reclamation transfer", { reclamationId: event.params.reclamationId }
  )
);

exports.notifyEquipmentCreated = onDocumentCreated(
  { document: "equipment/{toolId}", region, retry: true },
  async event => dispatchIntents(
    [equipmentCreatedIntent(event.data?.data(), event.params.toolId, event.time)], "Tool", { toolId: event.params.toolId }
  )
);

exports.notifyEquipmentEvents = onDocumentUpdated(
  { document: "equipment/{toolId}", region, retry: true },
  async event => dispatchIntents(
    equipmentEventIntents(event.data?.before.data(), event.data?.after.data(), event.params.toolId),
    "Tool event", { toolId: event.params.toolId }
  )
);

function chunks(items, size) {
  const result = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

async function getDocumentsInChunks(references, size = 100) {
  const snapshots = [];
  for (const referenceChunk of chunks(references, size)) {
    snapshots.push(...await db.getAll(...referenceChunk));
  }
  return snapshots;
}

// Destinataires d'un push : ceux qui le reçoivent maintenant, et ceux qui sont au repos (pushDigest.js).
async function getEligibleRecipients(
  projectCode,
  project,
  tabName,
  targetUserId,
  eventTime,
  targetUserUid,
  targetTeamId,
  scopeType
) {
  if (!Object.prototype.hasOwnProperty.call(tabPermissions, tabName)) return { recipients: [], resting: [] };

  const membershipSnapshot = await db.collection("chantier_members").where("projectCode", "==", projectCode).get();
  const memberships = membershipSnapshot.docs.filter(document => {
    const membership = document.data();
    const userUid = membership.userUid;
    return membership.projectCode === projectCode
      && membership.status === "approved"
      && typeof userUid === "string"
      && userUid.length > 0
      && document.id === `${userUid}_${projectCode}`;
  });
  if (memberships.length === 0) return { recipients: [], resting: [] };

  const userSnapshots = await getDocumentsInChunks(
    memberships.map(membership => db.doc(`users/${membership.data().userUid}`))
  );
  const usersByUid = new Map(
    userSnapshots
      .filter(snapshot => snapshot.exists)
      .map(snapshot => [snapshot.id, snapshot.data()])
  );
  const input = {
    projectCode,
    project,
    tabName, targetUserId, targetUserUid, targetTeamId, scopeType, eventTime, usersByUid,
    memberships: memberships.map(document => ({ ...document.data(), firestoreId: document.id })),
  };
  return { recipients: selectEligibleRecipients(input), resting: selectEligibleRecipients({ ...input, resting: true }) };
}

async function getPersonalRecipient(projectCode, project, tabName, uid, eventTime) {
  const [membershipSnapshot, userSnapshot] = await Promise.all([
    db.doc(`chantier_members/${uid}_${projectCode}`).get(),
    db.doc(`users/${uid}`).get(),
  ]);
  const input = {
    projectCode, tabName, uid, eventTime,
    workSchedule: project?.workSchedule,
    membership: membershipSnapshot.exists ? membershipSnapshot.data() : null,
    user: userSnapshot.exists ? userSnapshot.data() : null,
  };
  return {
    recipients: personalPushEligible(input) ? [uid] : [],
    resting: personalPushEligible({ ...input, resting: true }) ? [uid] : [],
  };
}

// Appareils enregistrés de ces personnes.
async function loadPushTokens(uids) {
  const snapshots = [];
  for (const uidChunk of chunks(uids, 30)) {
    snapshots.push(...(await db.collection("fcmTokens").where("userId", "in", uidChunk).get()).docs);
  }
  return snapshots
    .map(document => ({ reference: document.ref, userId: document.data().userId, token: document.data().token }))
    .filter(record => uids.includes(record.userId) && typeof record.token === "string" && record.token.length > 0);
}

const pushUrl = (tabName, projectCode) => `/?pushTab=${encodeURIComponent(tabName)}&projectCode=${encodeURIComponent(projectCode)}`;

exports.createSecurityTalkNotifications = onDocumentCreated(
  {
    document: "chantiers/{projectCode}/securityTalks/{talkId}",
    region,
    retry: true, // identifiants fixes : un document déjà créé n'est jamais recréé
  },
  async event => {
    const talk = event.data?.data();
    const { projectCode, talkId } = event.params;
    if (!talk
      || talk.projectCode !== projectCode
      || typeof talk.authorUid !== "string"
      || typeof talk.title !== "string"
      || !["all", "team"].includes(talk.shareScope)) {
      logger.warn("Invalid security talk; notifications skipped", { projectCode, talkId });
      return;
    }

    if (talk.shareScope === "team") {
      if (typeof talk.teamId !== "string" || !talk.teamId) {
        logger.warn("Team security talk has no team ID", { projectCode, talkId });
        return;
      }
      const teamSnapshot = await db.doc(`chantier_teams/${talk.teamId}`).get();
      const team = teamSnapshot.data();
      if (!teamSnapshot.exists || team.projectCode !== projectCode || team.status !== "active") {
        logger.warn("Team security talk references an inactive or foreign team", {
          projectCode,
          talkId,
          teamId: talk.teamId,
        });
        return;
      }
    } else if (talk.teamId != null) {
      logger.warn("Project-wide security talk unexpectedly references a team", { projectCode, talkId });
      return;
    }

    const membershipSnapshot = await db.collection("chantier_members")
      .where("projectCode", "==", projectCode)
      .where("status", "==", "approved")
      .get();
    const memberships = membershipSnapshot.docs.map(document => ({
      ...document.data(),
      firestoreId: document.id,
    }));
    const canonicalMemberships = memberships.filter(membership =>
      typeof membership.userUid === "string"
      && membership.firestoreId === `${membership.userUid}_${projectCode}`
    );
    const userSnapshots = await getDocumentsInChunks(
      canonicalMemberships.map(membership => db.doc(`users/${membership.userUid}`))
    );
    const usersByUid = new Map(
      userSnapshots
        .filter(snapshot => snapshot.exists)
        .map(snapshot => [snapshot.id, snapshot.data()])
    );
    const notifications = buildSecurityTalkNotifications({
      projectCode,
      talkId,
      talk,
      memberships,
      usersByUid,
      createdAt: event.time || new Date().toISOString(),
    });

    if (notifications.length === 0) {
      logger.info("No eligible security talk notification recipients", { projectCode, talkId });
      return;
    }

    for (const notificationChunk of chunks(notifications, 450)) {
      const references = notificationChunk.map(notification =>
        db.collection("notifications").doc(notification.documentId)
      );
      const existing = await getDocumentsInChunks(references);
      const batch = db.batch();
      notificationChunk.forEach((notification, index) => {
        if (!existing[index].exists) {
          batch.create(references[index], notification.data);
        }
      });
      if (existing.some(snapshot => !snapshot.exists)) {
        await batch.commit();
      }
    }

    logger.info("Security talk notifications created", {
      projectCode,
      talkId,
      recipientCount: notifications.length,
    });
  }
);

const warnDelivery = (text, error) => logger.warn(text, { error });

// Rappels : chaque écriture d'un planning ou d'un rendez-vous tient la file à jour, la minute ne lit que les échéances.
const syncReminderOn = (kind, document) => onDocumentWritten({ document, region, retry: true }, event => reminderQueue.syncReminder(
  db, kind, event.params.sourceId, event.data?.before?.data(), event.data?.after?.data(), { leadMinutes: reminderConfig().leadMinutes }
));
exports.syncPlanReminder = syncReminderOn("plan", "plans/{sourceId}");
exports.syncReclamationReminder = syncReminderOn("reclamation", "reclamations/{sourceId}");

exports.sendScheduledReminders = onSchedule(
  { schedule: "* * * * *", timeZone: "Europe/Paris", region },
  async () => {
    const { enabled, leadMinutes } = reminderConfig();
    if (!enabled) return;
    const result = await reminderQueue.runDueReminders(db, {
      leadMinutes, onError: (path, error) => logger.error("Unable to queue scheduled reminder", { path, error }),
    });
    if (result.due || result.filled) logger.info("Scheduled reminder run completed", result);
    if (result.failures) throw new Error(`Failed to queue reminders for ${result.failures} documents`);
  }
);

// Push gardés pendant le mode repos : un résumé par personne à la reprise du chantier. Une lecture si la file est vide.
exports.sendDeferredPushes = onSchedule(
  { schedule: "*/5 * * * *", timeZone: "Europe/Paris", region },
  async () => {
    const send = async ({ uid, projectCode, tabName, notificationId, title, body, language, headers }) => {
      const records = await loadPushTokens([uid]);
      if (!records.length) return;
      await deliver(messaging, records, {
        data: { notificationId, projectCode, tabName, title, body, language, url: pushUrl(tabName, projectCode) },
        webpush: { headers },
      }, { onWarn: warnDelivery });
    };
    const result = await runDueDigests(db, {
      send, onError: (id, error) => logger.error("Unable to send deferred push", { id, error }),
    });
    if (result.due) logger.info("Deferred push run completed", result);
  }
);

// Relancé en cas de panne tant qu'aucun appareil n'a rien reçu (pushDelivery.js), pendant une demi-heure au plus.
exports.sendNotificationPush = onDocumentCreated(
  {
    document: "notifications/{notificationId}",
    region,
    retry: true,
  },
  async event => {
    if (pastRetryWindow(event.time)) {
      logger.warn("Push abandoned after repeated failures", { notificationId: event.params.notificationId });
      return;
    }
    let notification = event.data?.data();
    if (!notification || typeof notification.projectCode !== "string") return;

    const projectCode = notification.projectCode.trim();
    const tabName = notification.tabName;
    if (!projectCode || !Object.prototype.hasOwnProperty.call(tabPermissions, tabName)) return;

    // Le chantier sert à l'horaire (mode repos) puis au nom affiché dans le push.
    const projectSnapshot = await db.doc(`chantiers/${projectCode}`).get();
    const project = projectSnapshot.exists ? projectSnapshot.data() : null;
    // Chantier archivé : plus aucune alerte.
    if (isClosed(project)) return;
    const { recipients, resting } = typeof notification.targetUserUid === "string" && notification.targetUserUid
      ? await getPersonalRecipient(projectCode, project, tabName, notification.targetUserUid, event.time)
      : await getEligibleRecipients(
        projectCode,
        project,
        tabName,
        notification.targetUserId,
        event.time,
        notification.targetUserUid,
        notification.teamId,
        notification.scopeType
      );
    // Au repos : l'alerte attend la reprise. Un rappel aussi, sauf si l'heure de la tâche serait alors passée.
    if (resting.length) {
      const withDevice = new Set((await loadPushTokens(resting)).map(record => record.userId));
      const deferred = await deferPush(db, {
        notificationId: event.params.notificationId, projectCode, project,
        uids: resting.filter(uid => withDevice.has(uid)), instant: new Date(event.time || Date.now()),
        until: notification.scheduledReminder === true
          ? new Date(Date.parse(notification.createdAt) + (Number(notification.reminderLeadMinutes) || 0) * 60000) : null,
      });
      if (deferred) logger.info("Push deferred until work resumes", { notificationId: event.params.notificationId, deferred });
    }
    if (recipients.length === 0) {
      logger.info("No eligible push recipients", { notificationId: event.params.notificationId });
      return;
    }

    const tokenRecords = await loadPushTokens(recipients);
    if (tokenRecords.length === 0) {
      logger.info("Eligible recipients have no registered push tokens", {
        notificationId: event.params.notificationId,
      });
      return;
    }

    if (notification.scheduledReminder === true) {
      const claimed = await claimReminderPush({
        db, notificationRef: event.data.ref, now: new Date(), claimedAt: FieldValue.serverTimestamp(),
      });
      if (!claimed) {
        logger.info("Scheduled reminder already attempted, expired, cancelled or changed", {
          notificationId: event.params.notificationId,
        });
        return;
      }
      notification = { ...notification, ...claimed };
    }

    const { title, body, language, headers } = pushPresentation({
      notification,
      projectName: project?.name ?? null,
    });
    const data = {
      notificationId: event.params.notificationId,
      projectCode,
      tabName,
      title,
      body,
      language,
      url: pushUrl(tabName, projectCode),
    };

    const { sent, failed } = await deliver(messaging, tokenRecords, { data, webpush: { headers } }, { onWarn: warnDelivery });
    logger[failed ? "warn" : "info"]("Notification push processed", {
      notificationId: event.params.notificationId, successCount: sent, failureCount: failed,
    });
  }
);
