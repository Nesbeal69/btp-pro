import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';

// Plusieurs requêtes en temps réel sur une collection, fusionnées par identifiant de document.
// specs : [[['champ', '==', valeur], …], …] (une entrée par requête, contraintes prouvables par les règles).
// Une requête refusée n'empêche pas les autres : error passe à true, les documents lus restent affichés.
export function useMergedQueries(collectionName, specs = [], { enabled = true } = {}) {
  const key = JSON.stringify([collectionName, enabled ? specs : []]);
  const [state, setState] = useState({ key: '', documents: [], loading: false, error: false });

  useEffect(() => {
    const [name, activeSpecs] = JSON.parse(key);
    if (!activeSpecs.length) return undefined;
    const byQuery = new Map();
    const pending = new Set(activeSpecs.map((_, index) => index));
    const publish = error => {
      const merged = new Map();
      byQuery.forEach(documents => documents.forEach(document => merged.set(document.firestoreId, document)));
      setState(current => ({
        key, documents: [...merged.values()], loading: pending.size > 0, error: error || (current.key === key && current.error),
      }));
    };
    const unsubscribers = activeSpecs.map((constraints, index) => onSnapshot(
      query(collection(db, name), ...constraints.map(([field, op, value]) => where(field, op, value))),
      snapshot => {
        byQuery.set(index, snapshot.docs.map(document => ({ ...document.data(), firestoreId: document.id })));
        pending.delete(index);
        publish(false);
      },
      error => {
        console.error(`Lecture ${name} indisponible :`, error);
        pending.delete(index);
        publish(true);
      },
    ));
    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [key]);

  const current = state.key === key;
  return {
    documents: current ? state.documents : [],
    loading: enabled && specs.length > 0 && (!current || state.loading),
    error: current && state.error,
  };
}
