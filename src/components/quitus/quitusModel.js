// Onglet Quitus : formulaires du chantier et quitus remplis (fonctions pures, sans Firebase).
// Indépendant du module Réhab : données partagées dans chantiers/{code}/quitusForms et chantiers/{code}/quitus.
// Un dossier = un formulaire : le quitus y est rattaché par `formId`, contrôlé par les règles Firestore.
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
  // « Levée de réclamation » ; la clé d'origine est gardée pour les quitus faits directement depuis ce modèle.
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
const templateOf = formId => TEMPLATE_IDS.find(id => templateFormId(id) === formId);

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
export const duplicateForm = (form, name) => ({ id: newId(), name: name.slice(0, LIMITS.formName), sections: freshSections(form.sections), ...(form.header ? { header: { ...form.header } } : {}) });
export const allFields = sections => (sections || []).flatMap(section => section.fields || []);

// --- En-tête du PDF, réglé par dossier -------------------------------------------------------------------------

export const HEADER_LIMITS = Object.freeze({ company: 120, address: 300, phone: 40, email: 120, siret: 40, extra: 500, title: 120, intro: 500, footer: 300 });
const COMPANY_KEYS = ['logo', 'company', 'address', 'phone', 'email', 'siret', 'extra'];
// Une image = un chemin : jamais remplacée ni supprimée, car un quitus signé peut y faire référence.
export const logoPath = (projectCode, formId, logoId) => `quitusLogos/${projectCode}/${formId}/${logoId}.jpg`;

// Valeurs renseignées seulement ; null si rien n'est personnalisé.
export function cleanHeader(header) {
  const result = {};
  for (const [key, max] of Object.entries(HEADER_LIMITS)) {
    const value = clean(header?.[key]).slice(0, max);
    if (value) result[key] = value;
  }
  if (clean(header?.logo)) result.logo = header.logo;
  if (header?.hideFooter === true) result.hideFooter = true;
  return Object.keys(result).length ? result : null;
}
export const hasCompanyInfo = header => COMPANY_KEYS.some(key => clean(header?.[key]));

// Entreprise et pied de page du dossier modifié le plus récemment, proposés quand on ajoute un en-tête (sans titre ni introduction).
export function companyHeader(forms, exceptId = '') {
  const [latest] = forms.filter(form => form.id !== exceptId && hasCompanyInfo(form.header)).sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
  if (!latest) return null;
  const { title: _title, intro: _intro, ...shared } = cleanHeader(latest.header);
  return shared;
}

// --- Modèles personnels, dans le profil (users/{uid}.quitusTemplates), donc disponibles sur tous les chantiers ----

export const MAX_TEMPLATES = 20;
// Sans le logo : son fichier appartient au chantier.
export function ownTemplate(form) {
  const { header, ...content } = cleanForm(form);
  const { logo: _logo, ...shared } = header || {};
  return { ...content, ...(Object.keys(shared).length ? { header: shared } : {}) };
}
export const ownTemplates = saved => Object.entries(saved && typeof saved === 'object' ? saved : {})
  .filter(([, item]) => typeof item?.name === 'string' && Array.isArray(item.sections))
  .map(([id, item]) => ({ ...item, id }))
  .sort((a, b) => a.name.localeCompare(b.name));
export const templateNamed = (templates, name) => templates.find(item => item.name.toLowerCase() === clean(name).toLowerCase());
// Nouveau dossier depuis un modèle personnel : l'en-tête reprend le logo déjà utilisé sur ce chantier.
export function formFromOwnTemplate(template, forms) {
  const form = duplicateForm(template, template.name);
  const logo = form.header && companyHeader(forms)?.logo;
  return logo ? { ...form, header: { ...form.header, logo } } : form;
}

// Lignes de l'entreprise, dans l'ordre d'affichage (PDF et aperçu).
export function headerLines(header, t) {
  const value = key => clean(header?.[key]);
  const split = key => value(key).split(/\r?\n/).map(clean).filter(Boolean);
  return [
    ...(value('company') ? [{ text: value('company'), bold: true }] : []),
    ...[
      ...split('address'),
      value('phone') && t('quitus.header.phoneLine', { value: value('phone') }),
      value('email'),
      value('siret') && t('quitus.header.siretLine', { value: value('siret') }),
      ...split('extra'),
    ].filter(Boolean).map(text => ({ text, bold: false })),
  ];
}

// Signé : en-tête copié à la signature, jamais celui d'aujourd'hui. Brouillon : en-tête actuel du dossier.
export const quitusHeader = (quitus, forms) => (quitus.status === 'signed' ? quitus.header : forms.find(form => form.id === quitus.formId)?.header) || null;

// Version enregistrée : textes nettoyés, options vides retirées.
export function cleanForm(form) {
  const header = cleanHeader(form.header);
  return {
    name: clean(form.name),
    ...(header ? { header } : {}),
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

// `origin` : réclamation d'où part le quitus, voir reclamationOrigin (utils/reclamationQuitus.js).
export const createQuitus = (form, origin = null) => ({
  id: newId(), formId: form.id, formName: form.name, sections: form.sections, title: '',
  place: Object.fromEntries(PLACE_FIELDS.map(key => [key, ''])), answers: {}, status: 'draft', revision: 0,
  ...(origin ? fromReclamation(form, origin) : {}),
});
// Tout reste modifiable : la description va dans le premier texte long du formulaire.
function fromReclamation(form, origin) {
  const description = allFields(form.sections).find(item => item.type === 'textarea');
  return {
    reclamationId: origin.id,
    title: origin.title.slice(0, LIMITS.title),
    place: Object.fromEntries(PLACE_FIELDS.map(key => [key, clean(origin.place[key]).slice(0, LIMITS.place)])),
    answers: description && origin.observation ? { [description.id]: origin.observation.slice(0, 5000) } : {},
  };
}
// Dossier « Réclamations », présent d'office sur chaque chantier sans être enregistré : il ne l'est que si un
// responsable le personnalise. Identifiant connu des règles Firestore. Les identifiants des champs sont fixes, pour que
// tous ses quitus partagent les mêmes colonnes. L'en-tête reprend celui de l'entreprise s'il existe déjà.
export const RECLAMATION_FORM_ID = 'reclamations';
export function withReclamationForm(forms, t) {
  if (forms.some(form => form.id === RECLAMATION_FORM_ID)) return forms;
  const { name: title, sections } = formFromTemplate('reserves', t);
  return [{
    id: RECLAMATION_FORM_ID, name: t('quitus.complaintFolder'), preset: true, header: { ...companyHeader(forms), title },
    sections: sections.map((section, at) => ({
      ...section, id: `reclamation-${at}`, fields: section.fields.map((item, index) => ({ ...item, id: `reclamation-${at}-${index}` })),
    })),
  }, ...forms];
}
// Dossier noté sur la réclamation, sinon celui désigné sur le chantier, sinon « Réclamations » ; null : à choisir.
export function reclamationForm(forms, folderId) {
  const active = activeForms(forms);
  return active.find(form => form.id === folderId) || active.find(form => form.forReclamations === true) || active.find(form => form.id === RECLAMATION_FORM_ID) || null;
}
// Travaux faits : dernier champ photo (« Photos après »), sinon le premier (« Photos avant »).
export const photoField = (quitus, after = false) => allFields(quitus.sections).filter(item => item.type === 'photo').at(after ? -1 : 0) || null;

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

export const quitusTitle = quitus => clean(quitus.title) || quitus.formName;

export const toMillis = value => (typeof value?.toMillis === 'function' ? value.toMillis() : value ? new Date(value).getTime() || 0 : 0);
const normalize = value => clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function filterQuitus(items, { search = '', status = 'all' } = {}) {
  const words = normalize(search).split(/\s+/).filter(Boolean);
  return items.filter(item => {
    if (status !== 'all' && item.status !== status) return false;
    const answers = Object.values(item.answers || {}).filter(answer => ['string', 'number'].includes(typeof answer) && !String(answer).startsWith('data:'));
    const text = normalize([item.id, item.title, item.formName, item.signerName, item.createdByName, ...PLACE_FIELDS.map(key => item.place?.[key]), ...answers].join(' '));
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

// --- Dossiers -----------------------------------------------------------------------------------------------

// Du plus récemment créé au plus ancien, puis par identifiant : ordre stable. Compléter ou signer un quitus ne le
// déplace pas (createdAt est figé par les règles Firestore).
export const byNewest = (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

// « Bât A », « bâtiment a » et « A » désignent le même lieu : le mot générique est retiré (4 langues de l'application).
const PLACE_WORDS = {
  building: /^(?:b[âa]timents?|b[âa]t|building|bldg|edif[íi]cio|ed|cl[ăa]direa?|cl)(?!\p{L})[\s.:_-]*/iu,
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

// Bâtiments déjà saisis, une seule écriture par bâtiment (la plus récente).
export const knownBuildings = items => groupBy([...items].sort(byNewest), buildingKey).filter(group => group.key)
  .map(group => shortPlace('building', group.items[0].place?.building)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

// Nom du dossier : modèle traduit, sinon nom actuel du formulaire, sinon nom gardé par le quitus le plus récent.
export function documentName(item, forms, t) {
  const template = templateOf(item.formId);
  return template ? t(`quitus.templates.${template}`) : forms.find(form => form.id === item.formId)?.name || item.formName;
}

export const folderKey = item => item.formId || item.formName;
// Dossiers du chantier, même vides : le quitus le plus récent d'abord, puis les dossiers vides par nom.
// state : 'active', 'archived', ou 'legacy' (quitus créé directement depuis un modèle, avant les dossiers obligatoires).
export function quitusFolders(items, forms, t) {
  const groups = new Map(groupBy([...items].sort(byNewest), folderKey).map(group => [group.key, group.items]));
  const known = new Set(forms.map(form => form.id));
  return [
    ...forms.map(form => ({ id: form.id, name: form.name, form, state: form.archived === true ? 'archived' : 'active', items: groups.get(form.id) || [] })),
    ...[...groups].filter(([id]) => !known.has(id)).map(([id, entries]) => ({ id, name: documentName(entries[0], forms, t), form: null, state: 'legacy', items: entries })),
  ].sort((a, b) => (a.items.length && b.items.length ? byNewest(a.items[0], b.items[0]) : b.items.length - a.items.length || a.name.localeCompare(b.name)));
}
export const activeForms = forms => forms.filter(form => form.archived !== true);
export const folderNameTaken = (forms, form) => activeForms(forms).some(other => other.id !== form.id && normalize(other.name) === normalize(form.name));

// --- Colonnes du tableau ----------------------------------------------------------------------------------------

// Début de l'identifiant du document, lisible au téléphone ; l'identifiant complet est dans le PDF.
export const shortId = id => String(id).replace(/-/g, '').slice(0, 8).toUpperCase();

const META_COLUMNS = ['id', 'createdBy', 'createdAt', 'status', 'title', 'client', 'building', 'floor', 'apartment', 'signerName', 'signedAt'];
const META_SHOWN = new Set(['id', 'createdBy', 'createdAt', 'status']);
export const SEARCH_COLUMNS = Object.freeze(['id', 'folder', 'title', 'client', 'createdBy', 'createdAt', 'status'].map(key => ({ key, shown: true })));
// Ancien modèle : chaque quitus a ses propres identifiants de champs, réunis ici par type et libellé.
const fieldKey = (item, formId) => (templateOf(formId) ? `f:${item.type}:${item.label}` : `f:${item.id}`);

// Métadonnées, champs actuels du formulaire, puis champs retirés du formulaire mais encore présents dans des quitus.
export function folderColumns(folder) {
  const fields = new Map();
  for (const sections of [folder.form?.sections, ...folder.items.map(item => item.sections)]) {
    for (const item of allFields(sections)) {
      const key = fieldKey(item, folder.id);
      if (!fields.has(key)) fields.set(key, { key, label: item.label, type: item.type, shown: true });
    }
  }
  return [...META_COLUMNS.map(key => ({ key, shown: META_SHOWN.has(key) })), ...fields.values()];
}
// `toggled` : colonnes dont l'affichage diffère du choix par défaut ; un champ ajouté au formulaire apparaît donc seul.
export const isColumnShown = (column, toggled) => column.key === 'id' || column.shown !== toggled.includes(column.key);
export const toggleColumn = (toggled, key) => (toggled.includes(key) ? toggled.filter(entry => entry !== key) : [...toggled, key]);

// { item, answer } du champ affiché dans une colonne, ou null si ce quitus ne l'a pas.
export function columnAnswer(quitus, column) {
  const item = allFields(quitus.sections).find(entry => fieldKey(entry, quitus.formId) === column.key);
  return item ? { item, answer: quitus.answers?.[item.id] } : null;
}

// Préférences de colonnes (users/{uid}.quitusColumns) : { version, updatedAt, folders: { [dossier]: [colonnes] } }.
export const MAX_COLUMN_FOLDERS = 100;
export function readColumnPrefs(value) {
  const folders = value?.folders && typeof value.folders === 'object' ? value.folders : {};
  return {
    version: 1,
    updatedAt: Number.isInteger(value?.updatedAt) ? value.updatedAt : 0,
    folders: Object.fromEntries(Object.entries(folders).filter(([, keys]) => Array.isArray(keys)).map(([id, keys]) => [id, keys.filter(key => typeof key === 'string')])),
  };
}
export function withFolderColumns(prefs, id, toggled, now) {
  const others = Object.entries(prefs.folders).filter(([key]) => key !== id);
  return {
    version: 1,
    updatedAt: Math.max(now, prefs.updatedAt + 1),
    folders: Object.fromEntries(toggled.length ? [...others.slice(1 - MAX_COLUMN_FOLDERS), [id, toggled]] : others),
  };
}

export const canDeleteQuitus = (item, { uid, canManage, readOnly }) => !readOnly && item.status === 'draft' && (canManage || item.createdBy === uid);
