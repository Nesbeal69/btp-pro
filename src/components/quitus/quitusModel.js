// Onglet Quitus : formulaires du chantier et quitus remplis (fonctions pures, sans Firebase).
// Indépendant du module Réhab : données partagées dans chantiers/{code}/quitusForms et chantiers/{code}/quitus.
// Un quitus garde une copie des sections du formulaire : modifier le formulaire ne change pas les quitus existants.

export const FIELD_TYPES = Object.freeze(['text', 'textarea', 'choice', 'check', 'number', 'datetime', 'photo', 'signature']);
export const LIMITS = Object.freeze({
  sections: 20, fields: 80, options: 20, photos: 20, formName: 120, label: 160, title: 160, place: 120, signerName: 120,
  signature: 200000, document: 900000,
});
export const PLACE_FIELDS = Object.freeze(['client', 'building', 'floor', 'apartment']);
export const PAGE_SIZE = 50;

export const newId = () => globalThis.crypto.randomUUID();
const clean = value => String(value ?? '').trim();

// --- Formulaires -----------------------------------------------------------------------------------------

export const createField = (type, t) => ({
  id: newId(), type, label: '', required: false,
  ...(type === 'choice' ? { options: ['ok', 'reserve', 'na'].map(key => t(`quitus.options.${key}`)) } : {}),
});
export const createSection = (title = '') => ({ id: newId(), title, fields: [] });
export const createForm = t => ({ id: newId(), name: '', sections: [createSection(t('quitus.editor.sectionName', { number: 1 }))] });

const field = (type, label, extra = {}) => ({ type, label, ...extra });
// Modèles prêts à l'emploi : libellés dans translations.js (quitus.templates.<id>).
const TEMPLATES = {
  reception: [
    ['works', [field('textarea', 'description', { required: true }), field('choice', 'state', { required: true, options: ['compliant', 'reserve'] }), field('textarea', 'reserves'), field('photo', 'photos')]],
    ['site', [field('check', 'clean'), field('check', 'explained')]],
  ],
  reserves: [
    ['reserve', [field('textarea', 'reserveInitial', { required: true }), field('photo', 'photosBefore')]],
    ['lifting', [field('textarea', 'description', { required: true }), field('datetime', 'date'), field('choice', 'reserveLifted', { required: true, options: ['yes', 'partly', 'no'] }), field('photo', 'photosAfter')]],
  ],
  intervention: [
    ['intervention', [field('datetime', 'date', { required: true }), field('text', 'workers'), field('textarea', 'description', { required: true }), field('number', 'hours')]],
    ['result', [field('choice', 'result', { required: true, options: ['done', 'toResume'] }), field('textarea', 'comments'), field('photo', 'photos')]],
  ],
  inventory: [
    ['before', [field('choice', 'floors', { options: ['ok', 'reserve', 'na'] }), field('choice', 'walls', { options: ['ok', 'reserve', 'na'] }), field('choice', 'joinery', { options: ['ok', 'reserve', 'na'] }), field('choice', 'equipment', { options: ['ok', 'reserve', 'na'] })]],
    ['remarks', [field('textarea', 'comments'), field('photo', 'photos')]],
  ],
};
export const TEMPLATE_IDS = Object.freeze(Object.keys(TEMPLATES));
export const templateFormId = id => `template-${id}`;

export function formFromTemplate(id, t) {
  return {
    id: templateFormId(id),
    name: t(`quitus.templates.${id}`),
    sections: TEMPLATES[id].map(([title, fields]) => ({
      id: newId(),
      title: t(`quitus.templateSections.${title}`),
      fields: fields.map(({ type, label, required = false, options }) => ({
        id: newId(), type, required, label: t(`quitus.templateFields.${label}`),
        ...(options ? { options: options.map(key => t(`quitus.options.${key}`)) } : {}),
      })),
    })),
  };
}

const freshSections = sections => sections.map(section => ({
  ...section, id: newId(), fields: section.fields.map(item => ({ ...item, id: newId(), ...(item.options ? { options: [...item.options] } : {}) })),
}));
export const duplicateForm = (form, name) => ({ id: newId(), name: name.slice(0, LIMITS.formName), sections: freshSections(form.sections) });
export const allFields = sections => (sections || []).flatMap(section => section.fields || []);

// Version enregistrée : textes nettoyés, options vides retirées.
export function cleanForm(form) {
  return {
    name: clean(form.name),
    sections: form.sections.map(section => ({
      id: section.id,
      title: clean(section.title),
      fields: section.fields.map(item => ({
        id: item.id, type: item.type, label: clean(item.label), required: item.required === true,
        ...(item.type === 'choice' ? { options: (item.options || []).map(clean).filter(Boolean) } : {}),
      })),
    })),
  };
}

// Code d'erreur (quitus.errors.<code>), ou '' si le formulaire peut être enregistré.
export function formError(form) {
  const { name, sections } = cleanForm(form);
  const fields = allFields(sections);
  if (!name || name.length > LIMITS.formName) return 'formName';
  if (!fields.length) return 'noField';
  if (sections.length > LIMITS.sections || fields.length > LIMITS.fields) return 'formTooLong';
  if (sections.some(section => !section.title || section.title.length > LIMITS.label)) return 'sectionTitle';
  if (fields.some(item => !item.label || item.label.length > LIMITS.label)) return 'fieldLabel';
  if (fields.some(item => item.type === 'choice'
    && (item.options.length < 2 || item.options.length > LIMITS.options || new Set(item.options).size !== item.options.length))) return 'fieldOptions';
  return '';
}

// --- Éditeur : opérations sur les sections ------------------------------------------------------------------

export const patchSection = (sections, id, changes) => sections.map(section => (section.id === id ? { ...section, ...changes } : section));
export const patchField = (sections, id, changes) => sections.map(section => ({
  ...section, fields: section.fields.map(item => (item.id === id ? { ...item, ...changes } : item)),
}));
export const removeField = (sections, id) => sections.map(section => ({ ...section, fields: section.fields.filter(item => item.id !== id) }));
export const insertField = (sections, sectionId, index, item) => sections.map(section => (section.id === sectionId
  ? { ...section, fields: [...section.fields.slice(0, index), item, ...section.fields.slice(index)] }
  : section));

export function fieldPosition(sections, id) {
  for (const section of sections) {
    const index = section.fields.findIndex(item => item.id === id);
    if (index >= 0) return { sectionId: section.id, index };
  }
  return null;
}

// `index` : place visée, comptée avant de retirer le champ de sa position actuelle.
export function moveField(sections, id, sectionId, index) {
  const from = fieldPosition(sections, id);
  if (!from || !sections.some(section => section.id === sectionId)) return sections;
  const target = from.sectionId === sectionId && from.index < index ? index - 1 : index;
  if (from.sectionId === sectionId && from.index === target) return sections;
  const item = allFields(sections).find(entry => entry.id === id);
  return insertField(removeField(sections, id), sectionId, target, item);
}

// Flèches : un cran plus haut ou plus bas, en passant d'une section à l'autre aux extrémités.
export function stepField(sections, id, step) {
  const from = fieldPosition(sections, id);
  if (!from) return sections;
  const at = sections.findIndex(section => section.id === from.sectionId);
  const next = from.index + step;
  if (next >= 0 && next < sections[at].fields.length) return moveField(sections, id, from.sectionId, step > 0 ? next + 1 : next);
  const neighbour = sections[at + step];
  return neighbour ? moveField(sections, id, neighbour.id, step > 0 ? 0 : neighbour.fields.length) : sections;
}

export function stepSection(sections, id, step) {
  const at = sections.findIndex(section => section.id === id);
  const to = at + step;
  if (at < 0 || to < 0 || to >= sections.length) return sections;
  const next = [...sections];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

export function duplicateField(sections, id) {
  const from = fieldPosition(sections, id);
  if (!from) return sections;
  const item = allFields(sections).find(entry => entry.id === id);
  return insertField(sections, from.sectionId, from.index + 1, { ...item, id: newId(), ...(item.options ? { options: [...item.options] } : {}) });
}

// Annuler / rétablir. `group` : une suite de frappes dans le même champ ne compte que pour une étape.
export const startHistory = present => ({ past: [], present, future: [], group: '' });
export function pushHistory(history, present, group = '') {
  if (present === history.present) return history;
  if (group && group === history.group) return { ...history, present, future: [] };
  return { past: [...history.past, history.present].slice(-50), present, future: [], group };
}
export function undo(history) {
  if (!history.past.length) return history;
  return { past: history.past.slice(0, -1), present: history.past.at(-1), future: [history.present, ...history.future], group: '' };
}
export function redo(history) {
  if (!history.future.length) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1), group: '' };
}

// --- Quitus remplis -------------------------------------------------------------------------------------------

export const createQuitus = form => ({
  id: newId(), formId: form.id, formName: form.name, sections: form.sections, title: '',
  place: Object.fromEntries(PLACE_FIELDS.map(key => [key, ''])), answers: {}, status: 'draft', revision: 0,
});

export function isAnswered(item, answer) {
  if (item.type === 'check') return answer === true;
  if (item.type === 'photo') return Array.isArray(answer) && answer.length > 0;
  return clean(answer) !== '';
}

export const missingFields = quitus => allFields(quitus.sections).filter(item => item.required && !isAnswered(item, quitus.answers?.[item.id]));

// Réponses enregistrées : champs connus du formulaire seulement ; photo = { id, path }, sans le fichier.
export function cleanAnswers(sections, answers) {
  const result = {};
  for (const item of allFields(sections)) {
    const answer = answers?.[item.id];
    if (!isAnswered(item, answer)) continue;
    if (item.type === 'check') result[item.id] = true;
    else if (item.type === 'photo') result[item.id] = answer.map(({ id, path }) => ({ id, path }));
    else result[item.id] = item.type === 'signature' ? answer : clean(answer);
  }
  return result;
}

export const photosOf = quitus => allFields(quitus.sections)
  .filter(item => item.type === 'photo').flatMap(item => quitus.answers?.[item.id] || []);
export const photoPath = (projectCode, quitusId, photoId) => `quitus/${projectCode}/${quitusId}/${photoId}.jpg`;

export function placeLabel(place = {}, t) {
  return ['building', 'floor', 'apartment'].filter(key => clean(place[key]))
    .map(key => t(`quitus.placeShort.${key}`, { value: shortPlace(key, place[key]) })).join(', ');
}

export const quitusTitle = quitus => clean(quitus.title) || quitus.formName;

export const toMillis = value => (typeof value?.toMillis === 'function' ? value.toMillis() : value ? new Date(value).getTime() || 0 : 0);
const normalize = value => clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function filterQuitus(items, { search = '', status = 'all' } = {}) {
  const words = normalize(search).split(/\s+/).filter(Boolean);
  return items.filter(item => {
    if (status !== 'all' && item.status !== status) return false;
    const text = normalize([item.title, item.formName, item.signerName, item.createdByName, ...PLACE_FIELDS.map(key => item.place?.[key])].join(' '));
    return words.every(word => text.includes(word));
  }).sort(byNewest);
}

// Contenu enregistré, tel qu'il est lu dans Firestore : photos sans leur fichier, sinon elles seraient renvoyées.
export const savedQuitus = (quitus, revision, signed = {}) => ({
  ...quitus, title: clean(quitus.title), answers: cleanAnswers(quitus.sections, quitus.answers), revision, updatedAt: new Date(), ...signed,
});
// Seule la première page est suivie en direct : un quitus plus ancien est remplacé ici après son enregistrement.
// Une version déjà reçue de Firestore (même révision ou plus récente) est gardée.
export function applySaved(items, saved) {
  const current = items.get(saved.id);
  if (!current || current.revision >= saved.revision) return items;
  return new Map(items).set(saved.id, { ...current, ...saved });
}

// --- Classement -----------------------------------------------------------------------------------------------

// Du plus récemment créé au plus ancien, puis par identifiant : ordre stable. Compléter ou signer un quitus ne le
// déplace pas (createdAt est figé par les règles Firestore).
export const byNewest = (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

// « Bât A », « bâtiment a » et « A » désignent le même lieu : le mot générique est retiré (4 langues de l'application).
const PLACE_WORDS = {
  building: /^(?:b[âa]timents?|b[âa]t|building|bldg|edif[íi]cio|ed|cl[ăa]direa?|cl)(?!\p{L})[\s.:_-]*/iu,
  apartment: /^(?:appartement|appart|appt|apt|app|ap|logement|logt|lgt|log|unit|flat|fra[çc][ãa]o|fr|apartament(?:ul)?)(?!\p{L})[\s.:_-]*/iu,
};
const NUMBER_SIGN = /^n[°ºo]\.?\s*(?=\d)/i;
export function shortPlace(kind, value) {
  const raw = clean(value).normalize('NFC');
  const short = (PLACE_WORDS[kind] ? raw.replace(PLACE_WORDS[kind], '') : raw).replace(NUMBER_SIGN, '').trim() || raw;
  return short.length <= 3 ? short.toUpperCase() : short;
}
// Clé de regroupement : sans mot générique, accents, casse ni ponctuation. '' = non renseigné.
export const placeKey = (kind, value) => normalize(shortPlace(kind, value)).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// `items` déjà triés par byNewest : chaque groupe prend la place de son quitus le plus récent.
function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (groups.has(key)) groups.get(key).push(item);
    else groups.set(key, [item]);
  }
  return [...groups].map(([key, entries]) => ({ key, items: entries }));
}
const buildingKey = item => placeKey('building', item.place?.building);
const apartmentKey = item => placeKey('apartment', item.place?.apartment);
const named = kind => group => ({ ...group, name: shortPlace(kind, group.items[0].place?.[kind]) });

// Dossier (formulaire d'origine) > bâtiment > logement.
export const quitusByDocument = items => groupBy([...items].sort(byNewest), item => item.formId || item.formName)
  .map(folder => ({
    ...folder,
    buildings: groupBy(folder.items, buildingKey).map(named('building'))
      .map(building => ({ ...building, units: groupBy(building.items, apartmentKey).map(named('apartment')) })),
  }));

// Tous les documents d'un même logement ensemble.
export const quitusByUnit = items => groupBy([...items].sort(byNewest), item => JSON.stringify([buildingKey(item), apartmentKey(item)]));

// Bâtiments déjà saisis, une seule écriture par bâtiment (la plus récente).
export const knownBuildings = items => groupBy([...items].sort(byNewest), buildingKey).filter(group => group.key)
  .map(named('building')).map(group => group.name).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

// Nom du dossier : modèle traduit, sinon nom actuel du formulaire, sinon nom gardé par le quitus le plus récent.
export function documentName(item, forms, t) {
  const template = TEMPLATE_IDS.find(id => templateFormId(id) === item.formId);
  return template ? t(`quitus.templates.${template}`) : forms.find(form => form.id === item.formId)?.name || item.formName;
}

export const canDeleteQuitus = (item, { uid, canManage, readOnly }) => !readOnly && item.status === 'draft' && (canManage || item.createdBy === uid);
