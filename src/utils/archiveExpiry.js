// Archives supprimées définitivement 30 jours après l'archivage, par le serveur (functions/archivePurge.js).
// Durée et date de mise en service : mêmes valeurs des deux côtés (testé).
export const RETENTION_DAYS = 30;
export const START = Date.parse('2026-12-25T00:00:00.000Z');

const time = value => (typeof value === 'string' ? Date.parse(value) : value?.toMillis?.() ?? NaN);
// Jour de suppression, ou null si la date d'archivage est inconnue (jamais supprimé automatiquement).
export function deletionDate(archivedAt) {
  const from = time(archivedAt);
  return Number.isFinite(from) ? new Date(Math.max(from, START) + RETENTION_DAYS * 86400000) : null;
}
export const firstDeletion = items => items.map(item => deletionDate(item.archivedAt)).filter(Boolean).sort((a, b) => a - b)[0] || null;
// Compteur : jours entamés restants ; rouge pour les SOON_DAYS derniers.
export const SOON_DAYS = 10;
export const daysLeft = (date, now = Date.now()) => Math.max(0, Math.ceil((date - now) / 86400000));
export const isDeletionSoon = days => days <= SOON_DAYS;
export const deletionDay = (date, locale) => date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
