import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';

// Documents d'autres chantiers (et du dépôt) pour la vue multi-chantiers. Rien n'est lu tant que
// l'utilisateur n'a pas choisi « Tous mes chantiers », un autre chantier ou le dépôt : aucune lecture
// au chargement. Une requête par chantier (projectCode ==), celle que les règles autorisent au gestionnaire.
export function useScopedDocuments(collectionName, { codes = [], depotCompanyId = '', enabled = false } = {}) {
  const key = JSON.stringify([collectionName, enabled ? codes : [], enabled ? depotCompanyId : '']);
  const [state, setState] = useState({ key: '', documents: [], loading: false, error: false });

  useEffect(() => {
    const [name, activeCodes, depot] = JSON.parse(key);
    if (!activeCodes.length && !depot) return undefined;
    const queries = [
      ...activeCodes.map(code => query(collection(db, name), where('projectCode', '==', code))),
      ...(depot ? [query(collection(db, name), where('companyId', '==', depot), where('locationType', '==', 'depot'))] : []),
    ];
    const byQuery = new Map();
    const pending = new Set(queries.map((_, index) => index));
    setState({ key, documents: [], loading: true, error: false });
    const unsubscribers = queries.map((firestoreQuery, index) => onSnapshot(firestoreQuery, snapshot => {
      byQuery.set(index, snapshot.docs.map(document => ({ ...document.data(), firestoreId: document.id })));
      pending.delete(index);
      const merged = new Map();
      byQuery.forEach(documents => documents.forEach(document => merged.set(document.firestoreId, document)));
      setState({ key, documents: [...merged.values()], loading: pending.size > 0, error: false });
    }, error => {
      console.error(`Vue multi-chantiers indisponible (${name}) :`, error);
      pending.delete(index);
      setState(current => ({ ...current, key, loading: pending.size > 0, error: true }));
    }));
    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [key]);

  const current = state.key === key;
  const hasWork = enabled && (codes.length > 0 || Boolean(depotCompanyId));
  return {
    documents: current ? state.documents : [],
    loading: hasWork && (!current || state.loading),
    error: current && state.error,
  };
}
