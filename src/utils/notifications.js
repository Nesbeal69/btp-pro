import { deleteToken, getToken, onMessage } from "firebase/messaging";
import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db, getMessagingInstance } from "../firebase";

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

export async function activerNotifications({ vapidKey, userId }) {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { ok: false, message: "Notifications non supportées sur cet appareil." };
  }
  if (!userId || auth?.currentUser?.uid !== userId) {
    return { ok: false, message: "Connectez-vous pour activer les notifications." };
  }
  if (!("serviceWorker" in navigator)) {
    return { ok: false, message: "Le service worker n'est pas supporté sur ce navigateur." };
  }

  const messaging = await getMessagingInstance();
  if (!messaging) {
    return {
      ok: false,
      message: "Sur iPhone, installe d'abord l'appli sur l'écran d'accueil via Safari."
    };
  }

  const permission = Notification.permission === "granted"
    ? "granted"
    : await Notification.requestPermission();
  if (permission !== "granted") {
    return { ok: false, message: "Permission de notification refusée ou bloquée." };
  }

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
    scope: "/",
  });
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) {
    return { ok: false, message: "Impossible de récupérer le token de notification." };
  }

  await setDoc(doc(db, "fcmTokens", token), {
    token,
    userId,
    userAgent: navigator.userAgent,
    updatedAt: serverTimestamp(),
  }, { merge: true });

  return { ok: true, token, message: "Notifications activées sur cet appareil." };
}

export async function desactiverNotifications({ vapidKey, userId }) {
  if (!userId || auth?.currentUser?.uid !== userId) {
    return { ok: false, message: "Connectez-vous pour désactiver les notifications." };
  }

  const messagingContext = await getMessagingAndRegistration();
  if (!messagingContext) {
    return { ok: false, message: "Aucune inscription de notification n'a été trouvée." };
  }

  const token = await getToken(messagingContext.messaging, {
    vapidKey,
    serviceWorkerRegistration: messagingContext.registration,
  });
  if (token) {
    await deleteDoc(doc(db, "fcmTokens", token));
  }
  await deleteToken(messagingContext.messaging);

  return { ok: true, message: "Notifications désactivées sur cet appareil." };
}

export async function ecouterNotificationsPremierPlan(callback) {
  const messaging = await getMessagingInstance();
  if (!messaging) return () => {};
  return onMessage(messaging, callback);
}
