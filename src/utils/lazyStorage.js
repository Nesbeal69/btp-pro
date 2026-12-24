// Firebase Storage chargé à la demande. Fichiers lus avec getBlob (règles appliquées à chaque lecture) : jamais d'URL publique.
let storagePromise = null;
export function loadStorage() {
  storagePromise ||= Promise.all([import('../firebase'), import('firebase/storage')])
    .then(([firebase, sdk]) => {
      const storage = sdk.getStorage(firebase.app);
      if (firebase.USE_EMULATORS) sdk.connectStorageEmulator(storage, firebase.EMULATOR_HOST, firebase.EMULATOR_PORTS.storage);
      return { storage, sdk };
    })
    .catch(error => { storagePromise = null; throw error; });
  return storagePromise;
}

export async function readBlob(path) {
  const { storage, sdk } = await loadStorage();
  return sdk.getBlob(sdk.ref(storage, path));
}

// JPEG envoyé une seule fois : un chemin désigne toujours la même image.
export async function uploadOnce(path, blob) {
  const { storage, sdk } = await loadStorage();
  const target = sdk.ref(storage, path);
  try {
    await sdk.uploadBytes(target, blob, { contentType: 'image/jpeg', cacheControl: 'private, max-age=31536000, immutable' });
  } catch (error) {
    // Nouvel essai après une réponse perdue : l'image est peut-être déjà enregistrée.
    await sdk.getMetadata(target).catch(() => { throw error; });
  }
}
