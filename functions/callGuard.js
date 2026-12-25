// Garde commune des fonctions appelées par le navigateur : App Check et fréquence.
const { HttpsError } = require("firebase-functions/v2/https");

// App Check exigé seulement quand ENFORCE_APP_CHECK=true (functions/.env.<projet>). À activer après avoir
// vérifié dans la console Firebase que les appels légitimes portent bien un jeton, sinon l'application se ferme.
const appCheckEnforced = (env = process.env) => env.ENFORCE_APP_CHECK === "true";

// Limite par compte, tenue en mémoire de chaque instance : sans lecture ni écriture Firestore. Elle freine un
// compte qui boucle ; ce n'est pas un compteur exact quand plusieurs instances tournent.
function createRateLimiter({ limit = 60, windowMs = 60000, maxKeys = 5000, now = () => Date.now() } = {}) {
  const windows = new Map();
  return key => {
    const time = now();
    const current = windows.get(key);
    if (!current || time - current.start >= windowMs) {
      if (windows.size >= maxKeys) {
        for (const [other, value] of windows) if (time - value.start >= windowMs) windows.delete(other);
        if (windows.size >= maxKeys) windows.delete(windows.keys().next().value);
      }
      windows.set(key, { start: time, count: 1 });
      return true;
    }
    current.count += 1;
    return current.count <= limit;
  };
}

const allowCall = createRateLimiter();

function requireCallRate(request, allow = allowCall) {
  if (!allow(request.auth?.uid || "anonymous")) {
    throw new HttpsError("resource-exhausted", "Trop de demandes. Réessayez dans une minute.", { reason: "rate-limited" });
  }
}

module.exports = { appCheckEnforced, createRateLimiter, requireCallRate };
