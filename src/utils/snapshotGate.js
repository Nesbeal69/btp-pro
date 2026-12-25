// Quand une réponse Firestore peut-elle être affichée comme complète ?
// Avant la réponse du serveur, une requête rend ce que le cache contient déjà par ailleurs (sa propre fiche parmi
// les membres : « 1 », puis « 12 ») ou, hors connexion, une liste vide (« 0 »). Ces réponses-là sont ignorées, sauf
// si la même requête a déjà été reçue en entier sur cet appareil : la dernière liste connue s'affiche alors aussitôt.

// À utiliser avec includeMetadataChanges : la confirmation du serveur arrive même si aucun document ne change.
// wasSynced est lu au départ : un autre onglet peut finir la même lecture pendant que celui-ci a encore un cache partiel.
export function createQueryGate({ wasSynced = () => false, markSynced = () => {} } = {}) {
  const cacheIsComplete = wasSynced();
  let accepted = false;
  let confirmed = false;
  return snapshot => {
    if (!snapshot.metadata.fromCache && !confirmed) {
      confirmed = true;
      markSynced();
    }
    if (!accepted) {
      if (snapshot.metadata.fromCache && !cacheIsComplete) return false;
      accepted = true;
      return true;
    }
    return snapshot.docChanges().length > 0; // le reste : seulement l'état de synchronisation
  };
}
