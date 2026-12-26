// Mutations sensibles d'un chantier, exécutées côté serveur dans une transaction :
// création de chantier, archivage, création / archivage d'équipe, rôle et équipe d'un membre.
// Les quotas de la formule sont vérifiés ici ; les règles Firestore
// interdisent les mêmes écritures directes depuis le navigateur quand elles pourraient les contourner.

const { randomInt } = require("node:crypto");
const { FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const { requireConfirmedEmail } = require("./emailConfirmation");
const { normalizeMobile } = require("./phone");
const {
  ALL_TERRAIN_ROLES, LIMIT_REASONS, NON_FIELD_TERRAIN_ROLES, PILOT_TERRAIN_ROLES, PLAN_IDS, accountPlanId, allowedTerrainRoles, companyPlanId, countsTowardQuota, exceeds, isFullPlan,
  isArchived, isClosed, isReadOnly, projectPlanId,
} = require("./billingPlans");
const { checkAccounts } = require("./accountQuota");
const { parisToday } = require("./parisDate");
const { projectScope, scopeProjectDocs } = require("./companyScope");
const { OPTIONAL_PUBLIC_FIELDS, PRIVATE_FIELDS, PUBLIC_FIELDS, parseChantierDetails, parseFirstTeam } = require("./chantierDetails");
const { isValidWorkSchedule } = require("./workSchedule");
const { assignmentFields, assignmentType, countsAsMission, countsAsSeat, isValidDay, parseAssignmentRequest } = require("./projectAssignments");
const { ACCESS_FIELDS, accessPreset, effectiveAccess } = require("./memberAccess");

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

function limitError(reason, plan, limit, projectCode = "") {
  return fail("failed-precondition", reason, "Limite de la formule atteinte.", { plan, limit, ...(projectCode ? { projectCode } : {}) });
}

// Comptes de l'entreprise après l'ajout de `uids` : { limit, used }, ou refus. Lectures seulement.
async function requireAccounts(tx, db, project, projectCode, uids = []) {
  const { limit, used, exceeded } = await checkAccounts(tx, db, { project, projectCode, uids });
  if (exceeded) throw limitError(LIMIT_REASONS.ACCOUNTS, projectPlanId(project), limit);
  return { limit, used };
}

// Même périmètre d'administration que isProjectAdmin dans firestore.rules.
function canAdministerProject({ uid, user, membership, project }) {
  if (!user || user.status !== "approved") return false;
  if (!membership || membership.userUid !== uid || membership.status !== "approved") return false;
  if (membership.chantierRole === "admin" || membership.terrainRole === "direction_chantier") return true;
  const companyId = project.companyId;
  const isCompany = project.mode === "company" || (project.mode !== "individual" && typeof companyId === "string" && companyId);
  if (!isCompany) return project.ownerId === uid || project.createdByUid === uid;
  return Boolean(companyId) && user.companyId === companyId && user.companyRole === "company_admin";
}

const isPilotRole = role => PILOT_TERRAIN_ROLES.includes(lower(role));

const isCompanyProject = project => project.mode === "company"
  || (project.mode !== "individual" && Boolean(clean(project.companyId)));

// Administrateur au sens strict (même périmètre que isProjectFullAdmin dans firestore.rules) : la direction
// de chantier administre le chantier mais ne nomme, ne modifie ni ne retire un rôle de pilotage.
function isFullAdmin({ uid, user, membership, project }) {
  if (membership?.chantierRole === "admin") return true;
  if (!isCompanyProject(project)) return project.ownerId === uid || project.createdByUid === uid;
  return Boolean(clean(project.companyId)) && user?.companyId === project.companyId && user.companyRole === "company_admin";
}

function requirePilotAuthority(context, ...roles) {
  if (roles.some(isPilotRole) && !isFullAdmin(context)) {
    throw fail("permission-denied", "pilot-role-reserved", "Réservé à l'administrateur du chantier.");
  }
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

// `allowReadOnly` : retirer un accès reste possible sur un chantier en lecture seule (sécurité).
function requireActiveProject(project, { allowReadOnly = false } = {}) {
  if (isArchived(project)) throw fail("failed-precondition", "project-archived", "Ce chantier est archivé.");
  if (!allowReadOnly && isReadOnly(project)) throw fail("failed-precondition", "project-read-only", "Ce chantier est en lecture seule.");
}

// Chantiers comptés ensemble : ceux de l'entreprise, sinon ceux du créateur.
async function quotaProjects(tx, db, scope) {
  return (await scopeProjectDocs(tx, db, scope)).map(document => ({ ...document.data(), code: document.id }));
}

// Formule d'un compte pour les quotas de chantiers : l'abonnement Stripe de son entreprise s'il en a
// déjà eu un (sans abonnement actif : Essentiel), sinon la règle d'avant Stripe (formule de ses chantiers).
function accountPlan(company, projects) {
  return companyPlanId(company) || accountPlanId(projects) || PLAN_IDS.ESSENTIEL;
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

    const companyId = clean(user.companyId);
    const company = companyId ? (await tx.get(db.collection("companies").doc(companyId))).data() || null : null;
    // Quota par entreprise, quel que soit le créateur : deux comptes ne cumulent pas deux quotas.
    const counted = await quotaProjects(tx, db, { companyId: company ? companyId : "", company, creatorUid: uid });
    // Entreprise (parcours Entreprise) : le chantier lui est rattaché et ses administrateurs y ont accès.
    const attachToCompany = Boolean(company) && company.scope === "company" && user.companyRole === "company_admin";
    // Compte sans chantier ni abonnement : Essentiel, jamais Pro par défaut.
    const plan = accountPlan(company, counted);
    // Administrateurs « tous chantiers » ajoutés au nouveau chantier : délégation réservée à Pro.
    const otherAdmins = attachToCompany && isFullPlan(plan) ? companyAdminUids(company, uid) : [];
    const otherAdminSnaps = await Promise.all(otherAdmins.map(adminUid => tx.get(db.collection("users").doc(adminUid))));
    const active = counted.filter(countsTowardQuota).length;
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

// Compte propriétaire : celui de l'entreprise, sinon le créateur du chantier. Ni la direction de chantier, ni un
// administrateur nommé. Ancien chantier sans propriétaire enregistré : un administrateur au sens strict.
// Copie d'affichage : isProjectOwner dans src/utils/projectScope.js.
function requireProjectOwner(context, company) {
  const owner = clean(company?.ownerUid) || clean(context.project.ownerId) || clean(context.project.createdByUid);
  if (owner ? owner !== context.uid : !isFullAdmin(context)) {
    throw fail("permission-denied", "owner-required", "Réservé au compte propriétaire.");
  }
}

async function setChantierArchived(db, auth, data = {}) {
  const uid = requireUid(auth);
  const projectCode = requireProjectCode(data.projectCode);
  const archived = data.archived === true;

  return db.runTransaction(async tx => {
    const context = await loadAdminContext(tx, db, uid, projectCode);
    const { project, projectRef } = context;
    const scope = await projectScope(tx, db, project);
    requireProjectOwner(context, scope.company);
    if (isArchived(project) === archived) return { projectCode, status: project.status || "active" };

    if (!archived) {
      const counted = await quotaProjects(tx, db, scope);
      const plan = accountPlan(scope.company, counted);
      const otherActive = counted.filter(item => item.code !== projectCode && countsTowardQuota(item)).length;
      const check = exceeds(plan, "maxActiveProjects", otherActive);
      if (check.exceeded) throw limitError(LIMIT_REASONS.PROJECTS, plan, check.limit);
      // Les membres du chantier réactivé comptent de nouveau dans les comptes de l'entreprise.
      await requireAccounts(tx, db, project, projectCode);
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
    const context = await loadAdminContext(tx, db, uid, projectCode);
    const { project } = context;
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

    // Le chef de la nouvelle équipe change de rôle : un rôle de pilotage ne se retire pas ainsi.
    requirePilotAuthority(context, members.find(({ id }) => id === leadId)?.data.terrainRole);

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

const NOTIFICATION_TABS = Object.freeze(["planning", "requests", "reclamations", "workers", "tools", "pointage", "security"]);

// Rôle affiché du profil et droits par module (`keys`), typés.
function parseRoleAndPermissions(source, keys) {
  const invalid = () => fail("invalid-argument", "invalid-profile", "Profil invalide.");
  const role = typeof source?.role === "string" ? source.role.trim() : "";
  if (!role || lower(role) === "admin" || keys.some(key => typeof source[key] !== "boolean")) throw invalid();
  return { role, ...Object.fromEntries(keys.map(key => [key, source[key]])) };
}

// Une application non rechargée envoie toujours canAddRequest à false, sans que personne l'ait décidé : ce droit
// n'est lu que si l'appel annonce des droits par adhésion ; sinon il suit la lecture du matériel.
const sendsMemberAccess = data => data?.accessScope === "membership";

function parseApprovalProfile(data, terrainRole) {
  const sent = data.profile && typeof data.profile === "object" ? data.profile : null;
  // Application non rechargée : elle n'envoie pas encore le droit Quitus, qui suit alors le rôle.
  const source = sent && { ...sent, canViewQuitus: sent.canViewQuitus ?? accessPreset(terrainRole).canViewQuitus };
  const invalid = () => fail("invalid-argument", "invalid-profile", "Profil invalide.");
  const updates = parseRoleAndPermissions(source, ACCESS_FIELDS);
  if (!sendsMemberAccess(data)) updates.canAddRequest = updates.canViewRequests;
  const tabs = source.notifTabs ?? {};
  if (!tabs || typeof tabs !== "object" || Array.isArray(tabs)
    || Object.entries(tabs).some(([key, value]) => !NOTIFICATION_TABS.includes(key) || typeof value !== "boolean")) {
    throw invalid();
  }
  updates.notifTabs = tabs;
  return updates;
}

// Places occupées du chantier : membres approuvés hors administrateur (chef d'équipe compris), salariés
// seulement (sans type = salarié). Intérimaires et externes n'occupent pas de place.
async function approvedMemberIds(tx, db, projectCode) {
  return projectMemberIds(tx, db, projectCode, countsAsSeat);
}

async function projectMemberIds(tx, db, projectCode, predicate) {
  const snapshot = await tx.get(db.collection("chantier_members").where("projectCode", "==", projectCode));
  return snapshot.docs.filter(document => predicate(document.data())).map(document => document.id);
}

// Garde-fou : missions en cours sur le chantier (hors `membershipId` de la personne ajoutée). Lecture seulement.
async function missionCheck(tx, db, project, projectCode, exceptId) {
  const plan = projectPlanId(project);
  const missions = (await projectMemberIds(tx, db, projectCode, countsAsMission)).filter(id => id !== exceptId);
  const check = { plan, reason: LIMIT_REASONS.MISSIONS, ...exceeds(plan, "maxMissionsPerProject", missions.length) };
  if (check.exceeded) return check;
  // Offre payée plafonnée : les missions ont le même plafond que les comptes, sur toute l'entreprise.
  const memberUid = exceptId.slice(0, -(projectCode.length + 1));
  const company = await checkAccounts(tx, db, { project, projectCode, uids: [memberUid], missions: true });
  return company.exceeded ? { plan, reason: LIMIT_REASONS.COMPANY_MISSIONS, limit: company.limit, exceeded: true } : check;
}

// Entreprise d'un chantier : celle qui l'administre, sinon celle qui paie son abonnement.
function projectCompanyId(project) {
  return clean(project?.companyId) || clean(project?.billingCompanyId);
}

const memberName = user => clean(`${clean(user?.firstName)} ${clean(user?.name)}`);
const today = now => parisToday(now());

// Rôle et équipe d'une adhésion : formule, rôles de pilotage, équipe active du chantier, équipe
// obligatoire et quota pour un chef d'équipe. Lectures seulement.
async function checkRoleAndTeam(tx, db, context, { membershipId, terrainRole, teamId, currentRole = "" }) {
  const { project, projectCode } = context;
  const plan = projectPlanId(project);
  if (!allowedTerrainRoles(plan).includes(terrainRole)) {
    throw fail("failed-precondition", LIMIT_REASONS.ROLE, "Rôle réservé à la formule Pro.", { plan, role: terrainRole, projectCode });
  }
  if (terrainRole !== currentRole) requirePilotAuthority(context, terrainRole, currentRole);
  if (teamId) {
    const team = (await tx.get(db.collection("chantier_teams").doc(teamId))).data();
    if (!team || team.projectCode !== projectCode || team.status !== "active") {
      throw fail("failed-precondition", "invalid-team", "Équipe invalide.");
    }
  }
  if (terrainRole === "chef_equipe") {
    if (!teamId) throw fail("failed-precondition", "lead-requires-team", "Un chef d'équipe doit avoir une équipe.");
    if (currentRole !== "chef_equipe") {
      const leads = (await teamLeadIds(tx, db, projectCode)).filter(id => id !== membershipId);
      const check = exceeds(plan, "maxTeamLeadsPerProject", leads.length);
      if (check.exceeded) throw limitError(LIMIT_REASONS.TEAM_LEADS, plan, check.limit);
    }
  }
}

// Numéro de compte déjà porté par un autre compte : il ouvrirait les anciens documents de ce collègue.
// Les règles Firestore n'acceptent qu'un numéro daté de l'inscription ; ceci couvre les comptes d'avant.
async function hasDuplicateNumericId(tx, db, uid, user) {
  const ids = [...new Set([user?.userIdNum, user?.id].filter(value => value !== undefined && value !== null && value !== ""))];
  const values = [...new Set(ids.flatMap(id => [String(id), ...(Number.isSafeInteger(Number(id)) ? [Number(id)] : [])]))];
  if (!values.length) return false;
  const found = await Promise.all(["userIdNum", "id"].map(field => tx.get(
    db.collection("users").where(field, "in", values).limit(2))));
  return found.some(snapshot => snapshot.docs.some(document => document.id !== uid));
}

// Champs d'une adhésion approuvée : rôle et équipe choisis, sinon compagnon sans équipe. Les droits par
// module sont ceux de ce chantier (`access`, sinon ceux du rôle), jamais ceux d'un autre chantier.
function approvedMemberFields(uid, now, { terrainRole = "compagnon", teamId = null, access = null } = {}) {
  return {
    ...(access || accessPreset(terrainRole)),
    status: "approved",
    chantierRole: "member",
    teamId,
    terrainRole,
    canManageEquipment: false,
    canManageQuitus: false,
    canDispatchReclamations: false,
    allowedTeamIds: [],
    approvedAt: now().toISOString(),
    approvedBy: uid,
  };
}

const CLEARED_END_FIELDS = () => ({
  endedAt: FieldValue.delete(), endedBy: FieldValue.delete(), endReason: FieldValue.delete(),
});

function assignmentError(errors) {
  return fail("invalid-argument", "invalid-assignment", "Affectation invalide.", { errors });
}

// Salarié validé : entrée active dans le vivier de l'entreprise (rôle conservé s'il existait déjà).
// Lecture à faire avant les écritures : renvoie l'écriture à appliquer, ou null.
async function poolActivation(tx, db, project, memberUid, user, uid, now) {
  const companyId = projectCompanyId(project);
  if (!companyId) return null;
  const companyRef = db.collection("companies").doc(companyId);
  const company = (await tx.get(companyRef)).data();
  if (!company) return null;
  const existing = company.staff?.[memberUid];
  const role = ["admin", "foreman"].includes(existing?.role) ? existing.role : "employee";
  return () => tx.set(companyRef, {
    staff: {
      [memberUid]: {
        role, status: "active", name: memberName(user),
        since: clean(existing?.since) || now().toISOString(), validatedAt: now().toISOString(), validatedBy: uid,
      },
    },
  }, { merge: true });
}

// Autres chantiers d'un salarié validé : l'appelant doit les administrer, une place y est comptée.
// Le rôle choisi y vaut aussi, sans équipe (propre à chaque chantier) : un chef d'équipe y entre donc
// compagnon, à nommer chef une fois son équipe choisie.
// Lectures seulement ; renvoie les écritures à appliquer.
async function extraEmployeeAssignments(tx, db, uid, memberUid, user, codes, now, chosenRole, primary, access) {
  const terrainRole = chosenRole === "chef_equipe" ? "compagnon" : chosenRole;
  const writes = [];
  for (const code of codes) {
    const context = await loadAdminContext(tx, db, uid, code);
    const { project } = context;
    requireActiveProject(project);
    const ref = db.collection("chantier_members").doc(`${memberUid}_${code}`);
    const existing = (await tx.get(ref)).data();
    if (existing?.status === "approved" && (existing.chantierRole === "admin" || countsAsSeat(existing))) continue;
    const currentRole = existing?.status === "approved" ? lower(existing.terrainRole) : "";
    await checkRoleAndTeam(tx, db, context, { membershipId: ref.id, terrainRole, teamId: null, currentRole });
    const plan = projectPlanId(project);
    const seats = (await approvedMemberIds(tx, db, code)).filter(id => id !== ref.id);
    const check = exceeds(plan, "maxMembersPerProject", seats.length);
    if (check.exceeded) throw limitError(LIMIT_REASONS.MEMBERS, plan, check.limit, code);
    // Même entreprise que le chantier de la demande : la personne y est déjà comptée une fois.
    if (!sameOrganization(primary, project)) await requireAccounts(tx, db, project, code, [memberUid]);
    writes.push(() => tx.set(ref, {
      userUid: memberUid,
      userIdNum: user.userIdNum || user.id || "",
      userName: memberName(user),
      firstName: clean(user.firstName),
      name: clean(user.name),
      projectCode: code,
      ...approvedMemberFields(uid, now, { terrainRole, access }),
      ...assignmentFields({ type: "permanent" }),
      ...CLEARED_END_FIELDS(),
      ...(existing ? {} : { joinedAt: now().toISOString() }),
    }, { merge: true }));
  }
  return writes;
}

// Validation d'une demande : { membershipId, terrainRole?, teamId?, profile?, type?, startAt?, endAt?,
// extraProjectCodes? }. Sans terrainRole (application non rechargée) : compagnon, comme avant.
// type « permanent » (défaut, comportement d'avant) : salarié, place comptée, vivier de l'entreprise,
// autres chantiers possibles ; « interim » / « external » : mission bornée (date de fin), sans place.
async function approveMember(db, auth, data = {}, { now = () => new Date(), emailUnconfirmed = false } = {}) {
  const uid = requireUid(auth);
  const membershipId = clean(data.membershipId);
  if (!membershipId) throw fail("invalid-argument", "invalid-membership", "Demande invalide.");
  const { values: assignment, errors } = parseAssignmentRequest(data);
  if (errors.length) throw assignmentError(errors);
  const permanent = assignment.type === "permanent";
  const terrainRole = lower(data.terrainRole) || "compagnon";
  if (!ALL_TERRAIN_ROLES.includes(terrainRole)) throw assignmentError(["terrainRole:invalid"]);
  const teamId = NON_FIELD_TERRAIN_ROLES.includes(terrainRole) ? null : clean(data.teamId) || null;

  return db.runTransaction(async tx => {
    const memberRef = db.collection("chantier_members").doc(membershipId);
    const member = (await tx.get(memberRef)).data();
    if (!member) throw fail("not-found", "member-not-found", "Demande introuvable.");
    const projectCode = requireProjectCode(member.projectCode);
    const context = await loadAdminContext(tx, db, uid, projectCode);
    requireConfirmedEmail(context.user, emailUnconfirmed);
    const { project } = context;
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
      profileUpdates = parseApprovalProfile(data, terrainRole);
    } else if (user.status !== "approved") {
      throw fail("failed-precondition", "account-not-approved", "Ce compte doit d'abord être validé.");
    }

    if (await hasDuplicateNumericId(tx, db, clean(member.userUid), user)) {
      throw fail("failed-precondition", "duplicate-account-number", "Ce compte partage son numéro avec un autre compte.");
    }

    // Seuls les salariés occupent une place : un intérimaire passe même quand la formule est pleine.
    const plan = projectPlanId(project);
    const members = (await approvedMemberIds(tx, db, projectCode)).filter(id => id !== membershipId);
    const check = exceeds(plan, "maxMembersPerProject", members.length);
    if (permanent && check.exceeded) throw limitError(LIMIT_REASONS.MEMBERS, plan, check.limit);
    if (!permanent) {
      const missions = await missionCheck(tx, db, project, projectCode, membershipId);
      if (missions.exceeded) throw limitError(missions.reason, plan, missions.limit);
    }

    await checkRoleAndTeam(tx, db, context, { membershipId, terrainRole, teamId });

    const memberUid = clean(member.userUid);
    const accounts = permanent ? await requireAccounts(tx, db, project, projectCode, [memberUid]) : null;
    // Compte déjà validé ailleurs : droits de départ du rôle, à ajuster ensuite sur ce chantier.
    const access = profileUpdates ? Object.fromEntries(ACCESS_FIELDS.map(field => [field, profileUpdates[field]])) : null;
    const extraCodes = permanent ? assignment.extraProjectCodes.filter(code => code !== projectCode) : [];
    const extraWrites = await extraEmployeeAssignments(tx, db, uid, memberUid, user, extraCodes, now, terrainRole, project, access);
    const activatePool = permanent ? await poolActivation(tx, db, project, memberUid, user, uid, now) : null;

    tx.update(memberRef, {
      ...approvedMemberFields(uid, now, { terrainRole, teamId, access }),
      ...assignmentFields({ ...assignment, startAt: assignment.startAt || (permanent ? "" : today(now)) }),
      ...CLEARED_END_FIELDS(),
    });
    if (profileUpdates) {
      const { canViewQuitus: _projectOnly, ...accountUpdates } = profileUpdates;
      tx.update(userRef, { ...accountUpdates, status: "approved", projectCode, activeChantierCode: projectCode });
    }
    extraWrites.forEach(write => write());
    if (activatePool) activatePool();
    return {
      membershipId, projectCode, type: assignment.type, terrainRole, teamId,
      members: members.length + (permanent ? 1 : 0), limit: check.limit, extraProjectCodes: extraCodes,
      ...(accounts ? { accounts } : {}),
    };
  });
}

// ---------- Intérim / mission : ajout ou transfert, clôture, passage en salarié ----------
//
// Réservé à l'administrateur des chantiers concernés (vérifié ici ; les règles Firestore interdisent
// au navigateur d'écrire les champs d'affectation). L'historique (pointages, adhésion d'origine) est conservé :
// rien n'est supprimé, l'adhésion close passe à « revoked » avec assignmentStatus « ended ».

async function loadActiveMission(tx, db, membershipId) {
  const memberRef = db.collection("chantier_members").doc(membershipId);
  const member = (await tx.get(memberRef)).data();
  if (!member) throw fail("not-found", "member-not-found", "Membre introuvable.");
  const projectCode = requireProjectCode(member.projectCode);
  if (membershipId !== `${clean(member.userUid)}_${projectCode}` || member.status !== "approved"
    || member.chantierRole === "admin" || member.assignmentStatus === "ended") {
    throw fail("failed-precondition", "member-not-assignable", "Ce membre ne peut pas être modifié.");
  }
  return { memberRef, member, projectCode };
}

function requireMission(member) {
  if (assignmentType(member) === "permanent") {
    throw fail("failed-precondition", "not-a-mission", "Action réservée aux intérimaires et missions.");
  }
}

// { membershipId, targetProjectCode, mode: "add" | "transfer", endAt? }
async function assignInterim(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = requireUid(auth);
  const membershipId = clean(data.membershipId);
  const targetCode = requireProjectCode(data.targetProjectCode);
  const mode = clean(data.mode) || "add";
  const requestedEnd = clean(data.endAt);
  if (!membershipId || !["add", "transfer"].includes(mode) || (requestedEnd && !isValidDay(requestedEnd))) {
    throw assignmentError(["invalid"]);
  }

  return db.runTransaction(async tx => {
    const { memberRef, member, projectCode } = await loadActiveMission(tx, db, membershipId);
    requireMission(member);
    if (targetCode === projectCode) throw assignmentError(["targetProjectCode:same"]);
    const source = await loadAdminContext(tx, db, uid, projectCode);
    // Un transfert ferme l'adhésion d'origine : même garde que le retrait.
    if (mode === "transfer") requirePilotAuthority(source, member.terrainRole);
    const { project: target } = await loadAdminContext(tx, db, uid, targetCode);
    requireActiveProject(target);
    const memberUid = clean(member.userUid);
    const targetRef = db.collection("chantier_members").doc(`${memberUid}_${targetCode}`);
    const existing = (await tx.get(targetRef)).data();
    // Même personne envoyée par le même administrateur : elle garde les droits de son chantier d'origine.
    const memberUser = (await tx.get(db.collection("users").doc(memberUid))).data();
    if (existing?.status === "approved" && existing.assignmentStatus !== "ended") {
      throw fail("failed-precondition", "already-member", "Déjà affecté à ce chantier.");
    }
    const missions = await missionCheck(tx, db, target, targetCode, targetRef.id);
    if (missions.exceeded) throw limitError(missions.reason, missions.plan, missions.limit, targetCode);
    const startAt = today(now);
    const endAt = requestedEnd || clean(member.endAt);
    if (!endAt) throw assignmentError(["endAt:required"]);
    if (endAt < startAt) throw assignmentError(["endAt:beforeStart"]);

    tx.set(targetRef, {
      userUid: memberUid,
      userIdNum: member.userIdNum || "",
      userName: clean(member.userName),
      firstName: clean(member.firstName),
      name: clean(member.name),
      projectCode: targetCode,
      ...approvedMemberFields(uid, now, { access: effectiveAccess(member, memberUser) }),
      ...assignmentFields({ type: assignmentType(member), startAt, endAt }),
      ...CLEARED_END_FIELDS(),
      assignedFrom: projectCode,
      ...(existing ? {} : { joinedAt: now().toISOString() }),
    }, { merge: true });
    if (mode === "transfer") {
      tx.update(memberRef, {
        status: "revoked", assignmentStatus: "ended",
        endedAt: now().toISOString(), endedBy: uid, endReason: "transfer", transferredTo: targetCode,
      });
    }
    return { membershipId, targetMembershipId: targetRef.id, projectCode, targetProjectCode: targetCode, mode };
  });
}

// { membershipId } : fin de mission, sans rien supprimer.
async function endMission(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = requireUid(auth);
  const membershipId = clean(data.membershipId);
  if (!membershipId) throw fail("invalid-argument", "invalid-membership", "Demande invalide.");

  return db.runTransaction(async tx => {
    const { memberRef, member, projectCode } = await loadActiveMission(tx, db, membershipId);
    requireMission(member);
    requirePilotAuthority(await loadAdminContext(tx, db, uid, projectCode), member.terrainRole);
    tx.update(memberRef, {
      status: "revoked", assignmentStatus: "ended",
      endedAt: now().toISOString(), endedBy: uid, endReason: "mission-ended",
    });
    return { membershipId, projectCode, status: "ended" };
  });
}

// { membershipId } : un intérimaire / externe devient salarié (place comptée, vivier de l'entreprise).
async function promoteToEmployee(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = requireUid(auth);
  const membershipId = clean(data.membershipId);
  if (!membershipId) throw fail("invalid-argument", "invalid-membership", "Demande invalide.");

  return db.runTransaction(async tx => {
    const { memberRef, member, projectCode } = await loadActiveMission(tx, db, membershipId);
    requireMission(member);
    const { project } = await loadAdminContext(tx, db, uid, projectCode);
    requireActiveProject(project);
    const plan = projectPlanId(project);
    const seats = (await approvedMemberIds(tx, db, projectCode)).filter(id => id !== membershipId);
    const check = exceeds(plan, "maxMembersPerProject", seats.length);
    if (check.exceeded) throw limitError(LIMIT_REASONS.MEMBERS, plan, check.limit);
    const accounts = await requireAccounts(tx, db, project, projectCode, [clean(member.userUid)]);
    const user = (await tx.get(db.collection("users").doc(clean(member.userUid)))).data() || member;
    const activatePool = await poolActivation(tx, db, project, clean(member.userUid), user, uid, now);
    tx.update(memberRef, { ...assignmentFields({ type: "permanent" }), promotedAt: now().toISOString(), promotedBy: uid });
    if (activatePool) activatePool();
    return { membershipId, projectCode, type: "permanent", members: seats.length + 1, limit: check.limit, accounts };
  });
}

// Missions dont la date de fin est passée : closes chaque jour (tâche planifiée), comme une clôture
// manuelle (rien n'est supprimé). L'accès au chantier suit l'adhésion : il est retiré à la clôture.
// Seules les adhésions encore approuvées sont lues (index status + endAt), page par page : les missions déjà
// closes ne peuvent plus occuper toute la lecture et laisser les suivantes ouvertes.
async function closeExpiredMissions(db, { now = () => new Date(), limit = 400 } = {}) {
  const expiredMembers = db.collection("chantier_members")
    .where("status", "==", "approved").where("endAt", "<", today(now)).orderBy("endAt").limit(limit);
  let closed = 0;
  let cursor = null;
  do {
    const page = await (cursor ? expiredMembers.startAfter(cursor) : expiredMembers).get();
    const expired = page.docs.filter(document => countsAsMission(document.data()));
    if (expired.length) {
      const batch = db.batch();
      expired.forEach(document => batch.update(document.ref, {
        status: "revoked", assignmentStatus: "ended",
        endedAt: now().toISOString(), endedBy: "mission-expiry", endReason: "mission-expired",
      }));
      await batch.commit();
      closed += expired.length;
    }
    cursor = page.docs.length === limit ? page.docs.at(-1) : null;
  } while (cursor);
  return { closed };
}

// ---------- Politique d'entrée par code (par chantier) ----------

// { projectCode, autoInterim } : désactivé par défaut. Activé, la demande d'une personne déjà connue de l'entreprise
// est acceptée d'office comme intérimaire (sans place) ; toute autre personne reste en attente.
async function setChantierEntryPolicy(db, auth, data = {}, { emailUnconfirmed = false } = {}) {
  const uid = requireUid(auth);
  const projectCode = requireProjectCode(data.projectCode);
  if (typeof data.autoInterim !== "boolean") throw fail("invalid-argument", "invalid-policy", "Réglage invalide.");

  return db.runTransaction(async tx => {
    const { project, projectRef, user } = await loadAdminContext(tx, db, uid, projectCode);
    // Entrée d'office : elle valide des membres à la place de l'administrateur.
    if (data.autoInterim) requireConfirmedEmail(user, emailUnconfirmed);
    requireActiveProject(project);
    tx.update(projectRef, {
      autoInterim: data.autoInterim, entryPolicyUpdatedAt: FieldValue.serverTimestamp(), entryPolicyUpdatedBy: uid,
    });
    return { projectCode, autoInterim: data.autoInterim };
  });
}

// ---------- Demande par code : déclencheur serveur ----------
//
// À chaque écriture d'une adhésion (déclencheur Firestore, pas d'appel navigateur) :
// - demande en attente : demande d'accès dans le vivier de l'entreprise (entrée « pending ») si la
//   personne n'y figure pas ; acceptation d'office comme intérimaire seulement si le chantier l'a activée
//   (autoInterim) et que la personne est déjà connue de l'entreprise ;
// - demande refusée, révoquée ou acceptée hors salarié : la demande d'accès « pending » née de ce
//   chantier est retirée (un salarié validé, lui, y est passé « active » par approveMember).
const AUTO_INTERIM_DAYS = 30;
const MAX_PENDING_REQUESTS = 5;

// Déjà refusée, retirée ou en fin de mission sur ce chantier : le code seul ne la fait pas revenir.
const wasRemoved = member => Boolean(member.rejectedAt || member.removedAt
  || (Array.isArray(member.removedHistory) && member.removedHistory.length));
const wasTurnedAway = member => wasRemoved(member) || Boolean(member.endedAt);

// Déjà connue de l'entreprise : dans son vivier, ou validée un jour sur un autre de ses chantiers sans en avoir été retirée.
// Un compte validé par une autre entreprise ne suffit pas : le code du chantier circule.
async function isKnownPerson(tx, db, project, projectCode, memberUid, entry) {
  if (entry?.status === "active") return true;
  const others = (await tx.get(db.collection("chantier_members").where("userUid", "==", memberUid))).docs
    .map(document => document.data())
    .filter(other => upper(other.projectCode) !== projectCode && clean(other.projectCode) && other.approvedAt
      && (other.status === "approved" || (other.status === "revoked" && other.endedAt)) && !wasRemoved(other));
  const projects = await Promise.all(others.map(other => tx.get(db.collection("chantiers").doc(upper(other.projectCode)))));
  return projects.some(snapshot => snapshot.exists && sameOrganization(project, snapshot.data()));
}

async function syncMembershipRequest(db, membershipId, { now = () => new Date() } = {}) {
  return db.runTransaction(async tx => {
    const memberRef = db.collection("chantier_members").doc(membershipId);
    const member = (await tx.get(memberRef)).data();
    if (!member || member.chantierRole !== "member") return { action: "none" };
    const projectCode = upper(member.projectCode);
    const memberUid = clean(member.userUid);
    if (!memberUid || membershipId !== `${memberUid}_${projectCode}`) return { action: "none" };
    const project = (await tx.get(db.collection("chantiers").doc(projectCode))).data();
    if (!project) return { action: "none" };
    const companyId = projectCompanyId(project);
    const companyRef = companyId ? db.collection("companies").doc(companyId) : null;
    const company = companyRef ? (await tx.get(companyRef)).data() || null : null;
    const entry = company?.staff?.[memberUid] || null;
    const isCompanyAdmin = Boolean(company) && (clean(company.ownerUid) === memberUid
      || (Array.isArray(company.adminUids) && company.adminUids.includes(memberUid)));

    if (member.status === "pending") {
      const user = (await tx.get(db.collection("users").doc(memberUid))).data();
      // Demandes en attente limitées par compte : un même compte ne peut pas solliciter tous les chantiers.
      const pending = await tx.get(db.collection("chantier_members")
        .where("userUid", "==", memberUid).where("status", "==", "pending").limit(MAX_PENDING_REQUESTS + 1));
      if (pending.size > MAX_PENDING_REQUESTS) {
        tx.update(memberRef, { status: "rejected", rejectedAt: now().toISOString(), rejectedBy: "system", rejectReason: "too-many-pending" });
        return { action: "too-many-pending" };
      }
      const eligible = project.autoInterim === true && !isClosed(project) && user?.status === "approved"
        && !wasTurnedAway(member) && await isKnownPerson(tx, db, project, projectCode, memberUid, entry)
        && !(await hasDuplicateNumericId(tx, db, memberUid, user));
      // Plafond de missions atteint (Essentiel) : la demande reste en attente de l'administrateur.
      const auto = eligible && !(await missionCheck(tx, db, project, projectCode, membershipId)).exceeded;
      if (auto) {
        tx.update(memberRef, {
          ...approvedMemberFields("auto-interim", now),
          ...assignmentFields({
            type: "interim", startAt: today(now),
            endAt: today(() => new Date(now().getTime() + AUTO_INTERIM_DAYS * 86400000)),
          }),
          ...CLEARED_END_FIELDS(),
          autoApproved: true,
        });
        return { action: "auto-interim" };
      }
      if (company && !entry && !isCompanyAdmin) {
        tx.set(companyRef, {
          staff: {
            [memberUid]: {
              role: "employee", status: "pending", name: clean(member.userName) || memberName(user),
              requestedAt: now().toISOString(), originProjectCode: projectCode,
            },
          },
        }, { merge: true });
        return { action: "pool-request" };
      }
      return { action: "pending" };
    }

    const seat = countsAsSeat(member);
    if (company && entry?.status === "pending" && entry.originProjectCode === projectCode && !seat) {
      tx.update(companyRef, { [`staff.${memberUid}`]: FieldValue.delete() });
      return { action: "pool-request-cleared" };
    }
    return { action: "none" };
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
    const member = (await tx.get(memberRef)).data();
    if (!member) throw fail("not-found", "member-not-found", "Membre introuvable.");
    const projectCode = requireProjectCode(member.projectCode);
    const context = await loadAdminContext(tx, db, uid, projectCode);
    requireActiveProject(context.project);
    if (membershipId !== `${member.userUid}_${projectCode}` || member.status !== "approved" || member.chantierRole === "admin") {
      throw fail("failed-precondition", "member-not-assignable", "Ce membre ne peut pas être modifié.");
    }
    await checkRoleAndTeam(tx, db, context, { membershipId, terrainRole, teamId, currentRole: lower(member.terrainRole) });
    tx.update(memberRef, { teamId, terrainRole });
    return { membershipId, teamId, terrainRole };
  });
}

// ---------- Retrait d'un membre et droits du compte ----------

function requireTarget(uid, data) {
  const memberUid = clean(data.userUid);
  if (!memberUid || memberUid.includes("/")) throw fail("invalid-argument", "invalid-membership", "Membre invalide.");
  if (memberUid === uid) throw fail("failed-precondition", "cannot-edit-self", "Un autre administrateur doit le faire.");
  return memberUid;
}

const projectOwnerUids = (project, company) => [project.createdByUid, project.ownerId, company?.ownerUid].map(clean).filter(Boolean);

const isCompanyAdminOf = (user, company, companyId, memberUid) => Boolean(companyId)
  && ((clean(user?.companyId) === companyId && user.companyRole === "company_admin")
    || (Array.isArray(company?.adminUids) && company.adminUids.includes(memberUid)));

async function loadProjectCompany(tx, db, project) {
  const companyId = projectCompanyId(project);
  const company = companyId ? (await tx.get(db.collection("companies").doc(companyId))).data() || null : null;
  return { companyId, company };
}

// { projectCode, userUid } : retire un membre du chantier (statut « revoked », rien n'est supprimé).
// Le propriétaire de l'entreprise, le créateur du chantier et le dernier administrateur ne se retirent
// jamais ; un administrateur ou un rôle de pilotage n'est retiré que par un administrateur, un
// administrateur de l'entreprise que par un autre administrateur de l'entreprise.
async function revokeMember(db, auth, data = {}, { now = () => new Date() } = {}) {
  const uid = requireUid(auth);
  const projectCode = requireProjectCode(data.projectCode);
  const memberUid = requireTarget(uid, data);

  return db.runTransaction(async tx => {
    const context = await loadAdminContext(tx, db, uid, projectCode);
    const { project } = context;
    requireActiveProject(project, { allowReadOnly: true });
    // Toutes les adhésions du membre sur ce chantier, anciens identifiants compris.
    const snapshot = await tx.get(db.collection("chantier_members").where("userUid", "==", memberUid));
    const targets = snapshot.docs.filter(document => upper(document.data().projectCode) === projectCode
      && ["approved", "pending"].includes(lower(document.data().status)));
    if (!targets.length) throw fail("not-found", "member-not-found", "Membre introuvable.");

    const { companyId, company } = await loadProjectCompany(tx, db, project);
    if (projectOwnerUids(project, company).includes(memberUid)) {
      throw fail("failed-precondition", "cannot-revoke-owner", "Le propriétaire et le créateur du chantier gardent leurs droits.");
    }
    const memberUser = (await tx.get(db.collection("users").doc(memberUid))).data();
    if (isCompanyAdminOf(memberUser, company, companyId, memberUid)
      && !isCompanyAdminOf(context.user, company, companyId, uid) && clean(company?.ownerUid) !== uid) {
      throw fail("permission-denied", "admin-protected", "Réservé à l'administrateur de l'entreprise.");
    }
    const approved = targets.map(document => document.data()).filter(member => lower(member.status) === "approved");
    requirePilotAuthority(context, ...approved.map(member => member.terrainRole));
    if (approved.some(member => member.chantierRole === "admin")) {
      if (!isFullAdmin(context)) throw fail("permission-denied", "admin-protected", "Réservé à l'administrateur du chantier.");
      // Lu dans la transaction : deux retraits simultanés ne peuvent pas laisser le chantier sans administrateur.
      const admins = await tx.get(db.collection("chantier_members")
        .where("projectCode", "==", projectCode).where("chantierRole", "==", "admin"));
      if (!admins.docs.some(document => document.data().status === "approved" && document.data().userUid !== memberUid)) {
        throw fail("failed-precondition", "last-admin", "Un chantier garde toujours un administrateur.");
      }
    }

    const event = { removedAt: now().toISOString(), removedBy: uid, removedByName: memberName(context.user) };
    targets.forEach(document => {
      const member = document.data();
      tx.update(document.ref, {
        status: "revoked",
        ...event,
        removedHistory: FieldValue.arrayUnion(event),
        // Aucun droit d'administration ne survit au retrait : une nouvelle demande repart comme membre.
        ...(member.chantierRole === "admin" ? { chantierRole: "member", grantedVia: FieldValue.delete() } : {}),
        ...(isPilotRole(member.terrainRole) ? { terrainRole: "compagnon" } : {}),
      });
    });
    return { projectCode, userUid: memberUid, revoked: targets.length };
  });
}

// Même entreprise : rattachement ou facturation commune, sinon même créateur (chantiers individuels).
function sameOrganization(project, other) {
  const companies = [project, other].map(item => [item.companyId, item.billingCompanyId].map(clean).filter(Boolean));
  if (companies[0].length && companies[1].length) return companies[0].some(id => companies[1].includes(id));
  return Boolean(clean(project.createdByUid)) && clean(project.createdByUid) === clean(other.createdByUid);
}

// Droits ajoutés après coup : une application non rechargée ne les envoie pas, leur valeur est alors gardée.
const LATER_PERMISSIONS = Object.freeze(["canAddRequest", "canViewQuitus"]);

// Membre validé du chantier, hors administrateur, et portée de son compte : `shared` quand il travaille aussi
// pour une autre entreprise (son nom, sa photo et son rôle affiché ne se modifient alors pas d'ici).
async function loadEditableMember(tx, db, uid, projectCode, memberUid) {
  const context = await loadAdminContext(tx, db, uid, projectCode);
  const { project } = context;
  const userRef = db.collection("users").doc(memberUid);
  const user = (await tx.get(userRef)).data();
  const memberships = (await tx.get(db.collection("chantier_members")
    .where("userUid", "==", memberUid).where("status", "==", "approved"))).docs;
  const memberSnap = memberships.find(document => document.id === `${memberUid}_${projectCode}`);
  const member = memberSnap?.data();
  if (!user || user.status !== "approved" || !member || member.projectCode !== projectCode) {
    throw fail("not-found", "member-not-found", "Membre introuvable.");
  }
  requirePilotAuthority(context, member.terrainRole);
  const { companyId, company } = await loadProjectCompany(tx, db, project);
  if (member.chantierRole === "admin" || projectOwnerUids(project, company).includes(memberUid)
    || isCompanyAdminOf(user, company, companyId, memberUid)) {
    throw fail("permission-denied", "admin-protected", "Les droits d'un administrateur ne se modifient pas ici.");
  }
  const otherCodes = [...new Set(memberships.map(document => upper(document.data().projectCode)))]
    .filter(code => code && code !== projectCode && !code.includes("/"));
  const others = (await Promise.all(otherCodes.map(code => tx.get(db.collection("chantiers").doc(code)))))
    .filter(snapshot => snapshot.exists).map(snapshot => snapshot.data());
  const shared = (Boolean(clean(user.companyId)) && clean(user.companyId) !== companyId)
    || others.some(other => !sameOrganization(project, other));
  return { context, user, userRef, member, memberRef: memberSnap.ref, shared };
}

// { projectCode, userUid, role, canView…, canAddReclamation, canAddRequest? } : droits par module sur CE chantier,
// écrits sur l'adhésion. L'administrateur d'un chantier peut donc toujours restreindre un membre, même venu d'une
// autre entreprise, sans rien changer à ses autres chantiers. Le rôle affiché, lui, reste porté par le compte :
// il n'est changé que si la personne ne travaille pas ailleurs.
async function updateMemberPermissions(db, auth, data = {}) {
  const uid = requireUid(auth);
  const projectCode = requireProjectCode(data.projectCode);
  const memberUid = requireTarget(uid, data);
  const { role, ...access } = parseRoleAndPermissions(data,
    ACCESS_FIELDS.filter(key => !LATER_PERMISSIONS.includes(key) || typeof data[key] === "boolean"));

  return db.runTransaction(async tx => {
    const { user, userRef, member, memberRef, shared } = await loadEditableMember(tx, db, uid, projectCode, memberUid);
    // Tous les droits sont figés sur l'adhésion dès la première modification, y compris celui non envoyé.
    tx.update(memberRef, { ...effectiveAccess(member, user), ...access });
    const roleChanged = role !== clean(user.role);
    if (roleChanged && !shared) tx.update(userRef, { role });
    return { projectCode, userUid: memberUid, roleKept: roleChanged && shared };
  });
}

// { projectCode, userUid, name?, firstName?, photoURL?, notifTabs?, phone? } :
// coordonnées d'un membre, tenues par l'administrateur du chantier. Elles valent sur tous ses chantiers : refusé
// pour un administrateur et pour une personne qui travaille aussi pour une autre entreprise. Le mode repos (droit à la
// déconnexion) et le partage du numéro n'appartiennent qu'à la personne : toujours refusés ici.
async function updateMemberProfile(db, auth, data = {}) {
  const uid = requireUid(auth);
  const projectCode = requireProjectCode(data.projectCode);
  const memberUid = requireTarget(uid, data);
  if (data.sharePhone !== undefined || data.restModeEnabled !== undefined) {
    throw fail("permission-denied", "personal-setting", "Seule la personne concernée change ce réglage.");
  }
  const errors = [];
  const updates = {};
  const text = (key, max, required = false) => {
    if (data[key] === undefined) return;
    const value = typeof data[key] === "string" ? data[key].trim() : null;
    if (value === null || value.length > max || (required && !value)) errors.push(`${key}:invalid`);
    else updates[key] = value;
  };
  text("name", 100, true);
  text("firstName", 100);
  text("photoURL", 800000);
  if (updates.photoURL && !/^(data:image\/(png|jpeg|webp|gif);base64,|https:\/\/)/.test(updates.photoURL)) errors.push("photoURL:invalid");
  if (data.notifTabs !== undefined) {
    const tabs = data.notifTabs;
    if (!tabs || typeof tabs !== "object" || Array.isArray(tabs)
      || Object.entries(tabs).some(([key, value]) => !NOTIFICATION_TABS.includes(key) || typeof value !== "boolean")) errors.push("notifTabs:invalid");
    else updates.notifTabs = tabs;
  }
  const typedPhone = typeof data.phone === "string" ? data.phone.trim() : null;
  const phone = data.phone === undefined ? null : normalizeMobile(typedPhone);
  if (phone === "" && typedPhone !== "") errors.push("phone:invalid");
  if (errors.length || (!Object.keys(updates).length && phone === null)) {
    throw fail("invalid-argument", "invalid-profile", "Profil invalide.", { errors });
  }

  return db.runTransaction(async tx => {
    const { userRef, shared } = await loadEditableMember(tx, db, uid, projectCode, memberUid);
    if (shared) throw fail("permission-denied", "other-company-member", "Cette personne travaille aussi pour une autre entreprise.");
    if (Object.keys(updates).length) tx.update(userRef, updates);
    if (phone !== null) {
      tx.set(db.collection("userPrivateContacts").doc(memberUid), { phone, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    }
    return { projectCode, userUid: memberUid };
  });
}

module.exports = {
  canAdministerProject,
  isFullAdmin,
  loadAdminContext,
  loadEditableMember,
  createChantier,
  updateChantierDetails,
  setChantierArchived,
  createProjectTeam,
  archiveProjectTeam,
  updateMemberAssignment,
  revokeMember,
  updateMemberPermissions,
  updateMemberProfile,
  approveMember,
  assignInterim,
  endMission,
  promoteToEmployee,
  closeExpiredMissions,
  setChantierEntryPolicy,
  syncMembershipRequest,
};
