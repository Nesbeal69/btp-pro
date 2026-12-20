// Rapport de pointage : période, filtrage et totaux, calculés uniquement à partir des pointages
// déjà chargés (`projectPointages`, déjà limités au périmètre du rôle par les requêtes et les règles).
// Aucune lecture Firestore ici ; les libellés sont fournis par l'appelant (traductions).
import { isoWeekDates } from '../../utils/isoWeek.js';
import { DAY_TYPES, STATES, needsReview, normalizePointage } from './pointageModel.js';

export const REPORT_PERIODS = Object.freeze({ WEEK: 'week', RANGE: 'range', MONTH: 'month' });
export const REPORT_MAX_DAYS = 366;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const toUtc = date => Date.parse(`${date}T00:00:00Z`);
const isValidDate = date => typeof date === 'string' && DATE_PATTERN.test(date) && !Number.isNaN(toUtc(date))
  && new Date(toUtc(date)).toISOString().slice(0, 10) === date;

export function daysInclusive(from, to) {
  return Math.round((toUtc(to) - toUtc(from)) / 86400000) + 1;
}

// { kind: 'week', year, week } | { kind: 'range', from, to } | { kind: 'month', year, month (1-12) }
// → { from, to } (dates « AAAA-MM-JJ » incluses) ou null si la période est invalide.
export function resolveReportPeriod(period = {}) {
  let from;
  let to;
  if (period.kind === REPORT_PERIODS.WEEK) {
    const year = Number(period.year);
    const week = Number(period.week);
    if (!Number.isInteger(year) || !Number.isInteger(week) || week < 1 || week > 53) return null;
    const dates = isoWeekDates(year, week);
    [from, to] = [dates[0], dates[dates.length - 1]];
  } else if (period.kind === REPORT_PERIODS.MONTH) {
    const year = Number(period.year);
    const month = Number(period.month);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
    from = `${year}-${String(month).padStart(2, '0')}-01`;
    to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  } else if (period.kind === REPORT_PERIODS.RANGE) {
    ({ from, to } = period);
  } else {
    return null;
  }
  if (!isValidDate(from) || !isValidDate(to) || from > to) return null;
  if (daysInclusive(from, to) > REPORT_MAX_DAYS) return null;
  return { from, to };
}

const emptyTotals = () => ({
  hours: 0, validatedHours: 0, presentDays: 0, leaveDays: 0, absenceDays: 0, pending: 0, rejected: 0, days: 0,
});

function addToTotals(totals, day) {
  totals.days += 1;
  // Une journée refusée reste dans le détail mais ne compte pas dans le total des heures.
  if (day.state !== STATES.REJECTED) totals.hours += day.hours;
  if (day.state === STATES.VALIDATED) totals.validatedHours += day.hours;
  if (day.dayType === DAY_TYPES.PRESENT) totals.presentDays += 1;
  else if (day.dayType === DAY_TYPES.LEAVE) totals.leaveDays += 1;
  else if (day.dayType === DAY_TYPES.ABSENCE) totals.absenceDays += 1;
  if (day.pending) totals.pending += 1;
  if (day.state === STATES.REJECTED) totals.rejected += 1;
}

const roundHours = value => Math.round(value * 100) / 100;
const roundTotals = totals => ({ ...totals, hours: roundHours(totals.hours), validatedHours: roundHours(totals.validatedHours) });

// Filtre (période, équipe, membre) et regroupe par membre. `workers` sert aux noms et aux équipes ;
// une journée sans membre connu garde le nom enregistré sur le pointage (ou `fallbackName`).
export function buildPointageReport({
  records, workers = [], from, to, teamId = 'all', memberKey = 'all', fallbackName = '',
} = {}) {
  const workerByKey = new Map((workers || []).map(worker => [String(worker.key), worker]));
  const members = new Map();
  const totals = emptyTotals();

  (records || []).forEach(raw => {
    const record = raw?.dayType ? raw : normalizePointage(raw);
    if (!record?.date || record.date < from || record.date > to) return;
    if (record.state === STATES.DRAFT) return;
    const key = String(record.userId ?? '');
    const worker = workerByKey.get(key);
    const recordTeamId = worker?.teamId || record.teamId || '';
    if (teamId !== 'all' && recordTeamId !== teamId) return;
    if (memberKey !== 'all' && key !== memberKey) return;

    if (!members.has(key)) {
      members.set(key, {
        key,
        name: worker?.name || String(record.userName || '').trim() || fallbackName || key,
        teamId: recordTeamId,
        days: [],
        totals: emptyTotals(),
      });
    }
    const day = {
      date: record.date,
      dayType: record.dayType,
      state: record.state,
      change: Boolean(record.changeRequest),
      pending: needsReview(record),
      hours: Number(record.hours) || 0,
      startTime: record.startTime || '',
      endTime: record.endTime || '',
      reason: record.absenceReason || record.rejectReason || '',
    };
    const member = members.get(key);
    member.days.push(day);
    addToTotals(member.totals, day);
    addToTotals(totals, day);
  });

  const list = [...members.values()]
    .map(member => ({
      ...member,
      days: member.days.sort((a, b) => a.date.localeCompare(b.date)),
      totals: roundTotals(member.totals),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return { from, to, members: list, totals: roundTotals(totals) };
}

// ---------- CSV (séparateur « ; », UTF-8 avec BOM pour Excel) ----------

function csvCell(value) {
  let text = value == null ? '' : String(value);
  // Une cellule commençant par = + - @ serait lue comme une formule par le tableur.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const csvRow = cells => cells.map(csvCell).join(';');

// labels : { columns: { member, team, date, type, status, hours, start, end, reason },
//   summaryTitle, summaryColumns: { member, team, presentDays, leaveDays, absenceDays, hours, validatedHours, pending },
//   total, dayType(dayType), state(day), teamName(teamId), date(date) }
export function reportToCsv(report, labels, { decimal = ',' } = {}) {
  const hours = value => String(roundHours(value)).replace('.', decimal);
  const c = labels.columns;
  const s = labels.summaryColumns;
  const lines = [csvRow([c.member, c.team, c.date, c.type, c.status, c.hours, c.start, c.end, c.reason])];
  report.members.forEach(member => member.days.forEach(day => {
    lines.push(csvRow([
      member.name, labels.teamName(member.teamId), labels.date(day.date), labels.dayType(day.dayType),
      labels.state(day), hours(day.hours), day.startTime, day.endTime, day.reason,
    ]));
  }));
  lines.push('', csvRow([labels.summaryTitle]));
  lines.push(csvRow([s.member, s.team, s.presentDays, s.leaveDays, s.absenceDays, s.hours, s.validatedHours, s.pending]));
  const summaryLine = (name, team, totals) => csvRow([
    name, team, totals.presentDays, totals.leaveDays, totals.absenceDays, hours(totals.hours), hours(totals.validatedHours), totals.pending,
  ]);
  report.members.forEach(member => lines.push(summaryLine(member.name, labels.teamName(member.teamId), member.totals)));
  lines.push(summaryLine(labels.total, '', report.totals));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

// Nom de fichier sans code chantier : « pointage_2026-12-01_2026-12-31.csv ».
export const reportFileName = (report, extension) => `pointage_${report.from}_${report.to}.${extension}`;

// Mois proposés : le mois courant et les 11 précédents.
export function recentMonths(today, count = 12) {
  const [year, month] = String(today || '').split('-').map(Number);
  if (!year || !month) return [];
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - index, 1));
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
  });
}

