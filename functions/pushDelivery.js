// Envoi d'un push aux appareils d'une ou plusieurs personnes, avec nouvel essai sans doublon.
//
// La fonction appelante est relancée par la plateforme quand elle échoue (`retry: true`). Une erreur n'est donc levée
// que si aucun appareil n'a rien reçu : dès qu'un envoi a réussi, on ne recommence pas.

const INVALID_TOKEN_CODES = new Set(["messaging/invalid-registration-token", "messaging/registration-token-not-registered"]);
const TRANSIENT_CODES = new Set([
  "messaging/server-unavailable", "messaging/internal-error", "messaging/message-rate-exceeded", "messaging/unknown-error",
  "app/network-error", "app/network-timeout",
]);
const BATCH = 500;
// Au-delà, une alerte relancée arriverait hors sujet : elle reste dans la cloche.
const RETRY_WINDOW_MS = 30 * 60 * 1000;

const pastRetryWindow = (eventTime, now = new Date()) => {
  const created = Date.parse(eventTime || "");
  return Number.isFinite(created) && now.getTime() - created > RETRY_WINDOW_MS;
};

// records : [{ reference, token }]. Les appareils disparus sont oubliés ; un échec de ce ménage ne relance pas l'envoi.
async function deliver(messaging, records, message, { onWarn = () => {} } = {}) {
  let sent = 0;
  let failed = 0;
  let transient = null;
  for (let index = 0; index < records.length; index += BATCH) {
    const chunk = records.slice(index, index + BATCH);
    let responses;
    try {
      ({ responses } = await messaging.sendEachForMulticast({ ...message, tokens: chunk.map(record => record.token) }));
    } catch (error) {
      failed += chunk.length;
      transient = error;
      continue;
    }
    const stale = [];
    responses.forEach((result, position) => {
      if (result.success) { sent += 1; return; }
      failed += 1;
      if (INVALID_TOKEN_CODES.has(result.error?.code)) stale.push(chunk[position].reference);
      else if (TRANSIENT_CODES.has(result.error?.code)) transient = result.error;
    });
    const cleaned = await Promise.allSettled(stale.map(reference => reference.delete()));
    cleaned.filter(result => result.status === "rejected").forEach(result => onWarn("Stale token not removed", result.reason));
  }
  if (!sent && transient) throw transient;
  return { sent, failed };
}

module.exports = { deliver, pastRetryWindow };
