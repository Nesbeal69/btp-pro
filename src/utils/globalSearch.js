// Recherche de la barre du haut, sans aucune lecture : `entries` vient des données déjà chargées et déjà limitées
// aux droits (App.jsx). Une entrée : { id, group, label, detail, open }.
export const SEARCH_LIMIT = 8;
const MIN_LENGTH = 2;

const normalize = text => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Tous les mots doivent être présents ; un libellé qui commence par le texte cherché passe devant.
export function searchEntries(entries, query) {
  const search = normalize(query).trim();
  if (search.length < MIN_LENGTH) return [];
  const words = search.split(/\s+/);
  const starts = entry => (normalize(entry.label).startsWith(search) ? 0 : 1);
  return entries
    .filter(entry => {
      const text = normalize(`${entry.label} ${entry.detail || ''}`);
      return words.every(word => text.includes(word));
    })
    .sort((a, b) => starts(a) - starts(b))
    .slice(0, SEARCH_LIMIT);
}
