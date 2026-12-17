// Conservation des notifications : alignée sur src/utils/notificationState.js (TTL Firestore sur `expireAt`).
const NOTIFICATION_RETENTION_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Date d'expiration d'une notification créée à `createdAt` (ISO, Date ou maintenant par défaut). */
function notificationExpiry(createdAt) {
  const base = createdAt instanceof Date ? createdAt : new Date(createdAt || Date.now());
  const time = Number.isNaN(base.getTime()) ? Date.now() : base.getTime();
  return new Date(time + NOTIFICATION_RETENTION_DAYS * DAY_MS);
}

/** Champs communs à toute nouvelle notification : lecture vierge et expiration. */
function notificationLifecycle(createdAt) {
  return { read: false, readBy: [], expireAt: notificationExpiry(createdAt) };
}

module.exports = { NOTIFICATION_RETENTION_DAYS, notificationExpiry, notificationLifecycle };
