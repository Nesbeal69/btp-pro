// Affichage des réclamations : fonctions pures, sans accès aux données.

export const URGENCIES = ['Critique', 'Urgent', 'Normal'];
const URGENCY_RANK = { Critique: 0, Urgent: 1, Normal: 2 };

export const urgencyOf = item => (URGENCIES.includes(item?.urgency) ? item.urgency : 'Normal');
export const isDone = item => item?.status === 'Fait';

const time = value => {
  const parsed = new Date(value || 0).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
};

// « Bât. A », « bat a » et « A » ne sont pas confondus : seuls la casse, les accents et les espaces sont ignorés.
const normalize = value => String(value ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ').trim().toLowerCase();
export const housingKey = (building, apartment) => `${normalize(building)}|${normalize(apartment)}`;

// Dernière activité d'une réclamation : son dernier passage, sinon sa création.
const lastActivity = item => Math.max(time(item.createdAt), ...(item.passages || []).map(passage => time(passage.date)));

const ORDERS = {
  // En cours : la plus urgente, puis la plus récente.
  cards: (a, b) => (URGENCY_RANK[urgencyOf(a)] - URGENCY_RANK[urgencyOf(b)]) || (time(b.createdAt) - time(a.createdAt)),
  resolved: (a, b) => lastActivity(b) - lastActivity(a),
  archives: (a, b) => time(b.archivedAt || b.createdAt) - time(a.archivedAt || a.createdAt),
};

const inView = (item, view) => {
  if (view === 'archives') return true;
  return view === 'resolved' ? isDone(item) : !isDone(item);
};

// Une ligne par réclamation de la vue (signalements : actives, résolues : résolues, archives : toutes),
// avec le nombre d'autres réclamations actives et résolues du même logement.
export function buildRows(groups, view) {
  const totals = new Map();
  const rows = [];
  groups.forEach(group => {
    const key = housingKey(group.building, group.apartment);
    const total = totals.get(key) || { active: 0, resolved: 0 };
    totals.set(key, total);
    (group.items || []).forEach((item, index) => {
      if (isDone(item)) total.resolved += 1; else total.active += 1;
      if (inView(item, view)) rows.push({ key: item.firestoreId || `${group.key}_${index}`, item, group, housingKey: key });
    });
  });
  const order = ORDERS[view] || ORDERS.cards;
  return rows
    .map(row => {
      const total = totals.get(row.housingKey);
      const done = isDone(row.item);
      return { ...row, othersActive: total.active - (done ? 0 : 1), othersResolved: total.resolved - (done ? 1 : 0) };
    })
    .sort((a, b) => order(a.item, b.item));
}

export function countByUrgency(rows) {
  const counts = { all: rows.length, Critique: 0, Urgent: 0, Normal: 0 };
  rows.forEach(row => { counts[urgencyOf(row.item)] += 1; });
  return counts;
}

export const filterByUrgency = (rows, urgency) => (
  urgency === 'all' ? rows : rows.filter(row => urgencyOf(row.item) === urgency)
);

// Historique d'une réclamation : son signalement puis ses passages, du plus ancien au plus récent.
export const ticketEvents = item => [
  { key: 'created', kind: 'created', date: item?.createdAt, item, text: item?.observation || '', author: item?.createdBy || '' },
  ...(item?.passages || []).map((passage, index) => ({
    key: `p${index}`, kind: 'passage', date: passage.date, item, text: passage.details || '', author: passage.author || '', status: passage.status || '',
  })),
].sort((a, b) => time(a.date) - time(b.date));

// Logement : toutes ses réclamations reçues (actives et résolues, ou archivées) et leur historique
// chronologique (signalements et passages), du plus ancien au plus récent.
export function housingHistory(groups, key) {
  const matching = groups.filter(group => housingKey(group.building, group.apartment) === key);
  const items = matching.flatMap(group => group.items || []);
  const first = matching[0] || {};
  const events = items.flatMap((item, index) => [
    { key: `c${item.firestoreId || index}`, kind: 'created', date: item.createdAt, item, text: item.observation || '', author: item.createdBy || '' },
    ...(item.passages || []).map((passage, passageIndex) => ({
      key: `p${item.firestoreId || index}_${passageIndex}`, kind: 'passage', date: passage.date, item,
      text: passage.details || '', author: passage.author || '', status: passage.status || '',
    })),
  ]).sort((a, b) => time(a.date) - time(b.date));
  return {
    building: first.building || '',
    apartment: first.apartment || '',
    floor: matching.map(group => group.floor).find(Boolean) || '',
    clientName: matching.map(group => group.clientName).find(Boolean) || '',
    items,
    activeCount: items.filter(item => !isDone(item)).length,
    resolvedCount: items.filter(isDone).length,
    events,
  };
}
