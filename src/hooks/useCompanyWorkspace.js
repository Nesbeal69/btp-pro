import { useCallback, useEffect, useRef, useState } from 'react';
import { companyErrorKey } from '../utils/companyWorkspace';

// Données de l'onglet Entreprise (Cloud Function listCompanyChantiers, droits vérifiés par le serveur).
// L'onglet est à un clic : la réponse est gardée en mémoire quelques minutes pour ne pas relire les adhésions de
// tous les chantiers à chaque passage. `scopeKey` change avec le compte, l'entreprise ou ses chantiers.
const FRESH_MS = 5 * 60 * 1000;
let cache = { key: '', data: null, at: 0 };

const cached = key => (cache.key === key && Date.now() - cache.at < FRESH_MS ? cache.data : null);

export function useCompanyWorkspace(callFunction, { enabled, scopeKey }) {
  const [state, setState] = useState(() => ({ key: scopeKey, data: cached(scopeKey), error: '' }));
  const [reloadKey, setReloadKey] = useState(0);
  const callRef = useRef(callFunction);
  useEffect(() => { callRef.current = callFunction; }, [callFunction]);

  useEffect(() => {
    if (!enabled) return undefined;
    const known = cached(scopeKey);
    if (known) { setState({ key: scopeKey, data: known, error: '' }); return undefined; }
    let cancelled = false;
    callRef.current('listCompanyChantiers', {})
      .then(data => {
        if (cancelled) return;
        cache = { key: scopeKey, data, at: Date.now() };
        setState({ key: scopeKey, data, error: '' });
      })
      .catch(error => {
        console.error('Espace Entreprise :', error);
        if (!cancelled) setState(current => ({ key: scopeKey, data: current.key === scopeKey ? current.data : null, error: companyErrorKey(error) }));
      });
    return () => { cancelled = true; };
  }, [enabled, scopeKey, reloadKey]);

  const reload = useCallback(() => {
    cache = { key: '', data: null, at: 0 };
    setState(current => ({ ...current, error: '' }));
    setReloadKey(key => key + 1);
  }, []);
  const current = state.key === scopeKey;
  const data = enabled && current ? state.data : null;
  const error = enabled && current ? state.error : '';
  return { data, error, loading: enabled && !data && !error, reload };
}
