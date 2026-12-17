"use strict";

// Horaire de travail d'un chantier (champ `workSchedule` du document `chantiers/{code}`).
// Toutes les valeurs dérivées (heures du jour, objectif hebdomadaire, créneaux de planning,
// mode repos) se calculent ici. Sans horaire enregistré, ou s'il est invalide, l'horaire par
// défaut s'applique : lundi–jeudi 08:00–17:00 avec 1 h de pause, vendredi 08:00–13:00.
// Copie CommonJS de src/utils/workSchedule.js (vérifiée par un test de parité) : modifier les deux.

const WORK_SCHEDULE_TIME_ZONE = 'Europe/Paris';
const DAY_KEYS = Object.freeze(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
const QUIET_HOURS_MODES = Object.freeze(['workingHours', 'off']);
const MAX_BREAK_MINUTES = 120;
const PLAN_SLOT_TYPES = Object.freeze({
  MORNING: 'Matin',
  AFTERNOON: 'Après-midi',
  FULL_DAY: 'Journée complète',
  CUSTOM: 'Personnalisé',
});

const SCHEDULE_KEYS = ['breakMinutes', 'days', 'lunchStart', 'quietHours'];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

const DEFAULT_WORK_SCHEDULE = deepFreeze({
  days: {
    mon: { start: '08:00', end: '17:00' },
    tue: { start: '08:00', end: '17:00' },
    wed: { start: '08:00', end: '17:00' },
    thu: { start: '08:00', end: '17:00' },
    fri: { start: '08:00', end: '13:00' },
    sat: null,
    sun: null,
  },
  lunchStart: '12:00',
  breakMinutes: 60,
  quietHours: 'workingHours',
});

function timeToMinutes(value) {
  if (typeof value !== 'string' || !TIME_PATTERN.test(value)) return null;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
}

function minutesToTime(total) {
  const clamped = Math.max(0, Math.min(Math.round(total), 23 * 60 + 59));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function hasExactKeys(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const actual = Object.keys(value).sort();
  return actual.length === keys.length && keys.every((key, index) => actual[index] === key);
}

function validDay(day) {
  if (day === null) return true;
  if (!hasExactKeys(day, ['end', 'start'])) return false;
  const start = timeToMinutes(day.start);
  const end = timeToMinutes(day.end);
  return start != null && end != null && end > start;
}

// Mêmes contrôles que validWorkSchedule() dans firestore.rules.
function workScheduleErrors(schedule) {
  const errors = [];
  if (!hasExactKeys(schedule, SCHEDULE_KEYS)) return ['shape'];
  if (!hasExactKeys(schedule.days, [...DAY_KEYS].sort())) return ['shape'];
  DAY_KEYS.forEach(key => {
    if (!validDay(schedule.days[key])) errors.push(`day:${key}`);
  });
  if (!DAY_KEYS.some(key => schedule.days[key] !== null)) errors.push('noWorkingDay');
  if (timeToMinutes(schedule.lunchStart) == null) errors.push('lunchStart');
  if (!Number.isInteger(schedule.breakMinutes) || schedule.breakMinutes < 0
    || schedule.breakMinutes > MAX_BREAK_MINUTES) errors.push('breakMinutes');
  if (!QUIET_HOURS_MODES.includes(schedule.quietHours)) errors.push('quietHours');
  return errors;
}

function isValidWorkSchedule(schedule) {
  return workScheduleErrors(schedule).length === 0;
}

function normalizeWorkSchedule(schedule) {
  return isValidWorkSchedule(schedule) ? schedule : DEFAULT_WORK_SCHEDULE;
}

// Horaire du chantier (objet `chantiers/{code}`), ou l'horaire par défaut.
function projectWorkSchedule(project) {
  return normalizeWorkSchedule(project?.workSchedule);
}

function isCustomWorkSchedule(project) {
  return isValidWorkSchedule(project?.workSchedule);
}

// Jour ISO (1 = lundi … 7 = dimanche) d'une date « AAAA-MM-JJ ».
function isoWeekdayOf(dateString) {
  const match = DATE_PATTERN.exec(String(dateString || ''));
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCDay() || 7;
}

function dayKeyForDate(dateString) {
  const weekday = isoWeekdayOf(dateString);
  return weekday == null ? null : DAY_KEYS[weekday - 1];
}

// Plage du jour, ou null si le chantier ne travaille pas ce jour-là.
function daySchedule(schedule, dateString) {
  const key = dayKeyForDate(dateString);
  if (!key) return null;
  return normalizeWorkSchedule(schedule).days[key] || null;
}

function isWorkingDate(schedule, dateString) {
  return daySchedule(schedule, dateString) !== null;
}

// Jour de référence pour planifier ou pointer un jour non travaillé (samedi exceptionnel…) :
// le premier jour travaillé de la semaine.
function referenceDay(schedule) {
  const normalized = normalizeWorkSchedule(schedule);
  return DAY_KEYS.map(key => normalized.days[key]).find(Boolean);
}

function planningDay(schedule, dateString) {
  return daySchedule(schedule, dateString) || referenceDay(schedule);
}

// La pause s'applique quand la plage comporte un matin et un après-midi :
// début avant la pause et fin après la reprise.
function breakApplies(schedule, startMinutes, endMinutes) {
  const normalized = normalizeWorkSchedule(schedule);
  const lunch = timeToMinutes(normalized.lunchStart);
  return normalized.breakMinutes > 0 && startMinutes < lunch && endMinutes > lunch + normalized.breakMinutes;
}

function workedMinutesBetween(schedule, startTime, endTime) {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (start == null || end == null || end <= start) return 0;
  return end - start - (breakApplies(schedule, start, end) ? normalizeWorkSchedule(schedule).breakMinutes : 0);
}

// Heures travaillées prévues un jour donné (0 les jours non travaillés).
function workedHoursForDate(schedule, dateString) {
  const day = daySchedule(schedule, dateString);
  return day ? workedMinutesBetween(schedule, day.start, day.end) / 60 : 0;
}

function workedHoursForDayKey(schedule, key) {
  const day = normalizeWorkSchedule(schedule).days[key];
  return day ? workedMinutesBetween(schedule, day.start, day.end) / 60 : 0;
}

// Objectif hebdomadaire : somme des heures des jours travaillés, pauses déduites.
function weeklyTargetHours(schedule) {
  return DAY_KEYS.reduce((total, key) => total + workedHoursForDayKey(schedule, key), 0);
}

// Heures proposées au pointage d'une date (jour de référence si le jour n'est pas travaillé).
function defaultDayHours(schedule, dateString) {
  const day = planningDay(schedule, dateString);
  return workedMinutesBetween(schedule, day.start, day.end) / 60;
}

function defaultStartTime(schedule, dateString) {
  return planningDay(schedule, dateString).start;
}

// Fin proposée pour un début et un nombre d'heures : sans pause si la plage n'en comporte pas,
// sinon pause ajoutée.
function suggestedEndTime(schedule, startTime, hours) {
  const start = timeToMinutes(startTime);
  if (start == null || !(hours > 0)) return '';
  const worked = Math.round(hours * 60);
  const withoutBreak = start + worked;
  if (!breakApplies(schedule, start, withoutBreak)) return minutesToTime(withoutBreak);
  return minutesToTime(withoutBreak + normalizeWorkSchedule(schedule).breakMinutes);
}

function range(start, end) {
  return { start: minutesToTime(start), end: minutesToTime(end) };
}

// Créneaux de planning d'une date : null quand le créneau n'existe pas ce jour-là.
function planSlotTimes(schedule, dateString) {
  const normalized = normalizeWorkSchedule(schedule);
  const day = planningDay(normalized, dateString);
  const start = timeToMinutes(day.start);
  const end = timeToMinutes(day.end);
  const lunch = timeToMinutes(normalized.lunchStart);
  const resume = lunch + normalized.breakMinutes;
  return {
    [PLAN_SLOT_TYPES.MORNING]: start < lunch ? range(start, Math.min(lunch, end)) : null,
    [PLAN_SLOT_TYPES.AFTERNOON]: end > resume ? range(Math.max(resume, start), end) : null,
    [PLAN_SLOT_TYPES.FULL_DAY]: range(start, end),
  };
}

// Libellé « 08h00 - 12h00 » d'un créneau, '' s'il n'existe pas ce jour-là, null pour un créneau personnalisé.
function planSlotLabel(schedule, dateString, slotType) {
  const slots = planSlotTimes(schedule, dateString);
  if (!Object.prototype.hasOwnProperty.call(slots, slotType)) return null;
  const slot = slots[slotType];
  if (!slot) return '';
  return `${slot.start.replace(':', 'h')} - ${slot.end.replace(':', 'h')}`;
}

function isPlanSlotAvailable(schedule, dateString, slotType) {
  return planSlotLabel(schedule, dateString, slotType) !== '';
}

// Quand la date d'un planning change, les créneaux restés sur leur horaire calculé suivent
// le nouveau jour ; un horaire saisi à la main est conservé, comme un créneau absent ce jour-là.
function retimePlanTasks(tasks, schedule, fromDate, toDate) {
  return (tasks || []).map(task => {
    const previous = planSlotLabel(schedule, fromDate, task.slotType);
    const next = planSlotLabel(schedule, toDate, task.slotType);
    if (!previous || !next || task.timeLabel !== previous) return task;
    return { ...task, timeLabel: next };
  });
}

// Libellé par défaut d'une ancienne feuille sans créneau : journée complète du jour.
function fallbackPlanTimeLabel(schedule, dateString) {
  return planSlotLabel(schedule, dateString, PLAN_SLOT_TYPES.FULL_DAY);
}

// Jours travaillés regroupés quand ils se suivent avec la même plage :
// [{ from: 'mon', to: 'thu', start: '08:00', end: '17:00' }, { from: 'fri', to: 'fri', … }].
function workingDayGroups(schedule) {
  const normalized = normalizeWorkSchedule(schedule);
  const groups = [];
  let previousIndex = -2;
  DAY_KEYS.forEach((key, index) => {
    const day = normalized.days[key];
    if (!day) return;
    const last = groups[groups.length - 1];
    if (last && previousIndex === index - 1 && last.start === day.start && last.end === day.end) {
      last.to = key;
    } else {
      groups.push({ from: key, to: key, start: day.start, end: day.end });
    }
    previousIndex = index;
  });
  return groups;
}

// ---- Formulaire d'administration ----

// Brouillon éditable : un jour non travaillé garde ses heures pour pouvoir être recoché.
function workScheduleDraft(schedule) {
  const normalized = normalizeWorkSchedule(schedule);
  const fallback = referenceDay(normalized);
  return {
    days: Object.fromEntries(DAY_KEYS.map(key => {
      const day = normalized.days[key];
      return [key, { worked: Boolean(day), start: (day || fallback).start, end: (day || fallback).end }];
    })),
    lunchStart: normalized.lunchStart,
    breakMinutes: String(normalized.breakMinutes),
    quietHoursOff: normalized.quietHours === 'off',
  };
}

function workScheduleFromDraft(draft) {
  const breakText = String(draft?.breakMinutes ?? '').trim();
  return {
    days: Object.fromEntries(DAY_KEYS.map(key => {
      const day = draft?.days?.[key];
      return [key, day?.worked ? { start: String(day.start || ''), end: String(day.end || '') } : null];
    })),
    lunchStart: String(draft?.lunchStart || ''),
    breakMinutes: /^\d{1,3}$/.test(breakText) ? Number(breakText) : Number.NaN,
    quietHours: draft?.quietHoursOff ? 'off' : 'workingHours',
  };
}

function quietHoursEnabled(schedule) {
  return normalizeWorkSchedule(schedule).quietHours !== 'off';
}

function parisClock(instant) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: WORK_SCHEDULE_TIME_ZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant).map(part => [part.type, part.value]));
  const weekday = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[parts.weekday];
  return { key: DAY_KEYS[weekday - 1], minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

// Vrai pendant la plage du jour (bornes incluses), heure de Paris.
function isWithinWorkingHours(instant, schedule) {
  const date = instant instanceof Date ? instant : new Date(instant ?? Date.now());
  if (Number.isNaN(date.getTime())) return false;
  const { key, minutes } = parisClock(date);
  const day = normalizeWorkSchedule(schedule).days[key];
  if (!day) return false;
  return minutes >= timeToMinutes(day.start) && minutes <= timeToMinutes(day.end);
}

// Un push peut-il partir maintenant pour ce membre ? Le mode repos de l'utilisateur ne s'applique
// que si le chantier ne l'a pas désactivé.
function restModeAllowsDelivery({ restModeEnabled = true, schedule, instant }) {
  if (!(restModeEnabled ?? true) || !quietHoursEnabled(schedule)) return true;
  return isWithinWorkingHours(instant, schedule);
}

module.exports = {
  WORK_SCHEDULE_TIME_ZONE,
  DAY_KEYS,
  QUIET_HOURS_MODES,
  MAX_BREAK_MINUTES,
  PLAN_SLOT_TYPES,
  DEFAULT_WORK_SCHEDULE,
  timeToMinutes,
  minutesToTime,
  workScheduleErrors,
  isValidWorkSchedule,
  normalizeWorkSchedule,
  projectWorkSchedule,
  isCustomWorkSchedule,
  dayKeyForDate,
  daySchedule,
  isWorkingDate,
  workedMinutesBetween,
  workedHoursForDate,
  workedHoursForDayKey,
  weeklyTargetHours,
  defaultDayHours,
  defaultStartTime,
  suggestedEndTime,
  planSlotTimes,
  planSlotLabel,
  isPlanSlotAvailable,
  retimePlanTasks,
  fallbackPlanTimeLabel,
  workingDayGroups,
  workScheduleDraft,
  workScheduleFromDraft,
  quietHoursEnabled,
  isWithinWorkingHours,
  restModeAllowsDelivery,
};
