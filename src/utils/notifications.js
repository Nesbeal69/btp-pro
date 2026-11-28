import { getToken, onMessage } from "firebase/messaging";
import { collection, addDoc, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db, getMessagingInstance } from "../firebase";

export async function activerNotifications({ vapidKey, userId = null }) {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { ok: false, message: "Notifications non supportées sur cet appareil." };
  }

  const messaging = await getMessagingInstance();
  if (!messaging) {
    return {
      ok: false,
      message: "Sur iPhone, installe d'abord l'appli sur l'écran d'accueil via Safari."
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { ok: false, message: "Permission de notification refusée ou bloquée." };
  }

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");

  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    return { ok: false, message: "Impossible de récupérer le token de notification." };
  }

  // Enregistrement dans Firestore
  if (userId) {
    await setDoc(
      doc(db, "fcmTokens", userId),
      {
        token,
        userId,
        userAgent: navigator.userAgent,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    await setDoc(
      doc(db, "users", userId),
      {
        fcmToken: token,
        fcmUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } else {
    await addDoc(collection(db, "fcmTokens"), {
      token,
      userId: null,
      userAgent: navigator.userAgent,
      updatedAt: serverTimestamp(),
    });
  }

  return { ok: true, token, message: "Notifications activées !" };
}

export async function ecouterNotificationsPremierPlan(callback) {
  const messaging = await getMessagingInstance();
  if (!messaging) return () => {};
  return onMessage(messaging, callback);
}