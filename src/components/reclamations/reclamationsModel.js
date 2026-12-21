// Affichage des réclamations par logement : fonctions pures, sans accès aux données.

export const URGENCIES = ['Critique', 'Urgent', 'Normal'];
const URGENCY_RANK = { Critique: 0, Urgent: 1, Normal: 2 };

export const urgencyOf = item => (URGENCIES.includes(item?.urgency) ? item.urgency : 'Normal');
export const isDone = item => item?.status === 'Fait';

const time = value => {
  const parsed = new Date(value || 0).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
};

// « Bât. A », « bat a » et « A » ne sont pas fusionnés : seuls la casse, les accents et les espaces sont ignorés.
const normalize = value => String(value ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ').trim().toLowerCase();
export const housingKey = (building, apartment) => `${normalize(building)}|${normalize(apartment)}`;

// Plus urgente d'abord, puis la plus récente.
const byPriority = (a, b) => (URGENCY_RANK[urgencyOf(a)] - URGENCY_RANK[urgencyOf(b)]) || (time(b.createdAt) - time(a.createdAt));

// Une ligne par logement : fusionne les groupes reçus dont la clé normalisée est identique.
// Signalements : l'urgence et les filtres ne tiennent compte que des réclamations actives ; archives : de toutes.
export function buildHousingRows(groups, view) {
  const archives = view === 'archives';
  const byKey = new Map();
  groups.forEach(group => {
    const key = housingKey(group.building, group.apartment);
    const row = byKey.get(key);
    if (!row) {
      byKey.set(key, {
        key, building: group.building || '', apartment: group.apartment || '', floor: group.floor || '',
        clientName: group.clientName || '', items: [...(group.items || [])],
      });
      return;
    }
    row.items.push(...(group.items || []));
    row.floor ||= group.floor || '';
    row.clientName ||= group.clientName || '';
  });

  const rows = [...byKey.values()].map(row => {
    const active = archives ? [...row.items] : row.items.filter(item => !isDone(item));
    const resolved = archives ? [] : row.items.filter(isDone);
    active.sort(byPriority);
    resolved.sort((a, b) => time(b.createdAt) - time(a.createdAt));
    const latest = [...row.items].sort((a, b) => time(b.createdAt) - time(a.createdAt))[0] || null;
    return {
      ...row,
      items: [...active, ...resolved],
      activeCount: archives ? 0 : active.length,
      resolvedCount: resolved.length,
      maxUrgency: active.length ? urgencyOf(active[0]) : null,
      priorityItem: active[0] || latest,
      latestItem: latest,
    };
  });

  return rows.sort((a, b) => {
    if (!archives && (a.activeCount > 0) !== (b.activeCount > 0)) return a.activeCount > 0 ? -1 : 1;
    const rank = (URGENCY_RANK[a.maxUrgency] ?? 3) - (URGENCY_RANK[b.maxUrgency] ?? 3);
    if (rank) return rank;
    return time(b.latestItem?.createdAt) - time(a.latestItem?.createdAt);
  });
}

export function countByUrgency(rows) {
  const counts = { all: rows.length, Critique: 0, Urgent: 0, Normal: 0 };
  rows.forEach(row => { if (row.maxUrgency) counts[row.maxUrgency] += 1; });
  return counts;
}

export const filterByUrgency = (rows, urgency) => (
  urgency === 'all' ? rows : rows.filter(row => row.maxUrgency === urgency)
);

// Corps d'état du logement : ceux des réclamations actives (ou de toutes si aucune), sans doublon.
export function housingTrades(row, teamLabels) {
  const active = row.items.filter(item => !isDone(item));
  const source = active.length ? active : row.items;
  return [...new Set(source.flatMap(item => teamLabels(item)))];
}

// Historique d'une réclamation : ses passages, du plus ancien au plus récent.
export const passageEvents = item => (item?.passages || [])
  .map((passage, index) => ({ key: `p${index}`, date: passage.date, text: passage.details || '', author: passage.author || '', status: passage.status || '' }))
  .sort((a, b) => time(a.date) - time(b.date));
