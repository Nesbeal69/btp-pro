// Plannings et pointages : seule la période récente (et tout le futur) est suivie en direct. Un mois plus ancien
// n'est lu que si une semaine ou un rapport le demande. Tout est aligné sur le premier jour d'un mois.
import { formatUtcDateString, parseDateOnly } from './localDate.js';
import { isoWeekDates } from './isoWeek.js';

export const LIVE_HISTORY_DAYS = 35;

const nextMonth = month => {
  const [year, number] = month.split('-').map(Number);
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
};

// Premier jour suivi en direct : 35 jours en arrière au moins, 66 au plus.
export function liveSince(today) {
  const date = parseDateOnly(today);
  date.setUTCDate(date.getUTCDate() - LIVE_HISTORY_DAYS);
  return `${formatUtcDateString(date).slice(0, 7)}-01`;
}

// Mois (« AAAA-MM ») d'une période { from, to } antérieurs à la partie suivie en direct.
export function olderMonths({ from, to } = {}, since) {
  if (!from || !to || from > to) return [];
  const months = [];
  for (let month = from.slice(0, 7); `${month}-01` < since && month <= to.slice(0, 7); month = nextMonth(month)) months.push(month);
  return months;
}

export const weekPeriod = ({ year, week }) => {
  const dates = isoWeekDates(year, week);
  return { from: dates[0], to: dates[dates.length - 1] };
};

const id = constraints => JSON.stringify(constraints);

// Identifiants (contraintes en JSON) des lectures : période en direct, lectures sans date (journées à traiter), mois anciens.
export function historyReads(specs, { since, months = [], openSpecs = [] }) {
  return [...new Set([
    ...specs.map(spec => id([...spec, ['date', '>=', since]])),
    ...openSpecs.map(id),
    ...months.flatMap(month => monthReads(specs, month)),
  ])];
}
const monthReads = (specs, month) => specs.map(spec =>
  id([...spec, ['date', '>=', `${month}-01`], ['date', '<', `${nextMonth(month)}-01`]]));

// 'ready', 'loading' ou 'error' pour une période : un total n'est affiché que si tous ses mois sont là.
export function periodState(values, specs, period, since) {
  const reads = [
    ...(period.to >= since ? specs.map(spec => id([...spec, ['date', '>=', since]])) : []),
    ...olderMonths(period, since).flatMap(month => monthReads(specs, month)),
  ];
  if (reads.some(read => values[read]?.error)) return 'error';
  return reads.every(read => values[read]) ? 'ready' : 'loading';
}

export function mergeReads(values, reads) {
  const documents = new Map();
  reads.forEach(read => values[read]?.documents?.forEach(document => documents.set(document.firestoreId, document)));
  return [...documents.values()];
}
