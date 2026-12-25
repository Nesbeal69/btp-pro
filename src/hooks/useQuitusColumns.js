import { useCallback, useMemo, useState } from 'react';
import { readColumnPrefs, withFolderColumns } from '../components/quitus/quitusModel';

const storageKey = uid => `btp:quitus-columns:${uid}`;

function readLocal(uid) {
  try {
    return JSON.parse(window.localStorage.getItem(storageKey(uid)));
  } catch {
    return null;
  }
}

// Colonnes choisies par dossier, par compte. `remote` : champ quitusColumns du profil déjà lu à la connexion (aucune
// lecture ajoutée). `saveRemote` : une écriture par validation ; en cas d'échec, le stockage local prend le relais.
export function useQuitusColumns({ uid, remote, saveRemote }) {
  const [saved, setSaved] = useState(null);
  const local = useMemo(() => readLocal(uid), [uid]);
  const prefs = useMemo(
    () => [remote, local, saved].map(readColumnPrefs).reduce((latest, item) => (item.updatedAt > latest.updatedAt ? item : latest)),
    [remote, local, saved],
  );
  // Vrai si le choix est enregistré sur le compte, faux s'il reste sur cet appareil.
  const save = useCallback(async (folderId, toggled) => {
    const next = withFolderColumns(prefs, folderId, toggled, Date.now());
    setSaved(next);
    try { window.localStorage.setItem(storageKey(uid), JSON.stringify(next)); } catch { /* stockage indisponible : le compte suffit */ }
    try {
      await saveRemote(next);
      return true;
    } catch (error) {
      console.warn('Colonnes des quitus non enregistrées sur le compte :', error);
      return false;
    }
  }, [uid, prefs, saveRemote]);
  return { folders: prefs.folders, save };
}
