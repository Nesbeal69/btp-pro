// Affichage des réclamations en tableau : fonctions pures, sans accès aux données.

export const URGENCIES = ['Critique', 'Urgent', 'Normal'];
const URGENCY_RANK = { Critique: 0, Urgent: 1, Normal: 2 };

export const urgencyOf = item => (URGENCIES.includes(item?.urgency) ? item.urgency : 'Normal');

const time = value => {
  const parsed = new Date(value || 0).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
};

// Même ordre que l'ancienne grille : logements avec réclamations en cours d'abord, puis urgence, puis date.
export function sortGroups(groups) {
  return [...groups].sort((a, b) => {
    const aPending = a.pendingCount > 0;
    const bPending = b.pendingCount > 0;
    if (aPending !== bPending) return aPending ? -1 : 1;
    const rank = (URGENCY_RANK[a.highestPriorityItem?.urgency] ?? 2) - (URGENCY_RANK[b.highestPriorityItem?.urgency] ?? 2);
    if (rank) return rank;
    return time(b.highestPriorityItem?.createdAt) - time(a.highestPriorityItem?.createdAt);
  });
}

// Une ligne par réclamation ; signalements : les mêmes réclamations que l'ancienne grille (displayItems).
export function buildRows(groups, view) {
  return sortGroups(groups).flatMap(group => {
    const items = view === 'archives' ? group.items : (group.displayItems || group.items);
    return items.map((item, index) => ({ key: item.firestoreId || `${group.key}_${index}`, item, group }));
  });
}

export function countByUrgency(rows) {
  const counts = { all: rows.length, Critique: 0, Urgent: 0, Normal: 0 };
  rows.forEach(row => { counts[urgencyOf(row.item)] += 1; });
  return counts;
}

export const filterByUrgency = (rows, urgency) => (
  urgency === 'all' ? rows : rows.filter(row => urgencyOf(row.item) === urgency)
);

// Historique du tiroir : passages de la réclamation et autres réclamations du même logement, du plus ancien au plus récent.
export function relatedEvents(item, group) {
  const passages = (item?.passages || []).map((passage, index) => ({
    key: `p${index}`, kind: 'passage', date: passage.date, text: passage.details || '', author: passage.author || '', status: passage.status || '',
  }));
  const others = (group?.items || [])
    .filter(other => other !== item && (!item?.firestoreId || other.firestoreId !== item.firestoreId))
    .map((other, index) => ({
      key: `r${other.firestoreId || index}`, kind: 'reclamation', date: other.createdAt, text: other.observation || '', author: other.createdBy || '', status: other.status || '',
    }));
  return [...passages, ...others].sort((a, b) => time(a.date) - time(b.date));
}
