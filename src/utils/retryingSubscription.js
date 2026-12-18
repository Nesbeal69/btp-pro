// Écoute Firestore relancée après un refus passager.
//
// Juste après une écriture qui ouvre un accès (inscription, fin d'onboarding), une écoute lancée
// aussitôt peut être refusée une fois (permission-denied) : Firestore coupe alors l'écoute pour de
// bon, alors qu'un rechargement suffit. On se réabonne donc quelques fois, avec un délai croissant,
// avant de signaler l'erreur. Un refus durable reste signalé après le dernier essai.

export const PERMISSION_RETRY_DELAYS_MS = Object.freeze([1000, 3000, 8000]);

export const isPermissionDenied = error => error?.code === 'permission-denied';

// subscribe(onNext, onError) → désabonnement. Renvoie une fonction qui arrête tout (écoute et relance).
export function subscribeWithRetry(subscribe, {
  onNext,
  onError,
  delays = PERMISSION_RETRY_DELAYS_MS,
  shouldRetry = isPermissionDenied,
  schedule = setTimeout,
  cancel = clearTimeout,
} = {}) {
  let stopped = false;
  let attempt = 0;
  let timer = null;
  let unsubscribe = () => {};

  const start = () => {
    timer = null;
    if (stopped) return;
    unsubscribe = subscribe(snapshot => {
      attempt = 0;
      onNext?.(snapshot);
    }, error => {
      unsubscribe = () => {};
      if (stopped) return;
      if (shouldRetry(error) && attempt < delays.length) {
        timer = schedule(start, delays[attempt]);
        attempt += 1;
        return;
      }
      onError?.(error);
    }) || (() => {});
  };

  start();
  return () => {
    stopped = true;
    if (timer !== null) cancel(timer);
    timer = null;
    unsubscribe();
  };
}
