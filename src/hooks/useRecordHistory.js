import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDocumentSubscriptionSet } from '../utils/documentSubscriptions';
import { historyReads, mergeReads, olderMonths, periodState } from '../utils/recordHistory';

const NONE = [];

// Fiches datées d'un chantier : période récente en direct, mois anciens ajoutés quand `periods` les demande
// (gardés jusqu'au changement de `scope`). subscribe(contraintes, onDocuments, onError) → arrêt.
// status : état de toutes les lectures en cours ; stateOf(période) : état d'une période.
export function useRecordHistory({ scope, specs = NONE, openSpecs = NONE, since, periods = NONE, subscribe }) {
  const wanted = periods.flatMap(period => olderMonths(period, since));
  const [kept, setKept] = useState({ scope, months: NONE });
  const months = kept.scope === scope ? kept.months : NONE;
  const missing = wanted.filter(month => !months.includes(month));
  if (kept.scope !== scope || missing.length) setKept({ scope, months: [...new Set([...months, ...missing])] });

  const specsKey = JSON.stringify(specs);
  const key = JSON.stringify(specs.length ? historyReads(specs, { since, months, openSpecs }) : NONE);
  const [state, setState] = useState({ scope, values: {} });
  const setRef = useRef(null);
  useEffect(() => {
    // Nouvelle session sur la même portée : ne rien reprendre de la précédente, erreurs comprises.
    setState({ scope, values: {} });
    const reads = createDocumentSubscriptionSet(
      (read, publish) => subscribe(JSON.parse(read), documents => publish({ documents }), () => publish({ documents: [], error: true })),
      values => setState({ scope, values }),
      () => {},
    );
    setRef.current = reads;
    return () => { setRef.current = null; reads.dispose(); };
  }, [scope, subscribe]);
  useEffect(() => { setRef.current?.reconcile(JSON.parse(key)); }, [key, scope, subscribe]);

  const values = state.scope === scope ? state.values : null;
  const documents = useMemo(() => (values ? mergeReads(values, JSON.parse(key)) : NONE), [values, key]);
  const stateOf = useCallback(
    period => periodState(values || {}, JSON.parse(specsKey), period, since),
    [values, specsKey, since],
  );
  const status = useMemo(() => {
    const reads = JSON.parse(key).map(read => values?.[read]);
    return reads.some(read => read?.error) ? 'error' : reads.every(Boolean) ? 'ready' : 'loading';
  }, [values, key]);
  return { documents, stateOf, status };
}
