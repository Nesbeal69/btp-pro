// Informations d'un chantier — copie navigateur de functions/chantierDetails.js (le serveur valide
// de toute façon). Sert à afficher les erreurs sous chaque champ avant l'envoi.
// src/utils/chantierDetails.test.js vérifie que les deux copies restent alignées.

export const PROJECT_TYPES = Object.freeze([
  'gros_oeuvre', 'second_oeuvre', 'tous_corps_etat', 'renovation', 'vrd_tp', 'maintenance', 'autre',
]);

export const DETAIL_LIMITS = Object.freeze({
  name: 120, city: 80, address: 200, clientName: 120, reference: 60, teamName: 80, teamSpecialty: 80,
  exportName: 120, notes: 1000,
});

export const PUBLIC_FIELDS = Object.freeze(['city', 'address', 'projectType', 'plannedStartDate', 'plannedEndDate']);
export const PRIVATE_FIELDS = Object.freeze(['clientName', 'reference']);
// Facultatifs, publics : nom d'opération / groupement prioritaire sur l'en-tête des exports, et notes
// du chantier (accès, consignes, horaires types). Modifiés seulement quand ils sont envoyés.
export const OPTIONAL_PUBLIC_FIELDS = Object.freeze(['exportName', 'notes']);

export const EMPTY_CHANTIER_DETAILS = Object.freeze({
  name: '', city: '', address: '', clientName: '', reference: '', projectType: '', plannedStartDate: '', plannedEndDate: '',
  exportName: '', notes: '',
});

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
// Notes : retours à la ligne conservés (3 lignes vides au plus réduites à une), espaces simplifiés.
const cleanNotes = value => String(value ?? '')
  .replace(/\r\n?/g, '\n')
  .split('\n')
  .map(line => line.replace(/[ \t]+/g, ' ').trim())
  .join('\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

export function isValidDate(value) {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1])
    && date.getUTCMonth() === Number(match[2]) - 1
    && date.getUTCDate() === Number(match[3])
    && Number(match[1]) >= 2000 && Number(match[1]) <= 2100;
}

export function parseChantierDetails(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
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
  if (!values.name) errors.push('name:required');
  for (const key of ['name', 'city', 'address', 'clientName', 'reference', 'exportName', 'notes']) {
    if (values[key].length > DETAIL_LIMITS[key]) errors.push(`${key}:tooLong`);
  }
  if (values.projectType && !PROJECT_TYPES.includes(values.projectType)) errors.push('projectType:invalid');
  for (const key of ['plannedStartDate', 'plannedEndDate']) {
    if (values[key] && !isValidDate(values[key])) errors.push(`${key}:invalid`);
  }
  if (values.plannedStartDate && values.plannedEndDate
    && isValidDate(values.plannedStartDate) && isValidDate(values.plannedEndDate)
    && values.plannedEndDate < values.plannedStartDate) {
    errors.push('plannedEndDate:beforeStart');
  }
  return { values, errors };
}

export function parseFirstTeam(input) {
  if (input == null || input === false) return null;
  const name = clean(input?.name);
  const specialty = clean(input?.specialty);
  const errors = [];
  if (!name) errors.push('teamName:required');
  if (name.length > DETAIL_LIMITS.teamName) errors.push('teamName:tooLong');
  if (specialty.length > DETAIL_LIMITS.teamSpecialty) errors.push('teamSpecialty:tooLong');
  return { values: { name, specialty }, errors };
}

// « champ:motif »[] → { champ: motif } (premier motif par champ), pour l'affichage sous les champs.
export function fieldErrors(errors) {
  const result = {};
  for (const entry of errors || []) {
    const [field, reason] = String(entry).split(':');
    if (field && !result[field]) result[field] = reason || 'invalid';
  }
  return result;
}

// Message traduit d'un motif d'erreur (« required », « tooLong »…) ; chaîne vide sans erreur.
export function detailErrorText(t, reason) {
  return reason ? t(`projectForm.errors.${reason}`) : '';
}

// Informations publiques d'un chantier, pour le formulaire (champs absents = vides).
export function chantierDetailsFromProject(project, privateDetails = {}) {
  return {
    ...EMPTY_CHANTIER_DETAILS,
    name: clean(project?.name),
    ...Object.fromEntries(PUBLIC_FIELDS.map(key => [key, clean(project?.[key])])),
    exportName: clean(project?.exportName),
    notes: cleanNotes(project?.notes),
    ...Object.fromEntries(PRIVATE_FIELDS.map(key => [key, clean(privateDetails?.[key])])),
  };
}
