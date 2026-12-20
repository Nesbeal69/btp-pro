// Sas d'entrée par code chantier : affectations et vivier de l'entreprise.
//
// Affectation chantier = l'adhésion existante chantier_members/{uid}_{code}, avec des champs facultatifs :
//   assignmentType   « permanent » (salarié) | « interim » (intérimaire / mission) | « external »
//   assignmentStatus « active » | « ended » (mission clôturée)
//   startAt / endAt  dates facultatives (AAAA-MM-JJ)
// Correspondance avec les statuts d'adhésion : pending → pending, approved → active,
// revoked + assignmentStatus « ended » → ended, rejected / revoked → refused.
// Rétrocompatibilité : une adhésion sans assignmentType est un salarié (permanent) ; rien n'est migré,
// les anciens membres restent actifs et leur historique (pointages…) est intact.
//
// Seuls les salariés occupent une place de la formule (Essentiel : 5) ; intérimaires et externes non.
//
// Vivier de l'entreprise = companies/{id}.staff.{uid} : { role, status, since, name }, écrit
// uniquement par les Cloud Functions (le document entreprise est fermé en écriture par les règles).
// src/utils/projectAssignments.js en est la copie navigateur ; un test vérifie l'alignement.

const ASSIGNMENT_TYPES = Object.freeze(["permanent", "interim", "external"]);
const SEAT_TYPES = Object.freeze(["permanent"]);
const STAFF_ROLES = Object.freeze(["admin", "foreman", "employee"]);
const STAFF_STATUSES = Object.freeze(["active", "pending", "suspended"]);
const MAX_EXTRA_PROJECTS = 10;

const clean = value => String(value ?? "").trim();
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidDay(value) {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1
    && date.getUTCDate() === Number(match[3]);
}

// Type d'une adhésion ; absent ou inconnu → salarié (anciens membres).
function assignmentType(member) {
  const type = clean(member?.assignmentType).toLowerCase();
  return ASSIGNMENT_TYPES.includes(type) ? type : "permanent";
}

// Vue « affectation » d'une adhésion (modèle cible), sans écriture.
function assignmentOf(member) {
  const status = clean(member?.status).toLowerCase();
  const ended = clean(member?.assignmentStatus).toLowerCase() === "ended";
  return {
    type: assignmentType(member),
    status: status === "pending" ? "pending"
      : status === "approved" ? (ended ? "ended" : "active")
        : ended ? "ended" : "refused",
    startAt: isValidDay(clean(member?.startAt)) ? clean(member.startAt) : null,
    endAt: isValidDay(clean(member?.endAt)) ? clean(member.endAt) : null,
  };
}

// Place occupée dans la formule : adhésion approuvée, hors administrateur, salarié.
function countsAsSeat(member) {
  return clean(member?.status).toLowerCase() === "approved"
    && clean(member?.chantierRole).toLowerCase() !== "admin"
    && SEAT_TYPES.includes(assignmentType(member));
}

// Mission en cours (intérimaire / externe) : adhésion approuvée, hors administrateur, non close.
// Comptée dans le garde-fou Essentiel (maxMissionsPerProject).
function countsAsMission(member) {
  return clean(member?.status).toLowerCase() === "approved"
    && clean(member?.chantierRole).toLowerCase() !== "admin"
    && !SEAT_TYPES.includes(assignmentType(member))
    && clean(member?.assignmentStatus).toLowerCase() !== "ended";
}

// Décision de l'administrateur sur une demande. Sans type : salarié (comportement d'avant).
// extraProjectCodes : autres chantiers où affecter un salarié (1..N), jamais pour un intérimaire ici
// (son ajout / transfert passe par une action dédiée, réservée à l'administrateur).
function parseAssignmentRequest(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const rawType = clean(source.type).toLowerCase();
  const type = rawType || "permanent";
  const startAt = clean(source.startAt);
  const endAt = clean(source.endAt);
  const extras = Array.isArray(source.extraProjectCodes) ? source.extraProjectCodes : [];
  const extraProjectCodes = [...new Set(extras.map(code => clean(code).toUpperCase()).filter(Boolean))];
  const errors = [];
  if (!ASSIGNMENT_TYPES.includes(type)) errors.push("type:invalid");
  if (startAt && !isValidDay(startAt)) errors.push("startAt:invalid");
  if (endAt && !isValidDay(endAt)) errors.push("endAt:invalid");
  if (startAt && endAt && isValidDay(startAt) && isValidDay(endAt) && endAt < startAt) errors.push("endAt:beforeStart");
  // Intérim / mission : affectation bornée, date de fin obligatoire.
  if (ASSIGNMENT_TYPES.includes(type) && type !== "permanent" && !endAt) errors.push("endAt:required");
  if (type !== "permanent" && extraProjectCodes.length) errors.push("extraProjectCodes:permanentOnly");
  if (extraProjectCodes.length > MAX_EXTRA_PROJECTS) errors.push("extraProjectCodes:tooMany");
  if (extraProjectCodes.some(code => !/^[A-Z0-9_-]{3,40}$/.test(code))) errors.push("extraProjectCodes:invalid");
  return { values: { type, startAt, endAt, extraProjectCodes }, errors };
}

// Champs d'affectation écrits sur l'adhésion approuvée.
function assignmentFields({ type, startAt = "", endAt = "" }) {
  return {
    assignmentType: type,
    assignmentStatus: "active",
    startAt: type === "permanent" ? null : (startAt || null),
    endAt: type === "permanent" ? null : (endAt || null),
  };
}

// Vivier de l'entreprise : entrées enregistrées, plus le propriétaire et les administrateurs délégués
// (anciennes entreprises sans `staff`) comme administrateurs actifs.
function companyStaff(company) {
  const staff = company?.staff && typeof company.staff === "object" ? company.staff : {};
  const entries = new Map(Object.entries(staff)
    .filter(([uid, entry]) => clean(uid) && entry && typeof entry === "object")
    .map(([uid, entry]) => [uid, {
      uid,
      role: STAFF_ROLES.includes(clean(entry.role)) ? clean(entry.role) : "employee",
      status: STAFF_STATUSES.includes(clean(entry.status)) ? clean(entry.status) : "active",
      name: clean(entry.name),
      since: clean(entry.since) || null,
    }]));
  const admins = [clean(company?.ownerUid), ...(Array.isArray(company?.adminUids) ? company.adminUids.map(clean) : [])];
  for (const uid of admins) {
    if (uid && !entries.has(uid)) entries.set(uid, { uid, role: "admin", status: "active", name: "", since: null });
  }
  return [...entries.values()];
}

module.exports = {
  ASSIGNMENT_TYPES,
  SEAT_TYPES,
  STAFF_ROLES,
  STAFF_STATUSES,
  MAX_EXTRA_PROJECTS,
  isValidDay,
  assignmentType,
  assignmentOf,
  countsAsSeat,
  countsAsMission,
  parseAssignmentRequest,
  assignmentFields,
  companyStaff,
};
