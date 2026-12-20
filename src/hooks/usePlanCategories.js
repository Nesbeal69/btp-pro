import { useCallback, useEffect, useState } from 'react';
import {
  addCategory, categoriesStorageKey, parseCategories, serializeCategories, setCategoryArchived,
} from '../utils/planCategories';

// Catégories du planning du chantier courant, gardées dans le stockage local du navigateur
// (aucune requête Firestore). Si le stockage est indisponible, la liste vit le temps de la session.
const NO_CATEGORIES = Object.freeze([]);

const readCategories = key => {
  if (!key) return [];
  try {
    return parseCategories(window.localStorage.getItem(key));
  } catch {
    return [];
  }
};

const writeCategories = (key, list) => {
  if (!key) return;
  try {
    window.localStorage.setItem(key, serializeCategories(list));
  } catch (error) {
    console.warn('Catégories du planning non enregistrées localement :', error);
  }
};

export default function usePlanCategories(projectCode) {
  const key = categoriesStorageKey(projectCode);
  const [store, setStore] = useState(() => ({ key, list: readCategories(key) }));
  // Changement de chantier : on recharge la liste de ce chantier (état dérivé, sans effet).
  if (store.key !== key) setStore({ key, list: readCategories(key) });
  const list = store.key === key ? store.list : NO_CATEGORIES;

  // Autre onglet du même navigateur : on reprend la liste à jour.
  useEffect(() => {
    if (!key) return undefined;
    const onStorage = event => {
      if (event.key === key) setStore({ key, list: parseCategories(event.newValue) });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  const commit = useCallback(next => {
    writeCategories(key, next);
    setStore({ key, list: next });
  }, [key]);

  const create = useCallback(input => {
    const result = addCategory(list, input);
    if (result.category) commit(result.list);
    return result;
  }, [list, commit]);

  const setArchived = useCallback((id, archived) => commit(setCategoryArchived(list, id, archived)), [list, commit]);

  return { categories: list, create, setArchived };
}
