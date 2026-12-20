// Couleurs des tâches du planning (liste, grille, fiche membre).
// - Couleur choisie : champ optionnel `color` d'une tâche de `tasksList` (identifiant de la palette).
// - Sans choix : couleur automatique déterministe calculée en local à partir du titre (même type de
//   tâche → même couleur, quel que soit le bâtiment ou le logement). Rien n'est écrit en base.
// Les classes Tailwind sont écrites en entier pour être détectées à la compilation.

export const PLAN_COLORS = Object.freeze([
  { id: 'blue', swatch: 'bg-blue-500', cell: 'border-l-blue-500 bg-blue-50 hover:bg-blue-100', block: 'border-l-blue-500' },
  { id: 'green', swatch: 'bg-emerald-500', cell: 'border-l-emerald-500 bg-emerald-50 hover:bg-emerald-100', block: 'border-l-emerald-500' },
  { id: 'violet', swatch: 'bg-violet-500', cell: 'border-l-violet-500 bg-violet-50 hover:bg-violet-100', block: 'border-l-violet-500' },
  { id: 'orange', swatch: 'bg-orange-500', cell: 'border-l-orange-500 bg-orange-50 hover:bg-orange-100', block: 'border-l-orange-500' },
  { id: 'red', swatch: 'bg-red-500', cell: 'border-l-red-500 bg-red-50 hover:bg-red-100', block: 'border-l-red-500' },
  { id: 'teal', swatch: 'bg-teal-500', cell: 'border-l-teal-500 bg-teal-50 hover:bg-teal-100', block: 'border-l-teal-500' },
  { id: 'amber', swatch: 'bg-amber-500', cell: 'border-l-amber-500 bg-amber-50 hover:bg-amber-100', block: 'border-l-amber-500' },
  { id: 'slate', swatch: 'bg-slate-500', cell: 'border-l-slate-500 bg-slate-100 hover:bg-slate-200', block: 'border-l-slate-500' },
]);

const COLORS_BY_ID = new Map(PLAN_COLORS.map(color => [color.id, color]));
const FALLBACK = COLORS_BY_ID.get('slate');

export const normalizePlanColor = value => (COLORS_BY_ID.has(value) ? value : null);
export const planColor = id => COLORS_BY_ID.get(id) || FALLBACK;

// Mots de localisation ignorés : « Bât. 15 LGT 361 – Pose des nourrices » et « LGT 12 – pose des
// nourrices » donnent la même clé « pose nourrices ».
const LOCATION_WORDS = new Set([
  'bat', 'batiment', 'lgt', 'logement', 'logements', 'log', 'etage', 'etg', 'tour', 'cage', 'esc', 'escalier', 'niveau', 'appt', 'appartement',
  'des', 'les', 'du', 'de', 'la', 'le', 'et', 'en', 'au', 'aux', 'sur', 'pour', 'the', 'and', 'of',
]);

export function taskColorKey(task) {
  const source = String(task?.title || task?.description || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ');
  return source.split(/\s+/).filter(word => word.length > 1 && !LOCATION_WORDS.has(word)).join(' ');
}

// Empreinte FNV-1a 32 bits : stable d'un navigateur à l'autre.
function hash(text) {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value;
}

// Couleur automatique : parmi les 7 premières couleurs (l'ardoise reste pour les tâches sans titre).
export function autoPlanColor(task) {
  const key = taskColorKey(task);
  if (!key) return FALLBACK.id;
  return PLAN_COLORS[hash(key) % (PLAN_COLORS.length - 1)].id;
}

export function resolveTaskColor(task) {
  const chosen = normalizePlanColor(task?.color);
  return chosen ? { id: chosen, auto: false } : { id: autoPlanColor(task), auto: true };
}

// Légende : couleurs réellement présentes, dans l'ordre de la palette, avec quelques titres d'exemple.
// Une tâche classée (champ optionnel `category`) forme sa propre entrée, nommée par la catégorie,
// placée après les entrées sans catégorie de la même couleur.
export function planColorLegend(tasks, { samples = 2 } = {}) {
  const entries = new Map();
  (Array.isArray(tasks) ? tasks : []).forEach(task => {
    const { id } = resolveTaskColor(task);
    const category = String(task?.category || '').replace(/\s+/g, ' ').trim() || null;
    const key = category ? `${id}|${category.toLowerCase()}` : id;
    if (!entries.has(key)) entries.set(key, { id, category, count: 0, titles: [] });
    const entry = entries.get(key);
    entry.count += 1;
    const title = String(task?.title || task?.description || '').trim();
    if (title && !entry.titles.includes(title)) entry.titles.push(title);
  });
  const order = new Map(PLAN_COLORS.map((color, index) => [color.id, index]));
  return [...entries.values()]
    .sort((a, b) => (order.get(a.id) - order.get(b.id))
      || (a.category ? 1 : 0) - (b.category ? 1 : 0)
      || String(a.category || '').localeCompare(String(b.category || ''), 'fr', { sensitivity: 'base' }))
    .map(entry => ({ id: entry.id, category: entry.category, count: entry.count, titles: entry.titles.slice(0, samples), more: Math.max(0, entry.titles.length - samples) }));
}
