import { LOCAL_DATA_KEY, SESSION_ONLY_KEY } from './localData.js';

// Repères laissés par une session (utils/localData.js) : données peut-être encore sur l'appareil. La coque ne les
// efface pas et ne les modifie pas : elle charge l'application, seule à savoir purger, avant de montrer le formulaire.
// Mêmes repères lus par public/recovery.js, qui télécharge l'application d'avance.
export function hasSessionTrace({ storage, session }) {
  const read = (area, key) => {
    try { return area().getItem(key); } catch { return null; }
  };
  return Boolean(read(storage, LOCAL_DATA_KEY)) || read(session, SESSION_ONLY_KEY) === 'true';
}

// Repère absent à l'ouverture, présent maintenant, et Auth ne voit toujours personne : un autre onglet vient d'ouvrir
// une session. Monter l'application tout de suite purgerait le cache de cet onglet : on attend qu'Auth le sache aussi
// (immédiat en général, 800 ms sans BroadcastChannel). Après `limit`, l'application décide comme d'habitude.
export async function waitForOtherTab({ trace, hasTrace, account, limit = 3000, step = 50 }) {
  const end = Date.now() + limit;
  while (!trace && account() === null && hasTrace() && Date.now() < end) {
    await new Promise(resolve => { setTimeout(resolve, step); });
  }
}

// Écran de la coque. `trace` : repère présent à l'ouverture ; `account` : réponse d'Auth (undefined avant) ;
// `stage` : état annoncé par l'application ('' tant qu'elle n'est pas montée) ; `ready` : elle a déjà répondu une fois.
export function shellView({ trace, account, stage, ready }) {
  if (stage === 'user' || stage === 'guest') return stage;
  if (ready || trace || account !== null) return 'loading';
  return 'guest';
}
