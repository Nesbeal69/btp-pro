import { useEffect, useMemo, useRef, useState } from 'react';
import { createDocumentSubscriptionSet } from '../utils/documentSubscriptions';
import { subscribeQuery } from '../utils/liveReads';
import { mergeReads } from '../utils/recordHistory';

const NONE = [];

// Requêtes en temps réel d'une collection, réunies sans doublon. `reads` : voir subscribeQuery.
// Quand les droits se précisent, seules les requêtes nouvelles sont lancées ; les autres continuent sans relecture
// et la liste n'est pas vidée. Tout repart à zéro au changement de `scope` (compte ou chantier).
// status : 'loading' tant qu'une requête n'a pas répondu, 'error' si l'une a échoué, sinon 'ready'.
export function useLiveQueries(name, reads, { scope, onError }) {
  const key = JSON.stringify(reads);
  const [state, setState] = useState({ scope, values: {} });
  const setRef = useRef(null);
  const onErrorRef = useRef(onError);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  useEffect(() => {
    // Nouvelle session sur la même portée : ne rien reprendre de la précédente, erreurs comprises.
    setState({ scope, values: {} });
    const subscriptions = createDocumentSubscriptionSet(
      (read, publish) => subscribeQuery(name, JSON.parse(read), documents => publish({ documents }), error => {
        publish({ documents: NONE, error: true });
        onErrorRef.current?.(error);
      }),
      values => setState({ scope, values }),
      () => {},
    );
    setRef.current = subscriptions;
    return () => { setRef.current = null; subscriptions.dispose(); };
  }, [name, scope]);
  useEffect(() => { setRef.current?.reconcile(JSON.parse(key).map(read => JSON.stringify(read))); }, [key, name, scope]);

  return useMemo(() => {
    const wanted = JSON.parse(key).map(read => JSON.stringify(read));
    const values = state.scope === scope ? state.values : {};
    return {
      documents: mergeReads(values, wanted),
      status: wanted.some(read => values[read]?.error) ? 'error' : wanted.every(read => values[read]) ? 'ready' : 'loading',
    };
  }, [state, key, scope]);
}
