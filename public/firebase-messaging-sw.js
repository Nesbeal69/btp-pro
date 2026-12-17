importScripts('https://www.gstatic.com/firebasejs/13.2.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.2.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyB6NIS1-Q0VwUQltAae-77oHL79FVsXH_w",
  authDomain: "batirplus.firebaseapp.com",
  projectId: "batirplus",
  storageBucket: "batirplus.firebasestorage.app",
  messagingSenderId: "784365309479",
  appId: "1:784365309479:web:160eebc83b598851a88802"
});

const messaging = firebase.messaging();

// Texte de secours si le serveur n'a pas fourni de message (normalement toujours présent).
const FALLBACK_BODIES = {
  fr: "Vous avez une nouvelle notification.",
  en: "You have a new notification.",
  pt: "Tem uma nova notificação.",
  ro: "Aveți o notificare nouă."
};

messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};
  const notification = payload.notification || {};
  const language = FALLBACK_BODIES[data.language] ? data.language : "fr";
  const title = notification.title || data.title || "BÂTIR+ PRO";
  const body = notification.body || data.body || FALLBACK_BODIES[language];
  const url = data.url || "/";

  // Rendu sobre : icône de l'application (légère), badge monochrome pour la barre d'état Android.
  return self.registration.showNotification(title, {
    body,
    lang: language,
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: data.notificationId || undefined,
    data: { url }
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || "/", self.location.origin);
  const safeDestination = destination.origin === self.location.origin
    ? destination.href
    : `${self.location.origin}/`;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    });
    const appWindow = windows.find(client => new URL(client.url).origin === self.location.origin);

    if (appWindow) {
      const focusedWindow = appWindow.url === safeDestination
        ? appWindow
        : await appWindow.navigate(safeDestination) || appWindow;
      return focusedWindow.focus();
    }

    return self.clients.openWindow(safeDestination);
  })());
});
