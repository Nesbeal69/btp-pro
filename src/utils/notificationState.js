// État des notifications in-app : lecture propre à chaque destinataire.
// Les notifications sont créées uniquement par les Cloud Functions (un document par destinataire, visé par son UID,
// conservé 7 jours via le TTL Firestore sur `expireAt`).
/** Nombre maximal de notifications chargées par requête (les plus récentes d'abord). */
export const NOTIFICATION_QUERY_LIMIT = 50;
/** Taille maximale de la liste des lecteurs d'une notification partagée (bornée par les règles). */
export const NOTIFICATION_MAX_READERS = 1000;
/**
 * Fin de lecture des anciennes notifications partagées (ciblées par équipe ou identifiant numérique).
 * Créées au plus tard le jour du déploiement de l'étape 2, elles expirent 7 jours après : passé cette date,
 * leurs requêtes ne sont plus ouvertes et le code correspondant peut être retiré.
 */
export const LEGACY_NOTIFICATIONS_UNTIL = '2027-01-15T00:00:00.000Z';

/** Les requêtes des anciennes notifications partagées restent ouvertes jusqu'à la date de fin. */
export function legacyNotificationsActive(now = new Date()) {
  return now.getTime() < Date.parse(LEGACY_NOTIFICATIONS_UNTIL);
}

/** Notification personnelle (modèle serveur) : elle ne concerne que l'utilisateur dont elle porte l'UID. */
export function isPersonalNotification(notification) {
  return typeof notification?.targetUserUid === 'string' && notification.targetUserUid !== '';
}

/** Une notification personnelle n'est affichée qu'à son destinataire. */
export function isNotificationForUser(notification, uid) {
  return Boolean(uid) && isPersonalNotification(notification) && notification.targetUserUid === uid;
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
