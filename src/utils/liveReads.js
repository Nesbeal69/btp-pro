import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db, localData } from '../firebase';
import { createQueryGate } from './snapshotGate';

// read : { where: [[champ, op, valeur], …], orderBy: [champ, sens], limit: n }, valeurs simples (JSON).
// Même requête et même coût qu'un onSnapshot ; les réponses incomplètes du cache sont écartées (snapshotGate).
// onServer : première réponse confirmée par le serveur.
export function subscribeQuery(name, read, onDocuments, onError, { onServer } = {}) {
  const key = JSON.stringify([name, read]);
  const accept = createQueryGate({
    wasSynced: () => localData.wasSynced(key),
    markSynced: () => { localData.markSynced(key); onServer?.(); },
  });
  try {
    return onSnapshot(query(
      collection(db, name),
      ...(read.where || []).map(([field, op, value]) => where(field, op, value)),
      ...(read.orderBy ? [orderBy(...read.orderBy)] : []),
      ...(read.limit ? [limit(read.limit)] : []),
    ), { includeMetadataChanges: true }, snapshot => {
      if (accept(snapshot)) onDocuments(snapshot.docs.map(document => ({ ...document.data(), firestoreId: document.id })));
    }, onError);
  } catch (error) {
    onError(error);
    return () => {};
  }
}
