// Semaines ISO 8601 calculées à partir de dates (jamais à partir d'un numéro seul) :
// la semaine 1 contient le premier jeudi de l'année, une année compte 52 ou 53 semaines,
// et les premiers/derniers jours de janvier/décembre peuvent appartenir à l'année ISO voisine.

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtcDate(value) {
  if (value instanceof Date) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  const match = DATE_PATTERN.exec(String(value || ''));
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

export function formatIsoDate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(dateString, days) {
  const date = toUtcDate(dateString);
  if (!date) return '';
  return formatIsoDate(new Date(date.getTime() + days * DAY_MS));
}

// Jour ISO : 1 = lundi … 7 = dimanche.
export function isoWeekday(value) {
  const date = toUtcDate(value);
  if (!date) return null;
  return date.getUTCDay() || 7;
}

export function isoWeekOf(value) {
  const date = toUtcDate(value);
  if (!date) return null;
  const thursday = new Date(date.getTime() + (4 - (date.getUTCDay() || 7)) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const week = Math.ceil(((thursday.getTime() - yearStart) / DAY_MS + 1) / 7);
  return { year, week };
}

export function isoWeekStart(year, week) {
  const january4 = new Date(Date.UTC(year, 0, 4));
  const week1Monday = january4.getTime() - ((january4.getUTCDay() || 7) - 1) * DAY_MS;
  return formatIsoDate(new Date(week1Monday + (week - 1) * 7 * DAY_MS));
}

export function isoWeeksInYear(year) {
  return isoWeekOf(`${year}-12-28`).week;
}

export function isoWeekDates(year, week) {
  const monday = isoWeekStart(year, week);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

export function shiftIsoWeek({ year, week }, delta) {
  return isoWeekOf(addDays(isoWeekStart(year, week), delta * 7));
}

export function sameIsoWeek(value, { year, week }) {
  const current = isoWeekOf(value);
  return Boolean(current && current.year === year && current.week === week);
}
