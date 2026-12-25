import { useCallback, useSyncExternalStore } from 'react';

// Vrai si l'écran correspond à la requête CSS ; suit le redimensionnement et la rotation.
export function useMediaQuery(query) {
  const subscribe = useCallback(onChange => {
    const media = window.matchMedia(query);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
