// Mutations sensibles d'un chantier, exécutées côté serveur dans une transaction :
// création de chantier, archivage, création / archivage d'équipe, rôle et équipe d'un membre.
// Les quotas de la formule (Essentiel / Pro) sont vérifiés ici ; les règles Firestore
// interdisent les mêmes écritures directes depuis le navigateur quand elles pourraient les contourner.

const { randomInt } = require("node:crypto");
const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const {
  ALL_TERRAIN_ROLES, LIMIT_REASONS, PLAN_IDS, accountPlanId, allowedTerrainRoles, companyPlanId, countsTowardQuota, exceeds,
  isArchived, isLegacyProject, projectPlanId,
} = require("./billingPlans");
const { OPTIONAL_PUBLIC_FIELDS, PRIVATE_FIELDS, PUBLIC_FIELDS, parseChantierDetails, parseFirstTeam } = require("./chantierDetails");
const { isValidWorkSchedule } = require("./workSchedule");

const clean = value => String(value ?? "").trim();
const lower = value => clean(value).toLowerCase();
const upper = value => clean(value).toUpperCase();
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function fail(code, reason, message, details = {}) {
  return new HttpsError(code, message, { reason, ...details });
}

function requireUid(auth) {
  const uid = clean(auth?.uid);
  if (!uid) throw fail("unauthenticated", "unauthenticated", "Connexion requise.");
  return uid;
}

function requireProjectCode(value) {
  const code = upper(value);
  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) throw fail("invalid-argument", "invalid-project", "Code chantier invalide.");
  return code;
}

function limitError(reason, plan, limit) {
  return fail("failed-precondition", reason, "Limite de la formule atteinte.", { plan, limit });
}

// Même périmètre d'administration que isProjectAdmin dans firestore.rules.
function canAdministerProject({ uid, user, membership, project }) {
  if (!user || user.status !== "approved") return false;
  if (!membership || membership.userUid !== uid || membership.status !== "approved") return false;
  if (membership.chantierRole === "admin" || membership.terrainRole === "direction_chantier") return true;
  const companyId = project.companyId;
  const isCompany = project.mode === "company" || (project.mode !== "individual" && typeof companyId === "string" && companyId);
  if (!isCompany) return project.ownerId === uid || project.createdByUid === uid;
  if (user.companyId !== companyId) return false;
  if (user.companyRole === "company_admin") return true;
  const conductorIds = Array.isArray(project.conductorIds) ? project.conductorIds : [];
  return user.companyRole === "conducteur_travaux" && (
    project.ownerId === uid || project.createdByUid === uid || project.conductorId === uid
    || conductorIds.includes(uid) || membership.chantierRole === "conducteur_travaux"
  );
}

async function loadAdminContext(tx, db, uid, projectCode) {
  const [projectSnap, userSnap, membershipSnap] = await Promise.all([
    tx.get(db.collection("chantiers").doc(projectCode)),
    tx.get(db.collection("users").doc(uid)),
    tx.get(db.collection("chantier_members").doc(`${uid}_${projectCode}`)),
  ]);
  if (!projectSnap.exists) throw fail("not-found", "project-not-found", "Chantier introuvable.");
  const context = {
    uid, projectCode, projectRef: projectSnap.ref, project: projectSnap.data(),
    user: userSnap.data() || null, membership: membershipSnap.data() || null,
  };
  if (!canAdministerProject(context)) throw fail("permission-denied", "not-project-admin", "Action réservée à l'administrateur du chantier.");
  return context;
}

function requireActiveProject(project) {
  if (isArchived(project)) throw fail("failed-precondition", "project-archived", "Ce chantier est archivé.");
}

async function ownedProjects(tx, db, ownerUid) {
  const snapshot = await tx.get(db.collection("chantiers").where("createdByUid", "==", ownerUid));
  return snapshot.docs.map(document => ({ ...document.data(), code: document.id }));
}

// Formule d'un compte pour les quotas de chantiers : l'abonnement Stripe de son entreprise s'il en a
// déjà eu un (sans abonnement actif : Essentiel), sinon la règle d'avant Stripe (formule de ses chantiers).
// Lecture seulement : à appeler avant toute écriture de la transaction.
async function accountPlan(tx, db, user, owned, company = undefined) {
  const companyId = clean(user?.companyId);
  if (companyId) {
    const data = company === undefined ? (await tx.get(db.collection("companies").doc(companyId))).data() : company;
    const plan = companyPlanId(data);
    if (plan) return plan;
  }
  return accountPlanId(owned) || PLAN_IDS.ESSENTIEL;
}

// Administrateurs « tous chantiers » d'une entreprise (propriétaire + délégués), hors `uid`.
function companyAdminUids(company, uid) {
  const ids = [clean(company?.ownerUid), ...(Array.isArray(company?.adminUids) ? company.adminUids : []).map(clean)];
  return [...new Set(ids.filter(id => id && id !== uid))];
}

// Chefs d'équipe du chantier : adhésions approuvées, hors administrateur.
async function teamLeadIds(tx, db, projectCode) {
  const snapshot = await tx.get(db.collection("chantier_members")
    .where("projectCode", "==", projectCode).where("terrainRole", "==", "chef_equipe"));
  return snapshot.docs
    .filter(document => document.data().status === "approved" && document.data().chantierRole !== "admin")
    .map(document => document.id);
}

function detailsError(errors) {
  return fail("invalid-argument", "invalid-details", "Informations du chantier invalides.", { errors });
}

// Champs renseignés seulement (création) : un champ vide n'est pas écrit.
function filledFields(values, keys) {
  return Object.fromEntries(keys.filter(key => values[key]).map(key => [key, values[key]]));
}

function randomCode() {
  let suffix = "";
  for (let index = 0; index < 6; index += 1) suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `CHT-${suffix}`;
}

// ---------- Création de chantier ----------

async function createChantier(db, auth, data = {}, { generateCode = randomCode } = {}) {
  const uid = requireUid(auth);
  const { values: details, errors } = parseChantierDetails(data);
  // Ancien champ libre « Précision », encore accepté pour les clients non rechargés.
  const detail = clean(data.detail);
  if (detail.length > 500) errors.push("detail:tooLong");
  const firstTeam = parseFirstTeam(data.firstTeam);
  if (firstTeam) errors.push(...firstTeam.errors);
  const hasSchedule = data.workSchedule != null;
  if (hasSchedule && !isValidWorkSchedule(data.workSchedule)) errors.push("workSchedule:invalid");
  if (errors.length) throw detailsError(errors);
  const name = details.name;

  return db.runTransaction(async tx => {
    const userSnap = await tx.get(db.collection("users").doc(uid));
    const user = userSnap.data();
    if (!user || user.status !== "approved") throw fail("permission-denied", "account-not-approved", "Compte non validé.");
    const canCreate = ["creator", "enterprise"].includes(user.accountTier) || auth.token?.canCreateChantiers === true;
    if (!canCreate) throw fail("permission-denied", "creator-required", "Ce compte ne peut pas créer de chantier.");

    const owned = await ownedProjects(tx, db, uid);
    const companyId = clean(user.companyId);
    const company = companyId ? (await tx.get(db.collection("companies").doc(companyId))).data() || null : null;
    // Entreprise (parcours Entreprise) : le chantier lui est rattaché et ses administrateurs y ont accès.
    const attachToCompany = Boolean(company) && company.scope === "company" && user.companyRole === "company_admin";
    // Compte sans chantier ni abonnement : Essentiel, jamais Pro par défaut ; les chantiers historiques
    // (sans billingPlan) ne rendent pas le compte Pro et ne comptent pas dans le quota.
    const plan = await accountPlan(tx, db, user, owned, company);
    // Administrateurs « tous chantiers » ajoutés au nouveau chantier : délégation réservée à Pro.
    const otherAdmins = attachToCompany && plan === PLAN_IDS.PRO ? companyAdminUids(company, uid) : [];
    const otherAdminSnaps = await Promise.all(otherAdmins.map(adminUid => tx.get(db.collection("users").doc(adminUid))));
    const active = owned.filter(countsTowardQuota).length;
    const check = exceeds(plan, "maxActiveProjects", active);
    if (check.exceeded) throw limitError(LIMIT_REASONS.PROJECTS, plan, check.limit);

    let code = "";
    for (let attempt = 0; attempt < 5 && !code; attempt += 1) {
      const candidate = generateCode();
      if (!(await tx.get(db.collection("chantiers").doc(candidate))).exists) code = candidate;
    }
    if (!code) throw fail("aborted", "code-collision", "Réessayez.");

    const requestedRole = lower(data.terrainRole);
    const terrainRole = allowedTerrainRoles(plan).includes(requestedRole) ? requestedRole : "chef_equipe";
    if (firstTeam) {
      // Chantier neuf : aucune équipe encore, le quota se vérifie quand même avec la règle commune.
      const teamCheck = exceeds(plan, "maxActiveTeamsPerProject", 0);
      if (teamCheck.exceeded) throw limitError(LIMIT_REASONS.TEAMS, plan, teamCheck.limit);
    }

    const now = new Date().toISOString();
    tx.create(db.collection("chantiers").doc(code), {
      code, name, createdBy: uid, createdByUid: uid, createdAt: now, status: "active", billingPlan: plan,
      // Entreprise qui paie l'abonnement : le webhook Stripe y reporte la formule. Ne change pas le
      // périmètre d'administration du chantier (companyId, lui, le ferait).
      ...(companyId ? { billingCompanyId: companyId } : {}),
      ...(attachToCompany ? { mode: "company", companyId } : {}),
      ...(detail ? { detail } : {}),
      ...filledFields(details, PUBLIC_FIELDS),
      ...(hasSchedule ? { workSchedule: data.workSchedule, workScheduleUpdatedAt: FieldValue.serverTimestamp(), workScheduleUpdatedBy: uid } : {}),
    });
    const privateFields = filledFields(details, PRIVATE_FIELDS);
    if (Object.keys(privateFields).length) {
      tx.create(db.collection("chantier_private").doc(code), {
        projectCode: code, ...privateFields, updatedAt: now, updatedBy: uid,
      });
    }
    let teamId = null;
    if (firstTeam) {
      const teamRef = db.collection("chantier_teams").doc();
      teamId = teamRef.id;
      tx.create(teamRef, {
        projectCode: code, name: firstTeam.values.name, createdByUid: uid, status: "active", createdAt: now, updatedAt: now,
        ...(firstTeam.values.specialty ? { specialty: firstTeam.values.specialty } : {}),
      });
    }
    tx.create(db.collection("chantier_members").doc(`${uid}_${code}`), {
      userUid: uid,
      userIdNum: user.userIdNum || user.id || "",
      userName: clean(`${clean(user.firstName)} ${clean(user.name)}`),
      firstName: clean(user.firstName),
      name: clean(user.name),
      projectCode: code,
      chantierRole: "admin",
      terrainRole,
      specialty: lower(user.specialty) || "intervenant",
      status: "approved",
      approvedAt: now,
      joinedAt: now,
    });
    otherAdminSnaps.forEach(snapshot => {
      const admin = snapshot.data();
      if (!admin || admin.status !== "approved" || clean(admin.companyId) !== companyId || admin.companyRole !== "company_admin") return;
      tx.create(db.collection("chantier_members").doc(`${snapshot.id}_${code}`), {
        userUid: snapshot.id,
        userIdNum: admin.userIdNum || admin.id || "",
        userName: clean(`${clean(admin.firstName)} ${clean(admin.name)}`),
        firstName: clean(admin.firstName),
        name: clean(admin.name),
        projectCode: code,
        chantierRole: "admin",
        terrainRole: "intervenant",
        specialty: lower(admin.specialty) || "intervenant",
        status: "approved",
        approvedAt: now,
        approvedBy: uid,
        joinedAt: now,
        grantedVia: "company",
      });
    });
    return { code, billingPlan: plan, teamId };
  });
}

// ---------- Informations du chantier (administrateur) ----------

// Remplace l'ensemble des informations : un champ vide est effacé.
async function updateChantierDetails(db, auth, data = {}) {
  const uid = requireUid(auth);
  const projectCode = requireProjectCode(data.projectCode);
  const { values, errors } = parseChantierDetails(data);
  if (errors.length) throw detailsError(errors);

  return db.runTransaction(async tx => {
    const { project, projectRef } = await loadAdminContext(tx, db, uid, projectCode);
    requireActiveProject(project);
    const setOrDelete = keys => Object.fromEntries(keys.map(key => [key, values[key] || FieldValue.delete()]));
    // Champs facultatifs (nom d'export, notes) : modifiés seulement s'ils sont envoyés, pour qu'un
    // ancien formulaire ne les efface pas.
    const sentOptional = OPTIONAL_PUBLIC_FIELDS.filter(key => Object.prototype.hasOwnProperty.call(data, key));
    tx.update(projectRef, {
      name: values.name,
      ...setOrDelete(PUBLIC_FIELDS),
      ...setOrDelete(sentOptional),
      detailsUpdatedAt: FieldValue.serverTimestamp(),
      detailsUpdatedBy: uid,
    });
    tx.set(db.collection("chantier_private").doc(projectCode), {
      projectCode,
      ...setOrDelete(PRIVATE_FIELDS),
      updatedAt: new Date().toISOString(),
      updatedBy: uid,
    }, { merge: true });
    return { projectCode };
  });
}

// ---------- Archivage / désarchivage ----------

async function setChantierArchived(db, auth, data = {}) {
  const uid = requireUid(auth);
  const projectCode = requireProjectCode(data.projectCode);
  const archived = data.archived === true;

  return db.runTransaction(async tx => {
    const { project, projectRef } = await loadAdminContext(tx, db, uid, projectCode);
    if (isArchived(project) === archived) return { projectCode, status: project.status || "active" };

    // Chantier historique (sans billingPlan) : hors quota, il se réactive librement.
    if (!archived && !isLegacyProject(project)) {
      // Le quota se calcule sur le compte propriétaire du chantier (chantiers historiques exclus).
      const owner = clean(project.createdByUid);
      const owned = await ownedProjects(tx, db, owner);
      const ownerUser = owner ? (await tx.get(db.collection("users").doc(owner))).data() : null;
      const plan = await accountPlan(tx, db, ownerUser, owned);
      const otherActive = owned.filter(item => item.code !== projectCode && countsTowardQuota(item)).length;
      const check = exceeds(plan, "maxActiveProjects", otherActive);
      if (check.exceeded) throw limitError(LIMIT_REASONS.PROJECTS, plan, check.limit);
    }

    tx.update(projectRef, archived
      ? { status: "archived", archivedAt: FieldValue.serverTimestamp(), archivedBy: uid }
      : { status: "active", unarchivedAt: FieldValue.serverTimestamp(), unarchivedBy: uid });
    return { projectCode, status: archived ? "archived" : "active" };
  });
}

// ---------- Équipes ----------

async function createProjectTeam(db, auth, data = {}) {
  const uid = requireUid(auth);
  const projectCode = requireProjectCode(data.projectCode);
  const name = clean(data.name);
  const specialty = clean(data.specialty);
  const zone = clean(data.zone);
  const leadId = clean(data.leadMembershipId);
  const memberIds = [...new Set([...(Array.isArray(data.memberIds) ? data.memberIds : []), leadId].map(clean).filter(Boolean))];
  if (!name || name.length > 80 || specialty.length > 80 || zone.length > 100 || memberIds.length > 100) {
    throw fail("invalid-argument", "invalid-team", "Équipe invalide.");
  }

  return db.runTransaction(async tx => {
    const { project } = await loadAdminContext(tx, db, uid, projectCode);
    requireActiveProject(project);
    const plan = projectPlanId(project);

    const activeTeams = await tx.get(db.collection("chantier_teams")
      .where("projectCode", "==", projectCode).where("status", "==", "active"));
    const teamCheck = exceeds(plan, "maxActiveTeamsPerProject", activeTeams.size);
    if (teamCheck.exceeded) throw limitError(LIMIT_REASONS.TEAMS, plan, teamCheck.limit);

    const memberSnaps = await Promise.all(memberIds.map(id => tx.get(db.collection("chantier_members").doc(id))));
    const members = memberSnaps.map(snapshot => ({ id: snapshot.id, data: snapshot.data() }));
    if (members.some(({ id, data: member }) => !member
      || id !== `${member.userUid}_${projectCode}`
      || member.projectCode !== projectCode
      || member.status !== "approved"
      || member.chantierRole === "admin")) {
      throw fail("failed-precondition", "member-list-changed", "La liste des membres a changé.");
    }

    // Les chefs rattachés à la nouvelle équipe sans en être le chef redeviennent compagnons.
    const demoted = new Set(members.filter(({ id, data: member }) => id !== leadId && member.terrainRole === "chef_equipe").map(({ id }) => id));
    if (leadId) {
      const leads = (await teamLeadIds(tx, db, projectCode)).filter(id => !demoted.has(id) && id !== leadId);
      const leadCheck = exceeds(plan, "maxTeamLeadsPerProject", leads.length);
      if (leadCheck.exceeded) throw limitError(LIMIT_REASONS.TEAM_LEADS, plan, leadCheck.limit);
    }

    const now = new Date().toISOString();
    const teamRef = db.collection("chantier_teams").doc();
    tx.create(teamRef, {
      projectCode, name, createdByUid: uid, status: "active", createdAt: now, updatedAt: now,
      ...(specialty ? { specialty } : {}),
      ...(zone ? { zone } : {}),
    });
    members.forEach(({ id, data: member }) => {
      tx.update(db.collection("chantier_members").doc(id), {
        teamId: teamRef.id,
        terrainRole: id === leadId ? "chef_equipe" : demoted.has(id) ? "compagnon" : (member.terrainRole || "compagnon"),
      });
    });
    return { teamId: teamRef.id };
  });
}

async function archiveProjectTeam(db, auth, data = {}) {
  const uid = requireUid(auth);
  const teamId = clean(data.teamId);
  if (!teamId) throw fail("invalid-argument", "invalid-team", "Équipe invalide.");

  return db.runTransaction(async tx => {
    const teamRef = db.collection("chantier_teams").doc(teamId);
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists) throw fail("not-found", "team-not-found", "Équipe introuvable.");
    const team = teamSnap.data();
    const projectCode = requireProjectCode(team.projectCode);
    const { project } = await loadAdminContext(tx, db, uid, projectCode);
    requireActiveProject(project);
    if (team.status === "archived") return { teamId, status: "archived" };

    // Les membres sont détachés ; le chef de cette équipe redevient compagnon.
    const members = await tx.get(db.collection("chantier_members")
      .where("projectCode", "==", projectCode).where("teamId", "==", teamId));
    members.docs.forEach(document => {
      tx.update(document.ref, {
        teamId: null,
        ...(document.data().terrainRole === "chef_equipe" ? { terrainRole: "compagnon" } : {}),
      });
    });
    tx.update(teamRef, { status: "archived", updatedAt: new Date().toISOString(), archivedBy: uid });
    return { teamId, status: "archived", detachedMembers: members.size };
  });
}

// ---------- Validation d'une demande d'accès ----------
//
// Seul chemin pour passer une adhésion « pending » à « approved » (les règles Firestore l'interdisent
// depuis le navigateur) : la place est comptée ici, dans la transaction.
// - compte déjà validé qui rejoint un autre chantier : { membershipId } ;
// - nouveau compte (profil « pending ») : { membershipId, profile } — rôle et droits du profil,
//   mêmes contrôles que la règle accountApprovalIsPaired de firestore.rules.

const PROFILE_PERMISSIONS = Object.freeze([
  "canViewPlanning", "canViewRequests", "canViewReclamations", "canViewWorkers",
  "canViewTools", "canViewPointage", "canAddReclamation", "canAddRequest",
]);
const NOTIFICATION_TABS = Object.freeze(["planning", "requests", "reclamations", "workers", "tools", "pointage", "security"]);

function parseApprovalProfile(input, user) {
  const source = input && typeof input === "object" ? input : null;
  const role = typeof source?.role === "string" ? source.role.trim() : "";
  const invalid = () => fail("invalid-argument", "invalid-profile", "Profil invalide.");
  if (!source || !role || lower(role) === "admin") throw invalid();
  const updates = { role };
  for (const key of PROFILE_PERMISSIONS) {
    if (typeof source[key] !== "boolean") throw invalid();
    updates[key] = source[key];
  }
  // Droit de faire des demandes : seulement s'il était déjà accordé au profil.
  if (updates.canAddRequest && user.canAddRequest !== true) throw invalid();
  const tabs = source.notifTabs ?? {};
  if (!tabs || typeof tabs !== "object" || Array.isArray(tabs)
    || Object.entries(tabs).some(([key, value]) => !NOTIFICATION_TABS.includes(key) || typeof value !== "boolean")) {
    throw invalid();
  }
  updates.notifTabs = tabs;
  return updates;
}

// Membres approuvés du chantier, hors administrateur (chef d'équipe compris).
async function approvedMemberIds(tx, db, projectCode) {
  const snapshot = await tx.get(db.collection("chantier_members").where("projectCode", "==", projectCode));
  return snapshot.docs
    .filter(document => document.data().status === "approved" && document.data().chantierRole !== "admin")
    .map(document => document.id);
}

async function approveMember(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = requireUid(auth);
  const membershipId = clean(data.membershipId);
  if (!membershipId) throw fail("invalid-argument", "invalid-membership", "Demande invalide.");

  return db.runTransaction(async tx => {
    const memberRef = db.collection("chantier_members").doc(membershipId);
    const member = (await tx.get(memberRef)).data();
    if (!member) throw fail("not-found", "member-not-found", "Demande introuvable.");
    const projectCode = requireProjectCode(member.projectCode);
    const { project } = await loadAdminContext(tx, db, uid, projectCode);
    requireActiveProject(project);
    if (membershipId !== `${clean(member.userUid)}_${projectCode}` || member.status !== "pending" || member.chantierRole !== "member") {
      throw fail("failed-precondition", "request-not-pending", "Cette demande n'est plus en attente.");
    }

    const userRef = db.collection("users").doc(clean(member.userUid));
    const user = (await tx.get(userRef)).data();
    if (!user) throw fail("not-found", "member-not-found", "Compte introuvable.");
    const newAccount = data.profile != null;
    let profileUpdates = null;
    if (newAccount) {
      if (user.status !== "pending" || upper(user.projectCode) !== projectCode
        || upper(user.activeChantierCode || user.projectCode) !== projectCode) {
        throw fail("failed-precondition", "request-not-pending", "Cette demande n'est plus en attente.");
      }
      profileUpdates = parseApprovalProfile(data.profile, user);
    } else if (user.status !== "approved") {
      throw fail("failed-precondition", "account-not-approved", "Ce compte doit d'abord être validé.");
    }

    const plan = projectPlanId(project);
    const members = (await approvedMemberIds(tx, db, projectCode)).filter(id => id !== membershipId);
    const check = exceeds(plan, "maxMembersPerProject", members.length);
    if (check.exceeded) throw limitError(LIMIT_REASONS.MEMBERS, plan, check.limit);

    tx.update(memberRef, {
      status: "approved",
      chantierRole: "member",
      teamId: null,
      terrainRole: "compagnon",
      canManageEquipment: false,
      canDispatchReclamations: false,
      allowedTeamIds: [],
      approvedAt: now().toISOString(),
      approvedBy: uid,
    });
    if (profileUpdates) {
      tx.update(userRef, { ...profileUpdates, status: "approved", projectCode, activeChantierCode: projectCode });
    }
    return { membershipId, projectCode, members: members.length + 1, limit: check.limit };
  });
}

// ---------- Rôle et équipe d'un membre ----------

async function updateMemberAssignment(db, auth, data = {}) {
  const uid = requireUid(auth);
  const membershipId = clean(data.membershipId);
  const teamId = clean(data.teamId) || null;
  const terrainRole = lower(data.terrainRole);
  if (!membershipId || !ALL_TERRAIN_ROLES.includes(terrainRole)) {
    throw fail("invalid-argument", "invalid-assignment", "Affectation invalide.");
  }

  return db.runTransaction(async tx => {
    const memberRef = db.collection("chantier_members").doc(membershipId);
    const memberSnap = await tx.get(memberRef);
    const member = memberSnap.data();
    if (!member) throw fail("not-found", "member-not-found", "Membre introuvable.");
    const projectCode = requireProjectCode(member.projectCode);
    const { project } = await loadAdminContext(tx, db, uid, projectCode);
    requireActiveProject(project);
    if (membershipId !== `${member.userUid}_${projectCode}` || member.status !== "approved" || member.chantierRole === "admin") {
      throw fail("failed-precondition", "member-not-assignable", "Ce membre ne peut pas être modifié.");
    }

    const plan = projectPlanId(project);
    if (!allowedTerrainRoles(plan).includes(terrainRole)) {
      throw fail("failed-precondition", LIMIT_REASONS.ROLE, "Rôle réservé à la formule Pro.", { plan, role: terrainRole });
    }
    if (teamId) {
      const teamSnap = await tx.get(db.collection("chantier_teams").doc(teamId));
      const team = teamSnap.data();
      if (!team || team.projectCode !== projectCode || team.status !== "active") {
        throw fail("failed-precondition", "invalid-team", "Équipe invalide.");
      }
    }
    if (terrainRole === "chef_equipe") {
      if (!teamId) throw fail("failed-precondition", "lead-requires-team", "Un chef d'équipe doit avoir une équipe.");
      if (member.terrainRole !== "chef_equipe") {
        const leads = (await teamLeadIds(tx, db, projectCode)).filter(id => id !== membershipId);
        const check = exceeds(plan, "maxTeamLeadsPerProject", leads.length);
        if (check.exceeded) throw limitError(LIMIT_REASONS.TEAM_LEADS, plan, check.limit);
      }
    }

    tx.update(memberRef, { teamId, terrainRole });
    return { membershipId, teamId, terrainRole };
  });
}

module.exports = {
  canAdministerProject,
  createChantier,
  updateChantierDetails,
  setChantierArchived,
  createProjectTeam,
  archiveProjectTeam,
  updateMemberAssignment,
  approveMember,
};
