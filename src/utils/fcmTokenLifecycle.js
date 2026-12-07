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
