import { isoWeekOf } from '../../utils/isoWeek.js';
import { STATES, needsReview, splitPendingReviews } from './pointageModel.js';

// Semaine de l'équipe : filtres, compteurs et journées visées par les actions groupées.
// Une ligne = { worker, summary } (`summarizeWeek`), calculée sur les pointages déjà chargés.

const FILTER_COUNTS = {
  toReview: counts => counts.submitted,
  changes: counts => counts.changes,
  missing: counts => counts.missing,
  absences: counts => counts.absences + counts.leave,
  rejected: counts => counts.rejected,
};
export const TEAM_FILTERS = Object.freeze(['all', ...Object.keys(FILTER_COUNTS)]);

export const matchesFilter = (filter, counts) => !FILTER_COUNTS[filter] || FILTER_COUNTS[filter](counts) > 0;

export function filterTotals(rows) {
  const totals = { all: rows.length };
  Object.entries(FILTER_COUNTS).forEach(([key, count]) => {
    totals[key] = rows.reduce((sum, { summary }) => sum + count(summary.counts), 0);
  });
  return totals;
}

const pickDays = (rows, matches) => rows.flatMap(({ worker, summary }) => summary.days
  .filter(matches)
  .map(({ date, record }) => ({ id: `${worker.key}|${date}`, worker, date, record })));

// Journées envoyées à valider ; une demande de correction se traite toujours une par une.
export const sentDays = rows => pickDays(rows, ({ record }) => record?.state === STATES.SUBMITTED && !record.changeRequest);

// Journées travaillées passées, sans aucune saisie.
export const missedDays = rows => pickDays(rows, day => day.missing);

// Pour les jours choisis : journées libres, et journées déjà saisies qu'une action groupée ne modifie jamais.
export function splitByEntry(rows, dates) {
  const days = pickDays(rows, day => dates.includes(day.date));
  return { free: days.filter(day => !day.record), taken: days.filter(day => day.record) };
}

// Journées en attente depuis plus de 7 jours, regroupées par semaine, la plus récente d'abord.
export function olderPendingWeeks(records, today) {
  const weeks = new Map();
  (records || []).forEach(record => {
    if (!needsReview(record) || !splitPendingReviews([record], today).older) return;
    const week = isoWeekOf(record.date);
    if (!week) return;
    const key = week.year * 100 + week.week;
    weeks.set(key, { ...week, count: (weeks.get(key)?.count || 0) + 1 });
  });
  return [...weeks.entries()].sort(([a], [b]) => b - a).map(([, week]) => week);
}
