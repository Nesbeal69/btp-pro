// Identité seule : tout ce que la coque (AppShell.jsx) charge avant l'écran de connexion. Sans Firestore.
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import {
  browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth,
} from "firebase/auth";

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

// Application installée sur l'écran d'accueil d'un iPhone : la fenêtre Google y perd le lien avec l'application. La
// connexion passe donc par une redirection, qui demande que les pages d'identité soient servies par notre propre
// domaine (vercel.json, /__/auth). Partout ailleurs, rien ne change.
export const INSTALLED_IOS = typeof navigator !== "undefined" && navigator.standalone === true;
const OWN_AUTH_DOMAIN = "www.batirpluspro.com";
const useOwnAuthDomain = INSTALLED_IOS && typeof window !== "undefined" && window.location.hostname === OWN_AUTH_DOMAIN;

const productionConfig = {
  apiKey: "AIzaSyB6NIS1-Q0VwUQltAae-77oHL79FVsXH_w",
  authDomain: useOwnAuthDomain ? OWN_AUTH_DOMAIN : "batirplus.firebaseapp.com",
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
if (typeof window !== "undefined" && !USE_EMULATORS) {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider("6LfGMT8uAAAAALWkdDDLCOkhk6oQFCsmE_JYDPl5"),
    isTokenAutoRefreshEnabled: true,
  });
}

// Mêmes persistances que getAuth(), sans la connexion par fenêtre Google (inutilisée) : sur mobile et Safari,
// getAuth() attend le chargement d'une iframe avant de dire si une session est ouverte.
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
});
if (USE_EMULATORS) {
  connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
}
