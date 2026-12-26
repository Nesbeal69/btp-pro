// Deux rôles : ouvrir l'application sans réseau (fichiers publics seulement, jamais de données) et afficher les push.
// Page : réseau d'abord, copie locale en secours. Fichiers /assets/ : leur nom change à chaque version, copie locale d'abord.
const SHELL_CACHE = 'btp-shell-v1';
const ASSET_CACHE = 'btp-assets-v1';
const MAX_ASSETS = 250;
const PAGE_WAIT_MS = 6000;
const APP_PAGES = ['/', '/login', '/onboarding', '/entreprise'];
const isAppPage = path => APP_PAGES.includes(path.length > 1 ? path.replace(/\/$/, '') : path);

const isHtml = response => response.ok && (response.headers.get('content-type') || '').includes('text/html');

async function keepAsset(request, response) {
  const cache = await caches.open(ASSET_CACHE);
  await cache.put(request, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map(key => cache.delete(key)));
}

async function openPage(event) {
  const network = fetch(event.request).then(async response => {
    if (isHtml(response)) await (await caches.open(SHELL_CACHE)).put('/', response.clone());
    return response;
  });
  const saved = await (await caches.open(SHELL_CACHE)).match('/');
  if (!saved) return network;
  event.waitUntil(network.catch(() => {}));
  return Promise.race([
    network.catch(() => saved),
    new Promise(resolve => { setTimeout(resolve, PAGE_WAIT_MS, saved); })
  ]);
}

async function openAsset(event) {
  const saved = await caches.match(event.request);
  if (saved) return saved;
  const response = await fetch(event.request);
  if (response.ok && !isHtml(response)) event.waitUntil(keepAsset(event.request, response.clone()));
  return response;
}

async function openPublicFile(event) {
  try {
    const response = await fetch(event.request);
    if (response.ok && !isHtml(response)) event.waitUntil(caches.open(SHELL_CACHE).then(cache => cache.put(event.request, response.clone())));
    return response;
  } catch (error) {
    const saved = await caches.match(event.request);
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener('install', event => {
  // Sans réseau suffisant, l'installation réussit quand même : les push ne dépendent pas de cette copie.
  event.waitUntil((async () => {
    const response = await fetch('/', { cache: 'no-cache' });
    if (!isHtml(response)) return;
    const html = await response.clone().text();
    await (await caches.open(SHELL_CACHE)).put('/', response);
    const files = [...new Set(html.match(/\/assets\/[\w.~-]+\.(?:js|css|woff2)/g) || [])];
    await Promise.all(files.map(async file => {
      const asset = await fetch(file);
      if (asset.ok && !isHtml(asset)) await keepAsset(file, asset);
    }));
  })().catch(() => {}));
});

self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (isAppPage(url.pathname)) event.respondWith(openPage(event));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(openAsset(event));
  } else if (/^\/(icons\/|logo|recovery\.js$|manifest\.json$)/.test(url.pathname)) {
    event.respondWith(openPublicFile(event));
  }
});


// Navigateur sans push (iPhone hors écran d'accueil) : l'ouverture sans réseau reste disponible.
try {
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
} catch (error) {
  console.warn('Push indisponible sur ce navigateur :', error);
}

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
