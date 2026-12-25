import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import {
  browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth,
} from "firebase/auth";
import {
  clearIndexedDbPersistence, connectFirestoreEmulator, initializeFirestore, memoryLocalCache,
  persistentLocalCache, persistentMultipleTabManager, terminate, waitForPendingWrites,
} from "firebase/firestore";
import { createLocalData } from "./utils/localData";

// Mode émulateur (npm run dev:local) : projet fictif « demo-… », Auth / Firestore / Functions locaux.
// Aucun appel aux services de production : un projet « demo- » n'existe pas côté Google.
// Activé seulement par VITE_FIREBASE_EMULATORS=true (fichier .env.emulators) et seulement sur localhost.
export const EMULATOR_PROJECT_ID = "demo-btp-pro-local";
export const EMULATOR_HOST = "127.0.0.1";
export const EMULATOR_PORTS = Object.freeze({ auth: 9099, firestore: 8080, functions: 5001, storage: 9199 });
const isLocalHost = typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname);
export const USE_EMULATORS = import.meta.env?.VITE_FIREBASE_EMULATORS === "true";
if (USE_EMULATORS && typeof window !== "undefined" && !isLocalHost) {
  throw new Error("Le mode émulateur n'est autorisé que sur localhost.");
}

const emulatorConfig = {
  apiKey: "demo-api-key",
  authDomain: "localhost",
  projectId: EMULATOR_PROJECT_ID,
  storageBucket: `${EMULATOR_PROJECT_ID}.appspot.com`,
  messagingSenderId: "0",
  appId: "1:0:web:0",
};

const productionConfig = {
  apiKey: "AIzaSyB6NIS1-Q0VwUQltAae-77oHL79FVsXH_w",
  authDomain: "batirplus.firebaseapp.com",
  projectId: "batirplus",
  storageBucket: "batirplus.firebasestorage.app",
  messagingSenderId: "784365309479",
  appId: "1:784365309479:web:160eebc83b598851a88802",
  measurementId: "G-8G718D7WD"
};

const firebaseConfig = USE_EMULATORS ? emulatorConfig : productionConfig;

if (!USE_EMULATORS && typeof window !== "undefined" && window.location.hostname === "localhost") {
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

export const app = initializeApp(firebaseConfig);

// App Check : production seulement (les émulateurs ne le vérifient pas).
export const appCheck =
  typeof window !== "undefined" && !USE_EMULATORS
    ? initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider("6LfGMT8uAAAAALWkdDDLCOkhk6oQFCsmE_JYDPl5"),
        isTokenAutoRefreshEnabled: true,
      })
    : null;

// Mêmes persistances que getAuth(), sans la connexion par fenêtre Google (inutilisée) : sur mobile et Safari,
// getAuth() attend le chargement d'une iframe avant de dire si une session est ouverte.
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
});
if (USE_EMULATORS) {
  connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
}

// Cache Firestore sur disque, partagé entre les onglets et effacé en fin de session (utils/localData.js).
// `db` change donc à la déconnexion : l'importer directement, ne pas en garder de copie (voir onDbChange).
function openFirestore(persistent) {
  const firestore = initializeFirestore(app, {
    localCache: persistent ? persistentLocalCache({ tabManager: persistentMultipleTabManager() }) : memoryLocalCache(),
  });
  if (USE_EMULATORS) connectFirestoreEmulator(firestore, EMULATOR_HOST, EMULATOR_PORTS.firestore);
  return firestore;
}
export let db;
let dbListener = null;
export const localData = createLocalData({
  storage: () => window.localStorage,
  session: () => window.sessionStorage,
  open: openFirestore,
  close: terminate,
  erase: clearIndexedDbPersistence,
  onOpen: firestore => { db = firestore; dbListener?.(firestore); },
  // Un onglet figé ne bloque pas la connexion : au bout de 5 s, on continue sans attendre.
  lock: action => {
    if (!navigator.locks || !AbortSignal.timeout) return action();
    let started = false;
    return navigator.locks.request('btp:local-data', { signal: AbortSignal.timeout(5000) }, () => { started = true; return action(); })
      .catch(error => { if (started) throw error; return action(); });
  },
});
export function onDbChange(listener) {
  dbListener = listener;
  listener(db);
}

// Avant une déconnexion : laisse 3 s aux saisies pas encore envoyées, effacées ensuite avec le cache.
export const flushPendingWrites = () => Promise.race([
  waitForPendingWrites(db).catch(() => {}),
  new Promise(resolve => { setTimeout(resolve, 3000); }),
]);

// Google Analytics n'est plus chargé automatiquement : il dépose des traceurs soumis
// au consentement préalable (CNIL). N'appeler enableAnalytics() qu'après un accord
// explicite recueilli par un bandeau de consentement.
export let analytics = null;
export async function enableAnalytics() {
  if (typeof window === "undefined" || analytics || USE_EMULATORS) return analytics;
  const { getAnalytics, isSupported } = await import("firebase/analytics");
  const supported = await isSupported().catch(() => false);
  if (supported) analytics = getAnalytics(app);
  return analytics;
}

export async function getMessagingInstance() {
  if (typeof window === "undefined" || USE_EMULATORS) return null;
  const { getMessaging, isSupported } = await import("firebase/messaging");
  const supported = await isSupported().catch(() => false);
  if (!supported) return null;
  return getMessaging(app);
}