// Catégories de tâches du planning, facultatives et propres à chaque chantier.
// - Liste stockée uniquement dans le stockage local du navigateur (clé scopée par code chantier) :
//   aucune lecture ni écriture Firestore.
// - Une tâche porte seulement les champs optionnels `category` (nom) et `color` (palette) : une
//   catégorie masquée ou absente de cet appareil reste donc affichée telle quelle sur les anciennes
//   tâches.
import { autoPlanColor, normalizePlanColor } from './planColors.js';

export const CATEGORY_NAME_MAX = 40;
const STORAGE_PREFIX = 'btp.planCategories.v1.';

export const categoriesStorageKey = projectCode => {
  const code = String(projectCode || '').trim().toUpperCase();
  return code ? `${STORAGE_PREFIX}${code}` : null;
};

export const normalizeCategoryName = name => String(name || '').replace(/\s+/g, ' ').trim().slice(0, CATEGORY_NAME_MAX);

// Clé de comparaison : casse, accents et espaces ignorés (« Cycle logement » = « cycle  LOGEMENT »).
export const categoryKey = name => normalizeCategoryName(name)
  .normalize('NFD')
  .replace(/\p{M}/gu, '')
  .toLowerCase();

const sanitizeCategory = item => {
  const name = normalizeCategoryName(item?.name);
  if (!name) return null;
  return {
    id: categoryKey(name),
    name,
    color: normalizePlanColor(item?.color) || autoPlanColor({ title: name }),
    archived: item?.archived === true,
  };
};

// Lecture tolérante : contenu illisible ou mal formé → liste vide, doublons retirés.
export function parseCategories(raw) {
  let data;
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const seen = new Set();
  return data.map(sanitizeCategory).filter(category => {
    if (!category || seen.has(category.id)) return false;
    seen.add(category.id);
    return true;
  });
}

export const serializeCategories = list => JSON.stringify(parseCategories(list));

export const sortCategories = list => [...list].sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));

export const visibleCategories = list => sortCategories((list || []).filter(category => !category.archived));
export const archivedCategories = list => sortCategories((list || []).filter(category => category.archived));

// Création à la volée. Un nom déjà connu réutilise la catégorie existante (réaffichée si masquée).
export function addCategory(list, { name, color } = {}) {
  const category = sanitizeCategory({ name, color });
  if (!category) return { list: list || [], category: null, error: 'empty' };
  const current = list || [];
  const existing = current.find(item => item.id === category.id);
  if (existing) {
    const restored = { ...existing, archived: false };
    return { list: current.map(item => (item.id === existing.id ? restored : item)), category: restored, existed: true };
  }
  return { list: [...current, category], category, existed: false };
}

export const setCategoryArchived = (list, id, archived) =>
  (list || []).map(item => (item.id === id ? { ...item, archived: Boolean(archived) } : item));

// Applique (ou retire avec `null`) une catégorie sur une tâche. Sans catégorie, la couleur repasse
// en « Auto ».
export function applyCategoryToTask(task, category) {
  const { category: _category, color: _color, ...rest } = task || {};
  if (!category) return rest;
  return { ...rest, category: category.name, color: normalizePlanColor(category.color) || autoPlanColor({ title: category.name }) };
}

export const taskCategoryName = task => normalizeCategoryName(task?.category);

// Catégorie d'une tâche retrouvée dans la liste locale (même masquée), ou reconstruite depuis la tâche.
export function findTaskCategory(list, task) {
  const name = taskCategoryName(task);
  if (!name) return null;
  const id = categoryKey(name);
  return (list || []).find(item => item.id === id) || { id, name, color: normalizePlanColor(task?.color) || autoPlanColor({ title: name }), archived: false, local: false };
}
