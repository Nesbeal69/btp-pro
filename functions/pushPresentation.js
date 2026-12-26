// Présentation d'un push : préfixe discret par module, chantier rappelé dans le message, priorité.
// Le titre et le message viennent de la notification in-app (déjà dans la langue du destinataire).
const { pushFallbackMessage } = require("./notificationCopy");

const APP_NAME = "BÂTIR+ PRO";
const MODULE_PREFIXES = Object.freeze({
  planning: "📅",
  requests: "📦",
  reclamations: "⚠️",
  tools: "🔧",
  security: "🦺",
  accounts: "👤",
  dashboard: "✅",
});
const REMINDER_PREFIX = "⏰";
const TITLE_MAX_BYTES = 240;
const BODY_MAX_BYTES = 1200;

/** Tronque une chaîne à une taille en octets UTF-8, sans couper un caractère. */
function truncateUtf8(value, maxBytes) {
  const text = String(value ?? "");
  if (Buffer.byteLength(text, "utf8") <= maxBytes) return text;
  let result = "";
  for (const character of text) {
    if (Buffer.byteLength(`${result}${character}…`, "utf8") > maxBytes) break;
    result += character;
  }
  return `${result}…`;
}

function modulePrefix(notification) {
  if (notification?.scheduledReminder === true) return REMINDER_PREFIX;
  return MODULE_PREFIXES[notification?.tabName] || "";
}

/**
 * Titre, message et en-têtes Web Push d'une notification.
 * Le nom du chantier (ou son code) ouvre le message : hors de l'application, le destinataire
 * peut suivre plusieurs chantiers. Les rappels partent en priorité haute, avec une courte durée de vie.
 */
function pushPresentation({ notification, projectName }) {
  const language = notification?.language || "fr";
  const prefix = modulePrefix(notification);
  const baseTitle = String(notification?.title || "").trim() || APP_NAME;
  const message = String(notification?.message || "").trim() || pushFallbackMessage(language);
  const site = String(projectName || "").trim() || String(notification?.projectCode || "").trim();
  const body = site && !message.startsWith(site) ? `${site} · ${message}` : message;
  const reminder = notification?.scheduledReminder === true;
  return {
    title: truncateUtf8(prefix ? `${prefix} ${baseTitle}` : baseTitle, TITLE_MAX_BYTES),
    body: truncateUtf8(body, BODY_MAX_BYTES),
    language,
    headers: { TTL: reminder ? "300" : "3600", Urgency: reminder ? "high" : "normal" },
  };
}

module.exports = { APP_NAME, MODULE_PREFIXES, REMINDER_PREFIX, pushPresentation, truncateUtf8 };
