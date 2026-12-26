export async function registerOwnedToken({ getToken, saveToken, revokeToken }) {
  const token = await getToken();
  if (!token) throw new Error("Impossible de récupérer le token de notification.");
  try {
    await saveToken(token);
    return token;
  } catch (error) {
    if (error?.code !== 'permission-denied') throw error;
  }

  await revokeToken();
  const replacement = await getToken();
  if (!replacement || replacement === token) {
    throw new Error("Impossible de remplacer le token de notification associé à un autre compte.");
  }
  await saveToken(replacement);
  return replacement;
}

export async function removeOwnedToken({ token, deleteDocument, revokeToken }) {
  let documentDenied = false;
  if (token) {
    try {
      await deleteDocument(token);
    } catch (error) {
      if (error?.code !== 'permission-denied') throw error;
      documentDenied = true;
    }
  }
  await revokeToken();
  return { documentDenied };
}

// Déconnexion : retire le token du serveur, sinon désinscrit au moins l'appareil, qui ne reçoit alors plus les push du
// compte (le document restant est supprimé au premier envoi rejeté par FCM). Ne rejette jamais.
export async function releaseDevice({ online, deactivate, unsubscribe, timeoutMs = 12000 }) {
  const limited = (operation, delay) => {
    let timer;
    return Promise.race([operation(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('délai dépassé')), delay); })])
      .finally(() => clearTimeout(timer));
  };
  try {
    if (!online) throw new Error('hors connexion');
    await limited(deactivate, timeoutMs);
    return true;
  } catch (error) {
    console.warn('Token push non supprimé à la déconnexion :', error);
    await limited(unsubscribe, 3000).catch(reason => console.warn('Désinscription locale impossible :', reason));
    return false;
  }
}
