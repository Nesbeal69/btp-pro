import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { getMessaging, isSupported as isMessagingSupported } from "firebase/messaging";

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

export const auth = getAuth(app);
export const db = getFirestore(app);
if (USE_EMULATORS) {
  connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
  connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORTS.firestore);
}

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
  const supported = await isMessagingSupported().catch(() => false);
  if (!supported) return null;
  return getMessaging(app);
}