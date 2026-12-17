// État des notifications in-app : lecture propre à chaque destinataire et durée de conservation.

/** Durée de conservation d'une notification avant suppression automatique (TTL Firestore sur `expireAt`). */
export const NOTIFICATION_RETENTION_DAYS = 60;
/** Nombre maximal de notifications chargées par requête (les plus récentes d'abord). */
export const NOTIFICATION_QUERY_LIMIT = 50;
/** Taille maximale de la liste des lecteurs d'une notification partagée (bornée par les règles). */
export const NOTIFICATION_MAX_READERS = 1000;
export const NOTIFICATION_TITLE_MAX = 200;
export const NOTIFICATION_MESSAGE_MAX = 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Date d'expiration d'une notification créée à `now`. */
export function notificationExpiry(now = new Date()) {
  return new Date(now.getTime() + NOTIFICATION_RETENTION_DAYS * DAY_MS);
}

/**
 * Une notification est lue pour un utilisateur s'il figure dans `readBy`.
 * L'ancien drapeau partagé `read: true` reste respecté pour l'historique déjà marqué.
 */
export function isNotificationRead(notification, uid) {
  if (!notification) return true;
  if (notification.read === true) return true;
  return Boolean(uid) && Array.isArray(notification.readBy) && notification.readBy.includes(uid);
}

/** Notifications à marquer lues pour cet utilisateur (une seule fois chacune). */
export function notificationsToMarkRead(notifications, uid) {
  if (!uid) return [];
  const seen = new Set();
  return (Array.isArray(notifications) ? notifications : []).filter(notification => {
    const id = notification?.firestoreId;
    if (!id || seen.has(id) || isNotificationRead(notification, uid)) return false;
    if (Array.isArray(notification.readBy) && notification.readBy.length >= NOTIFICATION_MAX_READERS) return false;
    seen.add(id);
    return true;
  });
}

/** Titre et message bornés aux tailles acceptées par les règles Firestore. */
export function boundedNotificationText(title, message) {
  return {
    title: String(title ?? '').slice(0, NOTIFICATION_TITLE_MAX),
    message: String(message ?? '').slice(0, NOTIFICATION_MESSAGE_MAX),
  };
}
