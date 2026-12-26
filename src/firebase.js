import {
  clearIndexedDbPersistence, connectFirestoreEmulator, initializeFirestore, memoryLocalCache,
  persistentLocalCache, persistentMultipleTabManager, terminate, waitForPendingWrites,
} from "firebase/firestore";
import { EMULATOR_HOST, EMULATOR_PORTS, USE_EMULATORS, app } from "./firebaseAuth";
import { createLocalData } from "./utils/localData";

// Données : chargées avec l'application, jamais par la coque. L'identité (app, auth, App Check) vient de firebaseAuth.js.
export * from "./firebaseAuth";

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
// Renvoie false s'il en reste.
export const flushPendingWrites = () => Promise.race([
  waitForPendingWrites(db).then(() => true, () => true),
  new Promise(resolve => { setTimeout(resolve, 3000, false); }),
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
