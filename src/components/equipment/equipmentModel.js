// Logique pure de l'onglet Outillage : lecture compatible avec les anciennes données,
// regroupement par modèle, filtres et construction des écritures Firestore.

import { getTodayDateString } from '../../utils/localDate.js';
export const CONDITIONS = Object.freeze({
  OK: 'ok',
  BROKEN: 'broken',
  REPAIR: 'repair',
  MISSING: 'missing',
});
export const PROBLEM_CONDITIONS = Object.freeze([CONDITIONS.BROKEN, CONDITIONS.REPAIR, CONDITIONS.MISSING]);
export const CONDITION_VALUES = Object.freeze([CONDITIONS.OK, ...PROBLEM_CONDITIONS]);

// Valeurs historiques du champ `status`, toujours écrites pour les anciennes versions de l'application.
export const LEGACY_STATUS = Object.freeze({
  AVAILABLE: 'Disponible',
  ASSIGNED: 'Attribué',
  IN_SERVICE: 'En service',
  REVISION: 'En révision',
});

export const EVENT_TYPES = Object.freeze({
  CREATED: 'created',
  ASSIGNED: 'assigned',
  RETURNED: 'returned',
  CONDITION: 'condition',
  NOTE: 'note',
  EDITED: 'edited',
  ARCHIVED: 'archived',
  RESTORED: 'restored',
});

export const HOLDER_KINDS = Object.freeze({ DEPOT: 'depot', TEAM: 'team', MEMBER: 'member', OTHER: 'other' });
export const STATUS_FILTERS = Object.freeze(['all', 'assigned', 'free', 'problems']);
export const MAX_NOTE_LENGTH = 500;
export const DEPOT_LABEL = 'Dépôt Central';

const DEPOT_TEXTS = new Set(['', 'dépôt central', 'depot central', 'dépôt', 'depot', 'libre']);

export const normalizeText = value => String(value ?? '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .trim()
  .toLocaleLowerCase('fr')
  .replace(/\s+/g, ' ');

const cleanId = value => {
  const text = String(value ?? '').trim();
  return text || null;
};

export const memberUid = member => cleanId(member?.uid || member?.firestoreId);
export const memberName = member => `${member?.firstName || ''} ${member?.name || ''}`.trim();

export const toolTeamId = tool => cleanId(
  Object.prototype.hasOwnProperty.call(tool || {}, 'teamId') ? tool.teamId : tool?.assignedTeamId
);
export const toolAssignedUid = tool => cleanId(
  Object.prototype.hasOwnProperty.call(tool || {}, 'assignedUid') ? tool.assignedUid : tool?.assignedUserId
);

export const isDepotText = value => DEPOT_TEXTS.has(normalizeText(value));

/** Un outil est au dépôt quand aucune équipe ni personne ne le détient, y compris dans l'ancien texte libre. */
export const isStrictDepot = tool => !toolTeamId(tool) && !toolAssignedUid(tool) && isDepotText(tool?.assignedTo);

export function toolCondition(tool) {
  if (CONDITION_VALUES.includes(tool?.condition)) return tool.condition;
  return tool?.status === LEGACY_STATUS.REVISION ? CONDITIONS.REPAIR : CONDITIONS.OK;
}

export const isProblem = condition => PROBLEM_CONDITIONS.includes(condition);

export function buildDirectory({ members = [], teams = [] } = {}) {
  const membersByUid = new Map();
  const membersByName = new Map();
  members.forEach(member => {
    const uid = memberUid(member);
    if (!uid) return;
    membersByUid.set(uid, member);
    const fullName = normalizeText(memberName(member));
    if (fullName && !membersByName.has(fullName)) membersByName.set(fullName, member);
  });
  const teamsById = new Map();
  const teamsByName = new Map();
  teams.forEach(team => {
    const id = cleanId(team?.firestoreId || team?.teamId);
    if (!id) return;
    teamsById.set(id, team);
    const name = normalizeText(team.name);
    if (name && !teamsByName.has(name)) teamsByName.set(name, team);
  });
  return { membersByUid, membersByName, teamsById, teamsByName };
}

/**
 * Détenteur d'un outil : personne, équipe ou dépôt. Les anciennes affectations en texte libre
 * sont rattachées au membre ou à l'équipe portant ce nom quand il existe.
 */
export function resolveHolder(tool, directory) {
  const { membersByUid, membersByName, teamsById, teamsByName } = directory;
  const uid = toolAssignedUid(tool);
  const teamId = toolTeamId(tool);
  const legacyText = String(tool?.assignedTo || '').trim();
  const teamName = id => teamsById.get(id)?.name || null;

  if (uid) {
    const member = membersByUid.get(uid);
    const memberTeamId = teamId || cleanId(member?.teamId);
    return {
      kind: HOLDER_KINDS.MEMBER,
      uid,
      teamId: memberTeamId,
      teamName: memberTeamId ? teamName(memberTeamId) : null,
      name: member ? memberName(member) : (legacyText && !isDepotText(legacyText) ? legacyText : null),
      key: `member:${uid}`,
      legacy: false,
    };
  }
  if (teamId) {
    return { kind: HOLDER_KINDS.TEAM, uid: null, teamId, teamName: teamName(teamId), name: teamName(teamId), key: `team:${teamId}`, legacy: false };
  }
  if (isDepotText(legacyText)) {
    return { kind: HOLDER_KINDS.DEPOT, uid: null, teamId: null, teamName: null, name: null, key: 'depot', legacy: false };
  }
  const member = membersByName.get(normalizeText(legacyText));
  if (member) {
    const memberId = memberUid(member);
    const memberTeamId = cleanId(member.teamId);
    return {
      kind: HOLDER_KINDS.MEMBER,
      uid: memberId,
      teamId: memberTeamId,
      teamName: memberTeamId ? teamName(memberTeamId) : null,
      name: memberName(member),
      key: `member:${memberId}`,
      legacy: true,
    };
  }
  const team = teamsByName.get(normalizeText(legacyText));
  if (team) {
    const id = cleanId(team.firestoreId || team.teamId);
    return { kind: HOLDER_KINDS.TEAM, uid: null, teamId: id, teamName: team.name, name: team.name, key: `team:${id}`, legacy: true };
  }
  return { kind: HOLDER_KINDS.OTHER, uid: null, teamId: null, teamName: null, name: legacyText, key: `other:${normalizeText(legacyText)}`, legacy: true };
}

const parseTime = value => {
  if (value == null) return 0;
  if (typeof value?.toDate === 'function') return value.toDate().getTime();
  if (typeof value === 'number') return value;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : 0;
};

/** Moment d'une entrée d'historique, y compris pour les anciennes notes `{id: Date.now(), date}`. */
export function eventTime(entry) {
  const at = parseTime(entry?.at);
  if (at) return at;
  const numericId = Number(entry?.id);
  if (Number.isFinite(numericId) && numericId > 1e12 && numericId < 1e14) return numericId;
  return parseTime(entry?.date);
}

/** Historique d'un outil, du plus récent au plus ancien. */
export function toolHistory(tool) {
  const notes = Array.isArray(tool?.notes) ? tool.notes : [];
  return notes
    .map((entry, index) => ({ ...entry, key: `${entry?.id ?? 'entry'}-${index}`, time: eventTime(entry), index }))
    .sort((a, b) => (b.time - a.time) || (a.index - b.index));
}

export function lastEvent(tool) {
  return toolHistory(tool)[0] || null;
}

export function duplicateSerials(tools) {
  const counts = new Map();
  tools.forEach(tool => {
    const serial = normalizeText(tool?.id);
    if (serial) counts.set(serial, (counts.get(serial) || 0) + 1);
  });
  return new Set([...counts].filter(([, count]) => count > 1).map(([serial]) => serial));
}

export const isArchived = tool => Boolean(tool?.archivedAt);
// Prêt temporaire en cours (functions/equipmentAdmin.js) : l'outil est verrouillé côté navigateur.
export const activeLoan = tool => (tool?.loan?.active === true ? tool.loan : null);

/** Vue enrichie d'un outil : détenteur, état et dernier mouvement. */
export function describeTool(tool, directory, duplicates = new Set()) {
  const holder = resolveHolder(tool, directory);
  const condition = toolCondition(tool);
  return {
    tool,
    id: tool.firestoreId,
    serial: String(tool.id || '').trim(),
    name: String(tool.name || '').trim(),
    brand: String(tool.brand || '').trim(),
    category: String(tool.category || '').trim(),
    holder,
    condition,
    assigned: holder.kind !== HOLDER_KINDS.DEPOT,
    free: holder.kind === HOLDER_KINDS.DEPOT && condition === CONDITIONS.OK,
    problem: isProblem(condition),
    duplicateSerial: duplicates.has(normalizeText(tool.id)),
    lastEvent: lastEvent(tool),
    archived: isArchived(tool),
    loan: activeLoan(tool),
  };
}

export function countUnits(units) {
  return units.reduce((counts, unit) => {
    counts.total += 1;
    if (unit.assigned) counts.assigned += 1;
    if (unit.free) counts.free += 1;
    if (unit.problem) counts.problems += 1;
    return counts;
  }, { total: 0, assigned: 0, free: 0, problems: 0 });
}

export const groupKey = unit => `${normalizeText(unit.brand)}__${normalizeText(unit.name)}`;

const compareSerials = (a, b) => a.serial.localeCompare(b.serial, 'fr', { numeric: true, sensitivity: 'base' });

/**
 * Identifiant Firestore de la fiche « modèle » (marque + modèle) d'un chantier :
 * déterministe, sans caractère interdit, préfixé par le code chantier (vérifié par les règles).
 */
export function modelDocId(projectCode, key) {
  let hash = 0x811c9dc5;
  for (const char of String(key)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${projectCode}~${hash.toString(36)}${String(key).length.toString(36)}`;
}

/** Photos de regroupement par clé marque + modèle ; la plus récente l'emporte en cas de doublon. */
export function modelPhotosByKey(models = []) {
  const latest = new Map();
  models.forEach(model => {
    if (typeof model?.key !== 'string') return;
    const previous = latest.get(model.key);
    if (!previous || String(model.updatedAt || '') >= String(previous.updatedAt || '')) latest.set(model.key, model);
  });
  return new Map([...latest].filter(([, model]) => model.imageURL).map(([key, model]) => [key, model.imageURL]));
}

/**
 * Regroupe les unités par marque + modèle, avec leurs compteurs.
 * La photo du groupe est celle du modèle, jamais celle d'une unité isolée.
 */
export function groupUnits(units, modelPhotos = new Map()) {
  const groups = new Map();
  units.forEach(unit => {
    const key = groupKey(unit);
    if (!groups.has(key)) {
      groups.set(key, { key, name: unit.name, brand: unit.brand, category: unit.category, imageURL: modelPhotos.get(key) || '', units: [] });
    }
    const group = groups.get(key);
    if (!group.category && unit.category) group.category = unit.category;
    group.units.push(unit);
  });
  return [...groups.values()]
    .map(group => ({ ...group, units: [...group.units].sort(compareSerials), counts: countUnits(group.units) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })
      || a.brand.localeCompare(b.brand, 'fr', { sensitivity: 'base' }));
}

export const EMPTY_FILTERS = Object.freeze({
  search: '',
  status: 'all',
  holder: 'all',
  brand: 'all',
  category: 'all',
  mine: false,
  archived: false,
});

export const hasActiveFilters = filters => Boolean(
  filters.search.trim()
  || filters.status !== 'all'
  || filters.holder !== 'all'
  || filters.brand !== 'all'
  || filters.category !== 'all'
  || filters.mine
  || filters.archived
);

export function matchesFilters(unit, filters, { currentUid = null } = {}) {
  if (Boolean(filters.archived) !== unit.archived) return false;
  if (filters.status === 'assigned' && !unit.assigned) return false;
  if (filters.status === 'free' && !unit.free) return false;
  if (filters.status === 'problems' && !unit.problem) return false;
  if (CONDITION_VALUES.includes(filters.status) && unit.condition !== filters.status) return false;
  if (filters.holder !== 'all') {
    const teamKey = unit.holder.teamId ? `team:${unit.holder.teamId}` : null;
    if (unit.holder.key !== filters.holder && teamKey !== filters.holder) return false;
  }
  if (filters.brand !== 'all' && normalizeText(unit.brand) !== filters.brand) return false;
  if (filters.category !== 'all' && normalizeText(unit.category) !== filters.category) return false;
  if (filters.mine && (!currentUid || unit.holder.uid !== currentUid)) return false;
  const query = normalizeText(filters.search);
  if (query) {
    const haystack = normalizeText([
      unit.serial, unit.name, unit.brand, unit.category, unit.holder.name, unit.holder.teamName,
    ].filter(Boolean).join(' '));
    if (!query.split(' ').every(word => haystack.includes(word))) return false;
  }
  return true;
}

/** Options des filtres (personnes et équipes détentrices, marques, catégories). */
export function filterOptions(units) {
  const holders = new Map();
  const brands = new Map();
  const categories = new Map();
  units.forEach(unit => {
    const { holder } = unit;
    if (holder.kind === HOLDER_KINDS.MEMBER || holder.kind === HOLDER_KINDS.OTHER) {
      if (holder.name && !holders.has(holder.key)) holders.set(holder.key, { value: holder.key, kind: holder.kind, label: holder.name });
    }
    if (holder.teamId && !holders.has(`team:${holder.teamId}`)) {
      holders.set(`team:${holder.teamId}`, { value: `team:${holder.teamId}`, kind: HOLDER_KINDS.TEAM, label: holder.teamName || holder.teamId });
    }
    if (unit.brand) brands.set(normalizeText(unit.brand), brands.get(normalizeText(unit.brand)) || unit.brand);
    if (unit.category) categories.set(normalizeText(unit.category), categories.get(normalizeText(unit.category)) || unit.category);
  });
  const byLabel = (a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' });
  const asOptions = map => [...map].map(([value, label]) => ({ value, label })).sort(byLabel);
  return {
    holders: [...holders.values()].sort((a, b) => (a.kind === HOLDER_KINDS.TEAM) - (b.kind === HOLDER_KINDS.TEAM) || byLabel(a, b)),
    brands: asOptions(brands),
    categories: asOptions(categories),
  };
}

// ---------- Droits ----------

/** Contexte : { canManageAll, isAdmin, isTeamLead, teamId, uid }. */
export function canAssignTool(unit, context) {
  if (!unit || unit.archived || unit.loan) return false;
  if (context.canManageAll) return true;
  if (!context.isTeamLead || !context.teamId) return false;
  const tool = unit.tool;
  return toolTeamId(tool) === context.teamId || isStrictDepot(tool);
}

export const canReportTool = (unit, context) => Boolean(unit && !unit.archived && !unit.loan && context.uid);
export const canEditTool = (unit, context) => Boolean(unit && !unit.loan && context.isAdmin);
// Prêt : gestionnaire du parc, outil libre de tout prêt, au moins un autre chantier de l'entreprise.
export const canLendTool = (unit, context) => Boolean(
  unit && !unit.archived && !unit.loan && context.canManageAll && context.lendTargets?.length,
);
// Prêt possible en principe (gestionnaire, outil libre) mais aucun autre chantier de l'entreprise : bouton grisé expliqué.
export const lendWithoutTarget = (unit, context) => Boolean(
  unit && !unit.archived && !unit.loan && context.canManageAll && !context.lendTargets?.length,
);
export const canReturnLoan = (unit, context) => Boolean(unit?.loan && context.canManageAll);

/** Prêt en retard : échéance (AAAA-MM-JJ) dépassée à la date du jour. */
export function loanOverdue(loan, today = getTodayDateString()) {
  return Boolean(loan?.dueAt && loan.dueAt < today);
}
export const canCreateTool = context => Boolean(context.isAdmin || (context.isTeamLead && context.teamId));

/** Destinations possibles d'une attribution selon le rôle. */
export function assignmentTargets({ members = [], teams = [] }, context) {
  const teamAllowed = id => context.canManageAll || id === context.teamId;
  return {
    depot: true,
    teams: teams.filter(team => teamAllowed(team.firestoreId)),
    members: members.filter(member => context.canManageAll || (member.teamId && member.teamId === context.teamId)),
  };
}

// ---------- Écritures ----------

export function legacyStatusFor(holderKind, condition) {
  if (isProblem(condition)) return LEGACY_STATUS.REVISION;
  return holderKind === HOLDER_KINDS.DEPOT ? LEGACY_STATUS.AVAILABLE : LEGACY_STATUS.ASSIGNED;
}

const trimNote = value => String(value ?? '').trim().slice(0, MAX_NOTE_LENGTH);

/** Entrée d'historique structurée, lisible aussi par les anciennes versions grâce à `text`. */
export function buildEvent({ type, actor, now, text = '', from = null, to = null, condition = null, note = '', changes = null }) {
  const at = now.toISOString();
  const entry = {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    at,
    date: at.slice(0, 10),
    author: String(actor?.name || '').trim(),
    byUid: String(actor?.uid || '').trim(),
    text: trimNote(text),
  };
  if (from) entry.from = String(from).slice(0, 120);
  if (to) entry.to = String(to).slice(0, 120);
  if (condition) entry.condition = condition;
  const cleanNote = trimNote(note);
  if (cleanNote) entry.note = cleanNote;
  if (Array.isArray(changes) && changes.length > 0) entry.changes = changes;
  return entry;
}

/**
 * Cible d'attribution : { kind: 'depot' } | { kind: 'team', teamId, label } | { kind: 'member', uid, teamId, label }.
 * Renvoie les champs à écrire (hors historique).
 */
export function assignmentFields(target, condition, now) {
  const kind = target.kind;
  return {
    teamId: kind === HOLDER_KINDS.DEPOT ? null : (cleanId(target.teamId) || null),
    assignedUid: kind === HOLDER_KINDS.MEMBER ? cleanId(target.uid) : null,
    assignedTo: kind === HOLDER_KINDS.DEPOT ? DEPOT_LABEL : String(target.label || '').trim() || DEPOT_LABEL,
    status: legacyStatusFor(kind, condition),
    updatedAt: now.toISOString(),
  };
}

export function sameHolder(holder, target) {
  if (target.kind === HOLDER_KINDS.DEPOT) return holder.kind === HOLDER_KINDS.DEPOT;
  if (target.kind === HOLDER_KINDS.MEMBER) return holder.kind === HOLDER_KINDS.MEMBER && holder.uid === target.uid && !holder.legacy;
  return holder.kind === HOLDER_KINDS.TEAM && holder.teamId === target.teamId && !holder.legacy;
}

export function conditionFields(unit, condition, now) {
  return {
    condition,
    status: legacyStatusFor(unit.holder.kind, condition),
    updatedAt: now.toISOString(),
  };
}

export function validateToolDraft(draft, { tools = [], editingId = null, originalSerial = '' } = {}) {
  const errors = {};
  if (!String(draft.brand || '').trim()) errors.brand = 'required';
  if (!String(draft.name || '').trim()) errors.name = 'required';
  const serial = normalizeText(draft.serial);
  if (!serial) errors.serial = 'required';
  else if (serial !== normalizeText(originalSerial) && tools.some(tool => tool.firestoreId !== editingId && normalizeText(tool.id) === serial)) errors.serial = 'duplicate';
  return errors;
}

// ---------- Modification de fiche (admin) ----------

/** Champs de la fiche modifiables par l'administrateur, avec leur nom dans le document. */
export const EDITABLE_FIELDS = Object.freeze([
  { key: 'brand', field: 'brand' },
  { key: 'name', field: 'name' },
  { key: 'serial', field: 'id' },
  { key: 'category', field: 'category' },
  { key: 'photo', field: 'imageURL' },
]);

const currentValue = (tool, field) => String(tool?.[field] ?? '').trim();

/**
 * Différences entre la fiche et le brouillon. `patch` ne contient que les champs à modifier
 * (clés brand, name, serial, category, photo) ; une valeur absente laisse le champ inchangé.
 * La photo est tracée sans copier l'image dans l'historique.
 */
export function editChanges(tool, patch) {
  const fields = {};
  const changes = [];
  EDITABLE_FIELDS.forEach(({ key, field }) => {
    if (patch[key] === undefined) return;
    const next = key === 'photo' ? String(patch[key] || '') : String(patch[key]).trim();
    const previous = currentValue(tool, field);
    if (next === previous) return;
    fields[field] = next;
    changes.push(key === 'photo'
      ? { field: key, from: previous ? 'set' : '', to: next ? 'set' : '' }
      : { field: key, from: previous.slice(0, 120), to: next.slice(0, 120) });
  });
  return { fields, changes };
}

/** Valeur commune d'un champ sur plusieurs outils, ou null si elles diffèrent. */
export function commonValue(tools, field) {
  const values = new Set(tools.map(tool => currentValue(tool, field)));
  return values.size === 1 ? [...values][0] : null;
}
