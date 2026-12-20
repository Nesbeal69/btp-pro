// Informations d'un chantier saisies à la création ou corrigées par l'administrateur.
// Publiques (lisibles par tous les membres, sur chantiers/{code}) : nom, ville, adresse, type, dates.
// Réservées à l'administrateur (chantier_private/{code}) : maître d'ouvrage / client, référence interne.
// src/utils/chantierDetails.js en est la copie navigateur ; un test vérifie qu'elles restent alignées.

const PROJECT_TYPES = Object.freeze([
  "gros_oeuvre", "second_oeuvre", "tous_corps_etat", "renovation", "vrd_tp", "maintenance", "autre",
]);

const DETAIL_LIMITS = Object.freeze({
  name: 120, city: 80, address: 200, clientName: 120, reference: 60, teamName: 80, teamSpecialty: 80,
  exportName: 120, notes: 1000,
});

const PUBLIC_FIELDS = Object.freeze(["city", "address", "projectType", "plannedStartDate", "plannedEndDate"]);
const PRIVATE_FIELDS = Object.freeze(["clientName", "reference"]);
// Facultatifs, publics : nom d'opération / groupement prioritaire sur l'en-tête des exports, et notes
// du chantier (accès, consignes, horaires types). Modifiés seulement quand ils sont envoyés.
const OPTIONAL_PUBLIC_FIELDS = Object.freeze(["exportName", "notes"]);

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
// Notes : retours à la ligne conservés (3 lignes vides au plus réduites à une), espaces simplifiés.
const cleanNotes = value => String(value ?? "")
  .replace(/\r\n?/g, "\n")
  .split("\n")
  .map(line => line.replace(/[ \t]+/g, " ").trim())
  .join("\n")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

function isValidDate(value) {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1])
    && date.getUTCMonth() === Number(match[2]) - 1
    && date.getUTCDate() === Number(match[3])
    && Number(match[1]) >= 2000 && Number(match[1]) <= 2100;
}

// Renvoie { values, errors } ; `values` contient tous les champs (chaîne vide = non renseigné).
// errors : liste de « champ:motif » (ex. « name:required », « plannedEndDate:beforeStart »).
function parseChantierDetails(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const values = {
    name: clean(source.name),
    city: clean(source.city),
    address: clean(source.address),
    clientName: clean(source.clientName),
    reference: clean(source.reference),
    projectType: clean(source.projectType).toLowerCase(),
    plannedStartDate: clean(source.plannedStartDate),
    plannedEndDate: clean(source.plannedEndDate),
    exportName: clean(source.exportName),
    notes: cleanNotes(source.notes),
  };
  const errors = [];
  if (!values.name) errors.push("name:required");
  for (const key of ["name", "city", "address", "clientName", "reference", "exportName", "notes"]) {
    if (values[key].length > DETAIL_LIMITS[key]) errors.push(`${key}:tooLong`);
  }
  if (values.projectType && !PROJECT_TYPES.includes(values.projectType)) errors.push("projectType:invalid");
  for (const key of ["plannedStartDate", "plannedEndDate"]) {
    if (values[key] && !isValidDate(values[key])) errors.push(`${key}:invalid`);
  }
  if (values.plannedStartDate && values.plannedEndDate
    && isValidDate(values.plannedStartDate) && isValidDate(values.plannedEndDate)
    && values.plannedEndDate < values.plannedStartDate) {
    errors.push("plannedEndDate:beforeStart");
  }
  return { values, errors };
}

// Première équipe facultative : null si absente, sinon { values: { name, specialty }, errors }.
function parseFirstTeam(input) {
  if (input == null || input === false) return null;
  const name = clean(input?.name);
  const specialty = clean(input?.specialty);
  const errors = [];
  if (!name) errors.push("teamName:required");
  if (name.length > DETAIL_LIMITS.teamName) errors.push("teamName:tooLong");
  if (specialty.length > DETAIL_LIMITS.teamSpecialty) errors.push("teamSpecialty:tooLong");
  return { values: { name, specialty }, errors };
}

module.exports = {
  PROJECT_TYPES,
  DETAIL_LIMITS,
  PUBLIC_FIELDS,
  PRIVATE_FIELDS,
  OPTIONAL_PUBLIC_FIELDS,
  isValidDate,
  parseChantierDetails,
  parseFirstTeam,
};
