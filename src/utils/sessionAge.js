// Durée d'une session sur l'appareil, d'après le repère `loginTimestamp` (ms).
// - « Rester connecté » coché : 30 jours sans utilisation, chaque utilisation repousse l'échéance ;
// - décoché : 24 h au plus depuis la connexion (Firebase la ferme déjà avec l'onglet).
const DAY_MS = 24 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 30 * DAY_MS;
export const SESSION_ONLY_MS = DAY_MS;
const RENEW_EVERY_MS = 60 * 60 * 1000;

const parse = timestamp => {
  const value = Number.parseInt(timestamp || '', 10);
  return Number.isFinite(value) ? value : null;
};

export function sessionExpired({ timestamp, sessionOnly = false, now = Date.now() }) {
  const since = parse(timestamp);
  return since != null && now - since > (sessionOnly ? SESSION_ONLY_MS : SESSION_IDLE_MS);
}

// Nouveau repère à enregistrer, ou null s'il n'y a rien à écrire (une fois par heure au plus).
export function renewedTimestamp({ timestamp, sessionOnly = false, now = Date.now() }) {
  const since = parse(timestamp);
  if (since == null) return String(now);
  if (sessionOnly || (since <= now && now - since < RENEW_EVERY_MS)) return null;
  return String(now);
}
