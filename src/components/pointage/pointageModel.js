import { addDays } from '../../utils/isoWeek.js';
import {
  defaultDayHours,
  defaultStartTime,
  isWorkingDate,
  suggestedEndTime as scheduleSuggestedEndTime,
  timeToMinutes,
} from '../../utils/workSchedule.js';

// Nature de la journée (champ `status`, valeurs stockées en base).
export const DAY_TYPES = Object.freeze({
  PRESENT: 'Présent',
  LEAVE: 'Congés',
  ABSENCE: 'Absence',
});
export const DAY_TYPE_LIST = Object.freeze([DAY_TYPES.PRESENT, DAY_TYPES.LEAVE, DAY_TYPES.ABSENCE]);

// État de validation (champ `state`).
export const STATES = Object.freeze({
  MISSING: 'missing',
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  VALIDATED: 'validated',
  REJECTED: 'rejected',
});

export const MAX_DAY_HOURS = 14;
export const WORKER_WINDOW_DAYS = 7;
// Rappel « à valider » (pastille, accueil) : seulement les journées des 7 derniers jours,
// la même fenêtre que la saisie du compagnon. Les plus anciennes restent visibles, sans alerte.
export const REVIEW_REMINDER_DAYS = WORKER_WINDOW_DAYS;
export const MAX_REASON_LENGTH = 300;
export const HOUR_SHORTCUTS = Object.freeze([4, 5, 7, 7.5, 8, 9, 10]);

const LEGACY_CHANGE_STATUS = 'DemandeModification';
const STORED_STATES = new Set([STATES.SUBMITTED, STATES.VALIDATED, STATES.REJECTED]);

export function normalizeDayType(status) {
  if (status === DAY_TYPES.PRESENT || status === LEGACY_CHANGE_STATUS) return DAY_TYPES.PRESENT;
  if (status === DAY_TYPES.LEAVE) return DAY_TYPES.LEAVE;
  // Anciennes valeurs (Absent, Maladie, Férié, Absence injustifiée) : une seule nature « Absence ».
  return DAY_TYPES.ABSENCE;
}

export function pointageState(record) {
  if (!record) return STATES.MISSING;
  if (STORED_STATES.has(record.state)) return record.state;
  // Ancien format : une demande de modification portait sur une journée déjà validée.
  if (record.isValidated === true || record.status === LEGACY_CHANGE_STATUS) return STATES.VALIDATED;
  return STATES.SUBMITTED;
}

export function pendingChangeRequest(record) {
  if (!record) return null;
  const request = record.changeRequest;
  if (request && typeof request === 'object' && request.status) {
    return { ...request, status: normalizeDayType(request.status), hours: Number(request.hours) || 0 };
  }
  if (record.status === LEGACY_CHANGE_STATUS) {
    return {
      legacy: true,
      reason: record.absenceReason || '',
      status: DAY_TYPES.PRESENT,
      hours: Number(record.hours) || 0,
      startTime: record.startTime || '',
      endTime: record.endTime || '',
      absenceReason: '',
      requestedAt: record.updatedAt || '',
    };
  }
  return null;
}

export function normalizePointage(record) {
  if (!record) return null;
  const isLegacyChange = record.status === LEGACY_CHANGE_STATUS;
  return {
    ...record,
    dayType: normalizeDayType(record.status),
    state: pointageState(record),
    hours: Number(record.hours) || 0,
    startTime: record.startTime || '',
    endTime: record.endTime || '',
    // Dans l'ancien format, le motif de la demande écrasait le motif d'absence.
    absenceReason: isLegacyChange ? '' : (record.absenceReason || ''),
    rejectReason: record.rejectReason || '',
    changeRequest: pendingChangeRequest(record),
  };
}

export function parseHours(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  const text = String(input ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (!text) return null;
  const hoursAndMinutes = /^(\d{1,2})h(\d{1,2})?$/.exec(text);
  if (hoursAndMinutes) {
    const minutes = Number(hoursAndMinutes[2] || 0);
    if (minutes >= 60) return null;
    return Number(hoursAndMinutes[1]) + minutes / 60;
  }
  const normalized = text.replace(',', '.').replace(/h$/, '');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(normalized)) return null;
  return Number(normalized);
}

export function formatHours(hours, locale = 'fr-FR') {
  const value = Number(hours) || 0;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

// L'horaire du chantier (`workSchedule`) fixe les heures proposées, la pause et les jours travaillés ;
// sans horaire, l'horaire par défaut s'applique (8 h du lundi au jeudi, 5 h le vendredi).

// Fin de journée proposée : heures travaillées, plus la pause du chantier quand la plage la traverse.
export function suggestedEndTime(startTime, hours, schedule = null) {
  return scheduleSuggestedEndTime(schedule, startTime, hours);
}

export function defaultHoursFor(dateString, schedule = null) {
  return defaultDayHours(schedule, dateString);
}

export function workerCanEditDate(dateString, today) {
  if (!dateString || !today) return false;
  return dateString <= today && dateString >= addDays(today, -(WORKER_WINDOW_DAYS - 1));
}

export function isWorkingDay(dateString, schedule = null) {
  return isWorkingDate(schedule, dateString);
}

export function validateEntry(entry) {
  const errors = {};
  const dayType = DAY_TYPE_LIST.includes(entry?.dayType) ? entry.dayType : null;
  if (!dayType) errors.dayType = 'dayTypeRequired';
  const reason = String(entry?.reason || '').trim();
  if (reason.length > MAX_REASON_LENGTH) errors.reason = 'reasonTooLong';

  let hours = 0;
  let startTime = '';
  let endTime = '';
  if (dayType === DAY_TYPES.PRESENT) {
    const parsed = parseHours(entry?.hours);
    if (parsed == null || parsed <= 0 || parsed > MAX_DAY_HOURS) {
      errors.hours = 'hoursInvalid';
    } else if (Math.abs(parsed * 4 - Math.round(parsed * 4)) > 1e-9) {
      errors.hours = 'hoursStep';
    } else {
      hours = Math.round(parsed * 100) / 100;
    }
    startTime = String(entry?.startTime || '');
    endTime = String(entry?.endTime || '');
    const start = timeToMinutes(startTime);
    const end = timeToMinutes(endTime);
    if ((startTime && start == null) || (endTime && end == null)) {
      errors.times = 'timesInvalid';
    } else if (start != null && end != null && end <= start) {
      errors.times = 'timesOrder';
    } else if ((start == null) !== (end == null)) {
      errors.times = 'timesBoth';
    }
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: {
      status: dayType,
      hours,
      startTime,
      endTime,
      absenceReason: dayType === DAY_TYPES.PRESENT ? '' : reason,
    },
  };
}

export function entryFromRecord(record, dateString, schedule = null) {
  if (!record) {
    const hours = defaultHoursFor(dateString, schedule);
    const startTime = defaultStartTime(schedule, dateString);
    return {
      dayType: DAY_TYPES.PRESENT,
      hours: String(hours),
      startTime,
      endTime: suggestedEndTime(startTime, hours, schedule),
      reason: '',
    };
  }
  const normalized = record.dayType ? record : normalizePointage(record);
  return {
    dayType: normalized.dayType,
    hours: normalized.dayType === DAY_TYPES.PRESENT ? String(normalized.hours || '') : '',
    startTime: normalized.startTime || '',
    endTime: normalized.endTime || '',
    reason: normalized.absenceReason || '',
  };
}

export function entryFromChangeRequest(request) {
  return {
    dayType: request.status,
    hours: request.status === DAY_TYPES.PRESENT ? String(request.hours || '') : '',
    startTime: request.startTime || '',
    endTime: request.endTime || '',
    reason: request.absenceReason || '',
  };
}

// ---- Contenu des écritures Firestore ----

export function buildWorkerSubmission(value, now) {
  return {
    ...value,
    state: STATES.SUBMITTED,
    isValidated: false,
    submittedAt: now,
    updatedAt: now,
    reviewedByUid: null,
    reviewedAt: null,
    rejectReason: null,
    changeRequest: null,
  };
}

export function buildChangeRequest(value, reason, now) {
  return {
    changeRequest: {
      status: value.status,
      hours: value.hours,
      startTime: value.startTime,
      endTime: value.endTime,
      absenceReason: value.absenceReason,
      reason: String(reason || '').trim(),
      requestedAt: now,
    },
    updatedAt: now,
  };
}

export function buildCancelChangeRequest(now) {
  return { changeRequest: null, updatedAt: now };
}

function reviewStamp(reviewerUid, now) {
  return { reviewedByUid: reviewerUid, reviewedAt: now, updatedAt: now };
}

export function buildValidation(record, reviewerUid, now) {
  return {
    status: normalizeDayType(record?.status),
    state: STATES.VALIDATED,
    isValidated: true,
    rejectReason: null,
    ...reviewStamp(reviewerUid, now),
  };
}

export function buildRejection(reason, reviewerUid, now) {
  return {
    state: STATES.REJECTED,
    isValidated: false,
    rejectReason: String(reason || '').trim(),
    changeRequest: null,
    ...reviewStamp(reviewerUid, now),
  };
}

export function buildCorrection(value, reviewerUid, now) {
  return {
    ...value,
    state: STATES.VALIDATED,
    isValidated: true,
    rejectReason: null,
    changeRequest: null,
    ...reviewStamp(reviewerUid, now),
  };
}

export function buildAcceptChange(record, reviewerUid, now) {
  const request = pendingChangeRequest(record);
  if (!request) return null;
  return buildCorrection({
    status: request.status,
    hours: request.status === DAY_TYPES.PRESENT ? request.hours : 0,
    startTime: request.status === DAY_TYPES.PRESENT ? request.startTime || '' : '',
    endTime: request.status === DAY_TYPES.PRESENT ? request.endTime || '' : '',
    absenceReason: request.status === DAY_TYPES.PRESENT ? '' : request.absenceReason || '',
  }, reviewerUid, now);
}

export function buildRejectChange(record, reason, reviewerUid, now) {
  const normalized = normalizePointage(record);
  return {
    status: normalized.dayType,
    absenceReason: normalized.absenceReason,
    state: STATES.VALIDATED,
    isValidated: true,
    changeRequest: null,
    rejectReason: String(reason || '').trim(),
    ...reviewStamp(reviewerUid, now),
  };
}

// ---- Synthèses ----

export function needsReview(record) {
  const normalized = record?.dayType ? record : normalizePointage(record);
  if (!normalized) return false;
  return normalized.state === STATES.SUBMITTED || Boolean(normalized.changeRequest);
}

export function countPendingReviews(records) {
  return (records || []).filter(needsReview).length;
}

// Journées à traiter, séparées entre rappel (7 derniers jours, ou date future) et plus anciennes.
export function splitPendingReviews(records, today) {
  const since = today ? addDays(today, -(REVIEW_REMINDER_DAYS - 1)) : '';
  let recent = 0;
  let older = 0;
  (records || []).forEach(record => {
    const normalized = record?.dayType ? record : normalizePointage(record);
    if (!normalized || !needsReview(normalized)) return;
    if (since && normalized.date && normalized.date < since) older += 1;
    else recent += 1;
  });
  return { recent, older };
}

export function summarizeWeek(records, weekDates, today, schedule = null) {
  const byDate = new Map();
  (records || []).forEach(record => {
    const normalized = normalizePointage(record);
    if (normalized && weekDates.includes(normalized.date)) byDate.set(normalized.date, normalized);
  });

  const counts = { submitted: 0, validated: 0, rejected: 0, changes: 0, missing: 0, absences: 0, leave: 0 };
  let totalHours = 0;
  let validatedHours = 0;
  const days = weekDates.map(date => {
    const record = byDate.get(date) || null;
    const missing = !record && isWorkingDay(date, schedule) && date < today;
    if (missing) counts.missing += 1;
    if (record) {
      counts[record.state] = (counts[record.state] || 0) + 1;
      if (record.changeRequest) counts.changes += 1;
      if (record.dayType === DAY_TYPES.ABSENCE) counts.absences += 1;
      if (record.dayType === DAY_TYPES.LEAVE) counts.leave += 1;
      if (record.dayType === DAY_TYPES.PRESENT && record.state !== STATES.REJECTED) {
        totalHours += record.hours;
        if (record.state === STATES.VALIDATED) validatedHours += record.hours;
      }
    }
    return { date, record, missing };
  });

  return { days, counts, totalHours, validatedHours };
}
