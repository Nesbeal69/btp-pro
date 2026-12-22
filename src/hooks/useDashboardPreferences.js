import { useCallback, useMemo, useState } from 'react';
import { latestPreferences, toStoredPreferences } from '../utils/dashboardLayout';

const storageKey = uid => `btp:dashboard:${uid}`;

function readLocal(uid) {
  try {
    return JSON.parse(window.localStorage.getItem(storageKey(uid)));
  } catch {
    return null;
  }
}

function writeLocal(uid, preferences) {
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}

// Préférences d'affichage de l'accueil, par compte.
// `remote` : champ dashboardPrefs du profil déjà lu à la connexion (aucune lecture Firestore ajoutée).
// `saveRemote(preferences)` : une écriture par enregistrement ; en cas d'échec, le stockage local prend le relais.
export function useDashboardPreferences({ uid, remote, saveRemote }) {
  const [saved, setSaved] = useState({ uid: '', preferences: null });
  const local = useMemo(() => (uid ? readLocal(uid) : null), [uid]);
  const preferences = useMemo(
    () => (uid ? latestPreferences(remote, local, saved.uid === uid ? saved.preferences : null) : null),
    [uid, remote, local, saved],
  );
  const previousUpdate = preferences?.updatedAt || 0;

  // Résultat : 'synced' (compte), 'local' (cet appareil seulement) ou 'session' (rien n'a pu être enregistré).
  const save = useCallback(async layout => {
    const next = toStoredPreferences(layout, Math.max(Date.now(), previousUpdate + 1));
    setSaved({ uid, preferences: next });
    const storedLocally = writeLocal(uid, next);
    try {
      await saveRemote(next);
      return 'synced';
    } catch (error) {
      console.warn('Préférences de l’accueil non enregistrées sur le compte :', error);
      return storedLocally ? 'local' : 'session';
    }
  }, [uid, previousUpdate, saveRemote]);

  return { preferences, save };
}
