import { deleteToken, getToken, onMessage } from "firebase/messaging";
import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db, getMessagingInstance } from "../firebase";
import { registerOwnedToken, releaseDevice, removeOwnedToken } from "./fcmTokenLifecycle";

export const VAPID_KEY = "BObEpIaa54lTV4WW9t0AUAZvf7Q4a4EAfmPZHNkx8In76ZF8I5_goElSEEQoCwJqThnOmLLoa8SSg9FrEJ3H09A";

let tokenQueue = Promise.resolve();
let logoutInProgress = false;

function enqueueTokenOperation(operation) {
  const result = tokenQueue.then(operation);
  tokenQueue = result.catch(() => {});
  return result;
}

function requireCurrentUser(userId) {
  if (!userId || auth?.currentUser?.uid !== userId) {
    throw new Error("La session a changé pendant la gestion des notifications.");
  }
}

function withWriteTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Le serveur n'a pas confirmé la mise à jour du token push.")), 10000);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function getMessagingAndRegistration() {
  if (typeof window === "undefined" || !("Notification" in window)
    || !("serviceWorker" in navigator)) {
    return null;
  }

  const messaging = await getMessagingInstance();
  if (!messaging) return null;

  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration ? { messaging, registration } : null;
}

// `reason` : clé de notifications.errors (traductions).
async function activateNotifications({ vapidKey, userId, requestPermission }) {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { ok: false, reason: 'unsupported' };
  }
  if (!userId || auth?.currentUser?.uid !== userId) {
    return { ok: false, reason: 'signIn' };
  }
  if (!("serviceWorker" in navigator)) {
    return { ok: false, reason: 'unsupported' };
  }

  const messaging = await getMessagingInstance();
  if (!messaging) {
    return { ok: false, reason: 'install' };
  }

  const permission = Notification.permission === "granted"
    ? "granted"
    : requestPermission ? await Notification.requestPermission() : Notification.permission;
  if (permission !== "granted") {
    return { ok: false, reason: 'denied' };
  }

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
    scope: "/",
  });
  const token = await registerOwnedToken({
    getToken: () => {
      requireCurrentUser(userId);
      return getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
    },
    saveToken: tokenToSave => {
      requireCurrentUser(userId);
      return withWriteTimeout(setDoc(doc(db, "fcmTokens", tokenToSave), {
        token: tokenToSave,
        userId,
        userAgent: navigator.userAgent,
        updatedAt: serverTimestamp(),
      }, { merge: true }));
    },
    revokeToken: async () => {
      requireCurrentUser(userId);
      if (!await deleteToken(messaging)) throw new Error("La révocation du token a échoué.");
      console.warn("Ancien token push révoqué ; son document Firestore pourra être supprimé lors d'un prochain envoi.");
    },
  });

  return { ok: true, token };
}

// Copie locale de l'application, pour l'ouvrir sans réseau. Même service worker que les push : aucun droit demandé ici.
export function installerModeHorsLigne() {
  if (!import.meta.env.PROD || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" })
    .catch(error => console.warn("Mode hors connexion indisponible :", error));
}

export function activerNotifications({ vapidKey = VAPID_KEY, userId }) {
  return enqueueTokenOperation(() => {
    if (logoutInProgress) throw new Error("Déconnexion en cours.");
    return activateNotifications({ vapidKey, userId, requestPermission: true });
  });
}

async function deactivateNotifications({ vapidKey, userId }) {
  if (!userId || auth?.currentUser?.uid !== userId) {
    return { ok: false, reason: 'signIn' };
  }

  const messagingContext = await getMessagingAndRegistration();
  if (!messagingContext) {
    return { ok: true };
  }

  requireCurrentUser(userId);
  const subscription = await messagingContext.registration.pushManager.getSubscription();
  if (!subscription) return { ok: true };
  const token = Notification.permission === "granted"
    ? await getToken(messagingContext.messaging, {
      vapidKey,
      serviceWorkerRegistration: messagingContext.registration,
    })
    : null;
  const result = await removeOwnedToken({
    token,
    deleteDocument: tokenToDelete => {
      requireCurrentUser(userId);
      return withWriteTimeout(deleteDoc(doc(db, "fcmTokens", tokenToDelete)));
    },
    revokeToken: async () => {
      requireCurrentUser(userId);
      if (!await deleteToken(messagingContext.messaging)) {
        throw new Error("La révocation du token a échoué.");
      }
      if (!token) {
        const subscription = await messagingContext.registration.pushManager.getSubscription();
        if (subscription && !await subscription.unsubscribe()) {
          throw new Error("La désinscription des notifications a échoué.");
        }
      }
    },
  });
  if (result.documentDenied || !token) {
    console.warn("Token push révoqué ; son ancien document Firestore pourra être supprimé lors d'un prochain envoi.");
  }

  return { ok: true };
}

export function desactiverNotifications({ vapidKey = VAPID_KEY, userId }) {
  return enqueueTokenOperation(() => deactivateNotifications({ vapidKey, userId }));
}

export function preparerDeconnexionNotifications(userId) {
  logoutInProgress = true;
  // Ne bloque jamais la déconnexion : au plus 12 s, et l'appareil est désinscrit localement en cas d'échec.
  return releaseDevice({
    online: navigator.onLine !== false,
    deactivate: () => enqueueTokenOperation(async () => {
      const result = await deactivateNotifications({ vapidKey: VAPID_KEY, userId });
      if (!result.ok) throw new Error(result.reason);
    }),
    unsubscribe: async () => {
      const registration = await navigator.serviceWorker?.getRegistration('/');
      await (await registration?.pushManager?.getSubscription())?.unsubscribe();
    },
  });
}

export function terminerDeconnexionNotifications() {
  logoutInProgress = false;
}

export function synchroniserNotificationsSession(userId) {
  return enqueueTokenOperation(async () => {
    if (logoutInProgress || auth?.currentUser?.uid !== userId
      || typeof window === "undefined" || !("Notification" in window)) return;
    const enabled = window.localStorage.getItem(`btp:fcm-enabled:${userId}`) === "true";
    if (enabled && Notification.permission === "granted") {
      const result = await activateNotifications({ vapidKey: VAPID_KEY, userId, requestPermission: false });
      if (!result.ok) throw new Error(result.reason);
    } else {
      await deactivateNotifications({ vapidKey: VAPID_KEY, userId });
    }
  });
}

export async function ecouterNotificationsPremierPlan(callback) {
  const messaging = await getMessagingInstance();
  if (!messaging) return () => {};
  return onMessage(messaging, callback);
}
