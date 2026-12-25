// Vue Entreprise : chantiers de l'entreprise, accès au tableau de bord de chacun et délégation
// d'administrateurs. Réservé aux administrateurs de l'entreprise (users.companyRole « company_admin »).
//
// - Un administrateur nommé sur 1 ou plusieurs chantiers reçoit une adhésion chantierRole « admin »
//   (grantedVia « delegation ») sur chacun.
// - « Tous les chantiers » = rôle company_admin de l'entreprise (propriétaire seulement) : il vaut aussi
//   pour les chantiers créés ensuite ; ses adhésions d'accès portent grantedVia « company ».
// - Le propriétaire et le créateur d'un chantier ne peuvent jamais perdre leurs droits.

const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const { LIMIT_REASONS, PLAN_IDS, accountLimit, accountPlanId, companyPlanId, countsTowardQuota, isArchived, isFullPlan, isReadOnly, PLAN_LIMITS, projectPlanId } = require("./billingPlans");
const { checkAccounts, countsAsAccount } = require("./accountQuota");
const { STORED_KEYS, identityChanges, identityLocked, parseCompanyProfile } = require("./companyProfile");
const { ensureCompany } = require("./stripeBilling");
const { accessPreset } = require("./memberAccess");
const { scopeProjectDocs } = require("./companyScope");
const { applyCompanyPlan } = require("./projectLock");
const { companyStorage } = require("./storageQuota");

const clean = value => String(value ?? "").trim();
const MAX_USERS = 20;
const MAX_PROJECTS = 50;
const MAX_LISTED = 200;
const ACTIONS = Object.freeze(["grant", "revoke"]);

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
}

function requireUid(auth) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  return uid;
}

const fullName = user => clean(`${clean(user?.firstName)} ${clean(user?.name)}`) || clean(user?.userName);
const membershipId = (uid, code) => `${uid}_${code}`;
const isAdminMembership = member => member?.status === "approved"
  && (member.chantierRole === "admin" || member.terrainRole === "direction_chantier");

// Lecture (get) seulement : utilisable dans une transaction (tx) ou hors transaction (db).
const reader = (db, tx) => ref => (tx ? tx.get(ref) : ref.get());

// ---------- Créateurs de chantier ----------
// Vue Entreprise réservée aux comptes créateurs (accountTier creator / enterprise ou canCreateChantiers)
// ayant créé au moins un chantier. Chantier créé : createdByUid ou createdBy = uid. Repli pour les
// anciens chantiers sans champ créateur (avant le 30/11, parfois sans document) : adhésion
// d'administrateur validée du compte créateur. Un compagnon, un intérimaire, un conducteur ou un
// administrateur délégué sans chantier créé n'y a jamais accès.

const CREATOR_TIERS = Object.freeze(["creator", "enterprise"]);
const isCreatorAccount = user => CREATOR_TIERS.includes(clean(user?.accountTier)) || user?.canCreateChantiers === true;
const hasCreatorField = project => Boolean(clean(project?.createdByUid) || clean(project?.createdBy));

// Anciens chantiers sans champ créateur dont uid est administrateur validé : { code, project | null }.
async function legacyAdminChantiers(db, uid, tx = null) {
  const read = reader(db, tx);
  const memberships = await read(db.collection("chantier_members")
    .where("userUid", "==", uid).where("status", "==", "approved").where("chantierRole", "==", "admin").limit(MAX_LISTED));
  const codes = [...new Set(memberships.docs.map(document => clean(document.data().projectCode).toUpperCase()).filter(Boolean))];
  const snapshots = await Promise.all(codes.map(code => read(db.collection("chantiers").doc(code))));
  return codes
    .map((code, index) => ({ code, project: snapshots[index].exists ? snapshots[index].data() : null }))
    .filter(item => !hasCreatorField(item.project));
}

async function hasCreatedChantier(db, uid, tx = null) {
  const read = reader(db, tx);
  const created = await Promise.all(["createdByUid", "createdBy"].map(field => read(db.collection("chantiers").where(field, "==", uid).limit(1))));
  if (created.some(snapshot => !snapshot.empty)) return true;
  return (await legacyAdminChantiers(db, uid, tx)).length > 0;
}

async function isChantierCreator(db, uid, user, tx = null) {
  return user?.status === "approved" && isCreatorAccount(user) && hasCreatedChantier(db, uid, tx);
}

// `requireCreator` : fonctions de la Vue Entreprise (liste, ouverture, délégation). Le profil de
// l'entreprise (updateCompanyProfile) reste ouvert à tout administrateur de l'entreprise.
async function loadCompanyAdmin(db, uid, tx = null, { requireCreator = false } = {}) {
  const read = reader(db, tx);
  const user = (await read(db.collection("users").doc(uid))).data();
  const companyId = clean(user?.companyId);
  if (!user || user.status !== "approved" || !companyId || user.companyRole !== "company_admin") {
    throw fail("permission-denied", "not-company-admin", "Réservé à l'administrateur de l'entreprise.");
  }
  if (requireCreator && !(await isChantierCreator(db, uid, user, tx))) {
    throw fail("permission-denied", "creator-required", "Réservé aux comptes créateurs de chantier.");
  }
  const companyRef = db.collection("companies").doc(companyId);
  const company = (await read(companyRef)).data();
  if (!company) throw fail("not-found", "company-not-found", "Entreprise introuvable.");
  return { user, companyId, companyRef, company, isOwner: clean(company.ownerUid) === uid };
}

// Repli : ancien compte créateur sans entreprise (ni accueil ni abonnement). On lui crée son entreprise
// « account » comme à la première souscription (ensureCompany), ses chantiers ne changent pas.
async function ensureCreatorCompany(db, uid) {
  const user = (await db.collection("users").doc(uid).get()).data();
  if (!user || clean(user.companyId)) return;
  if (!(await isChantierCreator(db, uid, user))) return;
  await ensureCompany(db, uid);
}

// Chantiers de l'entreprise : rattachés (companyId), payés par elle (billingCompanyId) ou créés par
// son propriétaire. Même périmètre que le report de formule du webhook Stripe.
async function companyProjects(db, companyId, company, tx = null) {
  const read = reader(db, tx);
  const queries = [
    db.collection("chantiers").where("companyId", "==", companyId),
    db.collection("chantiers").where("billingCompanyId", "==", companyId),
  ];
  const ownerUid = clean(company.ownerUid);
  if (ownerUid) {
    queries.push(db.collection("chantiers").where("createdByUid", "==", ownerUid));
    queries.push(db.collection("chantiers").where("createdBy", "==", ownerUid));
  }
  const [snapshots, legacy] = await Promise.all([
    Promise.all(queries.map(query => read(query.limit(MAX_LISTED)))),
    ownerUid ? legacyAdminChantiers(db, ownerUid, tx) : [],
  ]);
  const byCode = new Map();
  // Cloisonnement strict : un chantier rattaché ou facturé à une autre entreprise n'en fait jamais
  // partie, même s'il a été créé par le propriétaire de celle-ci.
  const foreign = project => [project.companyId, project.billingCompanyId].some(value => clean(value) && clean(value) !== companyId);
  for (const snapshot of snapshots) {
    for (const document of snapshot.docs) {
      const project = document.data();
      if (!foreign(project)) byCode.set(document.id, { ...project, code: document.id });
    }
  }
  // Anciens chantiers du propriétaire sans champ créateur (seulement ceux qui ont un document).
  for (const { code, project } of legacy) {
    if (project && !foreign(project) && !byCode.has(code)) byCode.set(code, { ...project, code });
  }
  return [...byCode.values()];
}

// Délégation d'administrateurs réservée à Pro et Entreprise : même forme que les refus de limite (details.reason).
function delegationError(plan) {
  return fail("failed-precondition", LIMIT_REASONS.DELEGATION, "La délégation d'administrateurs est incluse dans la formule Pro.", { plan });
}

const protectedUids = (company, project) => new Set([clean(company.ownerUid), clean(project?.createdByUid)].filter(Boolean));

// ---------- Chantiers gardés actifs après la fin d'un abonnement ----------

// État affiché dans l'onglet Entreprise ; null quand la formule couvre tous les chantiers non archivés.
function projectChoice(company, projects) {
  const plan = companyPlanId(company);
  const limit = plan ? PLAN_LIMITS[plan].maxActiveProjects : null;
  const current = projects.filter(project => !isArchived(project));
  const lockAt = company.projectsLockAt?.toMillis?.() || null;
  const readOnly = current.filter(isReadOnly).length;
  if (limit == null || (!readOnly && (!lockAt || current.length <= limit))) return null;
  const kept = (Array.isArray(company.keptProjectCodes) ? company.keptProjectCodes : []).filter(code => current.some(project => project.code === code));
  return { limit, lockAt, kept, readOnly };
}

// { codes } : chantiers à garder actifs, dans la limite de la formule. Avant l'échéance, le choix est seulement
// enregistré ; ensuite, il s'applique tout de suite (les autres passent en lecture seule). Rien n'est supprimé.
async function chooseActiveChantiers(db, auth, data = {}, { now = Date.now() } = {}) {
  const uid = requireUid(auth);
  const codes = [...new Set((Array.isArray(data.codes) ? data.codes : []).map(code => clean(code).toUpperCase()).filter(Boolean))];
  return db.runTransaction(async tx => {
    const { companyId, companyRef, company } = await loadCompanyAdmin(db, uid, tx, { requireCreator: true });
    const plan = companyPlanId(company, now);
    const limit = plan ? PLAN_LIMITS[plan].maxActiveProjects : null;
    if (limit == null) throw fail("failed-precondition", "no-choice-needed", "Aucun chantier à choisir.");
    if (!codes.length || codes.length > limit) throw fail("invalid-argument", "invalid-choice", "Choix invalide.", { limit });
    const documents = await scopeProjectDocs(tx, db, { companyId, company });
    const available = new Set(documents.filter(document => !isArchived(document.data())).map(document => document.id));
    if (codes.some(code => !available.has(code))) throw fail("failed-precondition", "not-company-project", "Chantier hors de l'entreprise.");
    const pending = (company.projectsLockAt?.toMillis?.() || 0) > now;
    const { fields } = applyCompanyPlan(tx, documents, { ...company, keptProjectCodes: codes }, plan, {
      now, immediate: !pending && documents.some(document => isReadOnly(document.data())), updatedBy: uid,
    });
    tx.update(companyRef, { ...fields, keptProjectCodes: codes, keptProjectsUpdatedAt: FieldValue.serverTimestamp(), keptProjectsUpdatedBy: uid });
    return { codes, applied: !pending };
  });
}

// ---------- Liste ----------

// Mission (intérim, sous-traitance…) : type et date de fin ; null pour un salarié.
function missionOf(member) {
  const type = clean(member?.assignmentType);
  if (!type || type === "permanent") return null;
  return { type, endAt: clean(member.endAt) || null };
}

// Accès d'un compte validé sur un chantier : rôles utiles à la vue Comptes (lecture seule).
function memberAccess(code, member) {
  return {
    code,
    admin: member.chantierRole === "admin",
    conductor: member.terrainRole === "direction_chantier",
    teamLead: member.terrainRole === "chef_equipe",
    dispatcher: member.canDispatchReclamations === true,
    toolManager: member.canManageEquipment === true,
    mission: missionOf(member),
  };
}

// Vivier de l'entreprise (salarié validé) : rôle et statut, sans les autres champs.
function staffOf(company, personUid) {
  const entry = company?.staff?.[personUid];
  if (!entry) return null;
  return { role: clean(entry.role) || "employee", status: clean(entry.status) || "active" };
}

async function listCompanyChantiers(db, auth) {
  const uid = requireUid(auth);
  await ensureCreatorCompany(db, uid);
  const { companyId, company, isOwner } = await loadCompanyAdmin(db, uid, null, { requireCreator: true });
  const projects = await companyProjects(db, companyId, company);
  const membersWith = status => Promise.all(projects.map(project => db.collection("chantier_members")
    .where("projectCode", "==", project.code).where("status", "==", status).get()));
  const [memberSnaps, pendingSnaps] = await Promise.all([membersWith("approved"), membersWith("pending")]);

  // people : comptes validés (seuls candidats à la délégation) et leurs accès par chantier ;
  // pendingRequests : demandes d'accès en attente, à part (jamais proposées à la délégation).
  const people = new Map();
  const addPerson = (personUid, name, access = null) => {
    if (!personUid) return;
    const current = people.get(personUid) || { uid: personUid, name: "", access: [] };
    if (!current.name && name) current.name = name;
    if (access) current.access.push(access);
    people.set(personUid, current);
  };
  const pendingRequests = [];
  const chantiers = projects.map((project, index) => {
    const members = memberSnaps[index].docs.map(document => document.data());
    const pending = pendingSnaps[index].docs.map(document => document.data());
    const guarded = protectedUids(company, project);
    members.forEach(member => addPerson(clean(member.userUid), fullName(member), memberAccess(project.code, member)));
    pending.forEach(member => {
      const personUid = clean(member.userUid);
      if (!personUid) return;
      pendingRequests.push({
        uid: personUid, name: fullName(member), code: project.code,
        requestedAt: clean(member.requestedAt) || null, mission: missionOf(member),
      });
    });
    const admins = members.filter(isAdminMembership).map(member => ({
      uid: clean(member.userUid),
      name: fullName(member),
      via: member.grantedVia === "company" ? "company" : member.grantedVia === "delegation" ? "delegation" : "member",
      locked: guarded.has(clean(member.userUid)),
    }));
    return {
      code: project.code,
      name: clean(project.name) || project.code,
      city: clean(project.city),
      projectType: clean(project.projectType),
      status: isArchived(project) ? "archived" : isReadOnly(project) ? "readonly" : "active",
      billingPlan: projectPlanId(project),
      attached: project.mode === "company" || clean(project.companyId) === companyId,
      createdAt: clean(project.createdAt),
      plannedStartDate: clean(project.plannedStartDate),
      plannedEndDate: clean(project.plannedEndDate),
      memberCount: members.length,
      pendingCount: pending.length,
      admins,
      hasAccess: members.some(member => clean(member.userUid) === uid),
    };
  }).sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, "fr") : a.status === "active" ? -1 : 1));

  const companyAdmins = new Set([clean(company.ownerUid), ...(Array.isArray(company.adminUids) ? company.adminUids : [])].filter(Boolean));
  // Comptes de la formule : mêmes règles que checkAccounts, à partir des adhésions déjà lues.
  const accountUids = new Set(companyAdmins);
  projects.forEach((project, index) => {
    if (!countsTowardQuota(project)) return;
    memberSnaps[index].docs.map(document => document.data()).filter(countsAsAccount)
      .forEach(member => { if (clean(member.userUid)) accountUids.add(clean(member.userUid)); });
  });
  const accountsPlan = companyPlanId(company) || accountPlanId(projects) || PLAN_IDS.ESSENTIEL;
  // Noms des administrateurs « tous chantiers » absents des chantiers.
  const missing = [...companyAdmins].filter(personUid => !people.get(personUid)?.name);
  const missingSnaps = await Promise.all(missing.map(personUid => db.collection("users").doc(personUid).get()));
  missingSnaps.forEach(snapshot => addPerson(snapshot.id, fullName(snapshot.data())));

  return {
    company: {
      id: companyId,
      name: clean(company.name),
      scope: clean(company.scope) || "account",
      plan: companyPlanId(company) || "essentiel",
      subscriptionStatus: clean(company.subscriptionStatus) || null,
      ownerUid: clean(company.ownerUid),
    },
    me: { uid, isOwner },
    accounts: { used: accountUids.size, limit: accountLimit(accountsPlan, company) },
    storage: await companyStorage(db, companyId, company, accountsPlan),
    projectChoice: projectChoice(company, projects),
    chantiers,
    people: [...people.values()]
      .map(person => ({
        ...person,
        companyAdmin: companyAdmins.has(person.uid),
        owner: person.uid === clean(company.ownerUid),
        staff: staffOf(company, person.uid),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr")),
    pendingRequests: pendingRequests
      .sort((a, b) => clean(b.requestedAt).localeCompare(clean(a.requestedAt)) || a.name.localeCompare(b.name, "fr"))
      .slice(0, MAX_LISTED),
  };
}

// ---------- Accès au tableau de bord d'un chantier ----------

function adminMembershipData(person, personUid, projectCode, grantedVia, byUid, now) {
  return {
    userUid: personUid,
    userIdNum: person.userIdNum || person.id || "",
    userName: fullName(person),
    firstName: clean(person.firstName),
    name: clean(person.name),
    projectCode,
    chantierRole: "admin",
    // Rôle terrain neutre, autorisé dans toutes les formules ; les droits viennent de chantierRole.
    terrainRole: "intervenant",
    specialty: clean(person.specialty).toLowerCase() || "intervenant",
    status: "approved",
    approvedAt: now,
    approvedBy: byUid,
    joinedAt: now,
    grantedVia,
  };
}

// Donne (ou rend) à l'administrateur de l'entreprise une adhésion d'administrateur sur un chantier de
// l'entreprise : son tableau de bord reste ainsi isolé par chantier, sans règle Firestore nouvelle.
async function ensureCompanyAccess(db, auth, data = {}) {
  const uid = requireUid(auth);
  const projectCode = clean(data.projectCode).toUpperCase();
  if (!/^[A-Z0-9_-]{3,40}$/.test(projectCode)) throw fail("invalid-argument", "invalid-project", "Code chantier invalide.");

  return db.runTransaction(async tx => {
    const { user, companyId, company } = await loadCompanyAdmin(db, uid, tx, { requireCreator: true });
    const projects = await companyProjects(db, companyId, company, tx);
    if (!projects.some(project => project.code === projectCode)) {
      throw fail("permission-denied", "not-company-project", "Ce chantier n'appartient pas à l'entreprise.");
    }
    const memberRef = db.collection("chantier_members").doc(membershipId(uid, projectCode));
    const member = (await tx.get(memberRef)).data();
    if (member?.status === "approved" && member.chantierRole === "admin") return { projectCode, created: false };
    // Ajouter un administrateur à un chantier Essentiel (1 administrateur) : réservé à Pro.
    const project = projects.find(item => item.code === projectCode);
    if (!isFullPlan(projectPlanId(project)) && clean(project.createdByUid) !== uid) throw delegationError(projectPlanId(project));
    const now = new Date().toISOString();
    if (member) {
      tx.update(memberRef, {
        status: "approved", chantierRole: "admin", approvedAt: now, approvedBy: uid,
        ...(member.status === "approved" ? {} : { grantedVia: "company" }),
      });
    } else {
      tx.create(memberRef, adminMembershipData(user, uid, projectCode, "company", uid, now));
    }
    return { projectCode, created: !member };
  });
}

// ---------- Délégation ----------

function parseDelegation(data = {}) {
  const userUids = [...new Set((Array.isArray(data.userUids) ? data.userUids : []).map(clean).filter(Boolean))];
  const action = clean(data.action);
  const all = data.target === "all";
  const projectCodes = all ? [] : [...new Set((Array.isArray(data.target?.projectCodes) ? data.target.projectCodes : [])
    .map(code => clean(code).toUpperCase()).filter(Boolean))];
  if (!ACTIONS.includes(action) || !userUids.length || userUids.length > MAX_USERS
    || (!all && (!projectCodes.length || projectCodes.length > MAX_PROJECTS))) {
    throw fail("invalid-argument", "invalid-delegation", "Délégation invalide.");
  }
  return { userUids, action, all, projectCodes };
}

// data : { userUids: [uid], target: "all" | { projectCodes: [code] }, action: "grant" | "revoke" }.
async function setChantierAdmins(db, auth, data = {}) {
  const uid = requireUid(auth);
  const { userUids, action, all, projectCodes } = parseDelegation(data);

  return db.runTransaction(async tx => {
    const { companyId, companyRef, company, isOwner } = await loadCompanyAdmin(db, uid, tx, { requireCreator: true });
    if (all && !isOwner) throw fail("permission-denied", "owner-required", "Réservé au propriétaire de l'entreprise.");
    const projects = await companyProjects(db, companyId, company, tx);
    const byCode = new Map(projects.map(project => [project.code, project]));
    const targets = all ? projects : projectCodes.map(code => byCode.get(code));
    if (targets.some(project => !project)) {
      throw fail("permission-denied", "not-company-project", "Ce chantier n'appartient pas à l'entreprise.");
    }
    // Nommer : réservé à Pro (« Tous » : abonnement Pro de l'entreprise ; sinon chaque chantier visé en Pro).
    // Retirer reste toujours possible, par exemple après un retour en Essentiel.
    if (action === "grant") {
      if (all && !isFullPlan(companyPlanId(company))) throw delegationError(companyPlanId(company) || PLAN_IDS.ESSENTIEL);
      const limited = targets.find(project => !isFullPlan(projectPlanId(project)));
      if (limited) throw delegationError(projectPlanId(limited));
    }

    // Personnes connues de l'entreprise : membres approuvés d'un de ses chantiers ou déjà rattachées.
    const userSnaps = await Promise.all(userUids.map(personUid => tx.get(db.collection("users").doc(personUid))));
    const known = await Promise.all(userUids.map(personUid => tx.get(db.collection("chantier_members")
      .where("userUid", "==", personUid).where("status", "==", "approved"))));
    const people = userUids.map((personUid, index) => ({
      uid: personUid,
      ref: userSnaps[index].ref,
      data: userSnaps[index].data(),
      inCompany: clean(userSnaps[index].data()?.companyId) === companyId
        || known[index].docs.some(document => byCode.has(clean(document.data().projectCode))),
    }));
    for (const person of people) {
      if (!person.data || person.data.status !== "approved" || !person.inCompany) {
        throw fail("failed-precondition", "not-company-member", "Cette personne ne fait pas partie de l'entreprise.", { uid: person.uid });
      }
      if (action === "revoke" && person.uid === clean(company.ownerUid)) {
        throw fail("failed-precondition", "cannot-revoke-owner", "Le propriétaire garde ses droits.");
      }
      if (all && action === "grant" && clean(person.data.companyId) && clean(person.data.companyId) !== companyId) {
        throw fail("failed-precondition", "other-company", "Cette personne administre déjà une autre entreprise.", { uid: person.uid });
      }
    }

    // Un administrateur occupe un compte : nommer un intérimaire ou un externe ne contourne pas le plafond.
    const counted = action === "grant" ? targets.find(countsTowardQuota) : null;
    if (counted) {
      const check = await checkAccounts(tx, db, { project: counted, projectCode: counted.code, uids: userUids });
      if (check.exceeded) {
        throw fail("failed-precondition", LIMIT_REASONS.ACCOUNTS, "Limite de la formule atteinte.", { plan: projectPlanId(counted), limit: check.limit });
      }
    }

    const memberKeys = targets.flatMap(project => people.map(person => [project, person]));
    const memberSnaps = await Promise.all(memberKeys.map(([project, person]) =>
      tx.get(db.collection("chantier_members").doc(membershipId(person.uid, project.code)))));
    // Administrateurs restants par chantier (au moins un, toujours).
    const adminCounts = action === "revoke"
      ? await Promise.all(targets.map(project => tx.get(db.collection("chantier_members")
        .where("projectCode", "==", project.code).where("status", "==", "approved"))))
      : [];

    const now = new Date().toISOString();
    let changed = 0;
    // Personnes dont le rôle « administrateur de tous les chantiers » change vraiment (« Tous ») :
    // le message ne doit pas annoncer « 0 accès » quand la nomination tient à ce rôle seul.
    const adminUidSet = new Set((Array.isArray(company.adminUids) ? company.adminUids : []).map(clean));
    const isCompanyAdmin = person => adminUidSet.has(person.uid)
      || (clean(person.data.companyId) === companyId && person.data.companyRole === "company_admin");
    const companyAdmins = all
      ? people.filter(person => (action === "grant" ? !isCompanyAdmin(person) : isCompanyAdmin(person))).length
      : 0;
    if (action === "grant") {
      memberKeys.forEach(([project, person], index) => {
        const snap = memberSnaps[index];
        const member = snap.data();
        if (member?.status === "approved" && member.chantierRole === "admin") return;
        const via = all ? "company" : "delegation";
        if (member) {
          tx.update(snap.ref, { status: "approved", chantierRole: "admin", approvedAt: now, approvedBy: uid, grantedVia: via });
        } else {
          tx.create(snap.ref, adminMembershipData(person.data, person.uid, project.code, via, uid, now));
        }
        changed += 1;
      });
      if (all) {
        people.forEach(person => tx.update(person.ref, { companyId, companyRole: "company_admin" }));
        tx.update(companyRef, { adminUids: FieldValue.arrayUnion(...people.map(person => person.uid)) });
      }
      return { action, all, changed, companyAdmins };
    }

    const revoked = new Set();
    memberKeys.forEach(([project, person], index) => {
      const snap = memberSnaps[index];
      const member = snap.data();
      if (!isAdminMembership(member)) return;
      if (protectedUids(company, project).has(person.uid)) {
        if (all) return; // Retrait global : le créateur d'un chantier y reste administrateur.
        throw fail("failed-precondition", "cannot-revoke-owner", "Le créateur du chantier garde ses droits.", { projectCode: project.code });
      }
      // Retrait global : seules les adhésions venues du rôle company_admin sont retirées ; celles
      // nommées chantier par chantier restent (à retirer explicitement).
      if (all && member.grantedVia !== "company") return;
      const update = all
        ? { status: "revoked", chantierRole: "member", removedAt: now, removedBy: uid, grantedVia: FieldValue.delete() }
        : { chantierRole: "member", grantedVia: FieldValue.delete() };
      if (member.terrainRole === "direction_chantier") update.terrainRole = "compagnon";
      // Redevenu simple membre : droits de son rôle, jamais ceux (complets) d'un compte créateur.
      if (!all) Object.assign(update, accessPreset(update.terrainRole || member.terrainRole));
      tx.update(snap.ref, update);
      revoked.add(snap.id);
      changed += 1;
    });
    targets.forEach((project, index) => {
      const remaining = adminCounts[index].docs.filter(document => isAdminMembership(document.data()) && !revoked.has(document.id));
      if (!remaining.length) throw fail("failed-precondition", "last-admin", "Un chantier garde toujours un administrateur.", { projectCode: project.code });
    });
    if (all) {
      people.forEach(person => {
        if (clean(person.data.companyId) === companyId) {
          tx.update(person.ref, { companyId: FieldValue.delete(), companyRole: FieldValue.delete() });
        }
      });
      tx.update(companyRef, { adminUids: FieldValue.arrayRemove(...people.map(person => person.uid)) });
    }
    return { action, all, changed, companyAdmins };
  });
}

// ---------- Profil de l'entreprise ----------

// Profil (nom, contact, adresse, SIRET, logo) : modifiable par un administrateur de l'entreprise, en
// Essentiel comme en Pro ; nom et SIRET verrouillés après l'accueil (déverrouillage explicite). Une seule écriture ; l'abonnement et le périmètre ne sont jamais touchés.
async function updateCompanyProfile(db, auth, data = {}) {
  const uid = requireUid(auth);
  const { values, errors } = parseCompanyProfile(data);
  if (errors.length) throw fail("invalid-argument", "invalid-profile", "Profil invalide.", { errors });
  return db.runTransaction(async tx => {
    const { companyId, companyRef, company } = await loadCompanyAdmin(db, uid, tx);
    if (identityLocked(company) && identityChanges(company, values).length && data.unlockIdentity !== true) {
      throw fail("failed-precondition", "identity-locked", "Identité de l'entreprise verrouillée.", { fields: identityChanges(company, values) });
    }
    const update = Object.fromEntries(Object.entries(STORED_KEYS).map(([field, key]) => [key, values[field] || FieldValue.delete()]));
    tx.update(companyRef, {
      ...update,
      name: values.name,
      // Identité corrigée après déverrouillage : la raison sociale suit le nom (reprise des anciens comptes).
      ...(data.unlockIdentity === true && identityChanges(company, values).includes("name") ? { legalName: values.name } : {}),
      profileUpdatedAt: FieldValue.serverTimestamp(),
      profileUpdatedBy: uid,
    });
    return { companyId };
  });
}

module.exports = {
  chooseActiveChantiers,
  updateCompanyProfile,
  companyProjects,
  listCompanyChantiers,
  ensureCompanyAccess,
  setChantierAdmins,
  parseDelegation,
};
