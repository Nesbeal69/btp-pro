import { displayValue } from './filterModel';

export const shortDate = (date, locale) => new Date(`${date}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

// « Zone 41 · Lieu 128 » : le mot d'introduction déjà saisi (« Zone 41 ») n'est pas répété.
export const placeLabel = (t, { building, apartment }) => [
  ['columnZone', displayValue('zones', building)],
  ['columnUnit', displayValue('units', apartment)],
].filter(([, value]) => value).map(([key, value]) => `${t(`complaints.${key}`)} ${value}`).join(' · ') || '—';

// « Signalé le 14/12/2026 par X », selon ce qui est connu.
export function reportedLabel(t, { createdAt, createdBy }, locale) {
  const date = createdAt && new Date(createdAt).toLocaleDateString(locale);
  if (date) return createdBy ? t('complaints.reportedOnBy', { date, name: createdBy }) : t('complaints.reportedOn', { date });
  return createdBy ? `${t('complaints.createdBy')} ${createdBy}` : '';
}
