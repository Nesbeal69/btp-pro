import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getMessaging, isSupported as isMessagingSupported } from "firebase/messaging";

const firebaseConfig = {
  apiKey: "AIzaSyB6NIS1-Q0VwUQltAae-77oHL79FVsXH_w",
  authDomain: "batirplus.firebaseapp.com",
  projectId: "batirplus",
  storageBucket: "batirplus.firebasestorage.app",
  messagingSenderId: "784365309479",
  appId: "1:784365309479:web:160eebc83b598851a88802",
  measurementId: "G-8G718D7WD"
};

if (typeof window !== "undefined" && window.location.hostname === "localhost") {
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

export const app = initializeApp(firebaseConfig);

export const appCheck =
  typeof window !== "undefined"
    ? initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider("6LfGMT8uAAAAALWkdDDLCOkhk6oQFCsmE_JYDPl5"),
        isTokenAutoRefreshEnabled: true,
      })
    : null;

export const auth = getAuth(app);
export const db = getFirestore(app);

// Google Analytics n'est plus chargé automatiquement : il dépose des traceurs soumis
// au consentement préalable (CNIL). N'appeler enableAnalytics() qu'après un accord
// explicite recueilli par un bandeau de consentement.
export let analytics = null;
export async function enableAnalytics() {
  if (typeof window === "undefined" || analytics) return analytics;
  const { getAnalytics, isSupported } = await import("firebase/analytics");
  const supported = await isSupported().catch(() => false);
  if (supported) analytics = getAnalytics(app);
  return analytics;
}

export async function getMessagingInstance() {
  if (typeof window === "undefined") return null;
  const supported = await isMessagingSupported().catch(() => false);
  if (!supported) return null;
  return getMessaging(app);
}