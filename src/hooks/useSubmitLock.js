import { useCallback, useState } from 'react';
import { createSubmitLock } from '../utils/submitLock';

// submit(clé, action) → gestionnaire onSubmit protégé ; isBusy(clé) → bouton désactivé pendant l'enregistrement.
export function useSubmitLock() {
  const [lock] = useState(createSubmitLock);
  const [busy, setBusy] = useState([]);
  const run = useCallback((key, task) => lock(key, async () => {
    setBusy(keys => [...keys, key]);
    try {
      return await task();
    } finally {
      setBusy(keys => keys.filter(item => item !== key));
    }
  }), [lock]);
  const submit = (key, handler) => event => {
    event.preventDefault();
    return run(key, () => handler(event));
  };
  return { run, submit, isBusy: key => busy.includes(key) };
}
