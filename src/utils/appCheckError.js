// Refus d'App Check (domaine non autorisé, bloqueur de publicités) à la connexion ou à l'inscription.
// Firebase renvoie « auth/firebase-app-check-token-is-invalid. », point final compris.
export const isAppCheckError = error => /^(auth\/firebase-app-check-token-is-invalid\.?$|appcheck\/)/.test(String(error?.code || ''));
