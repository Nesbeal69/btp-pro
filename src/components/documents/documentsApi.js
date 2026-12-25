// Onglet Documents : accès Firebase (Firestore, Storage chargé à la demande, Cloud Functions).
// Les fichiers sont lus avec getBlob (règles Storage appliquées à chaque lecture) : aucune URL publique
// n'est demandée ni enregistrée, un membre révoqué ne peut donc plus rien télécharger.
import {
  collection, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';
import { callProjectAdmin } from '../../utils/projectAdminApi';
import { compressPhoto } from './compressPhoto';
import { creationShare, documentQuerySpecs, mergeSnapshots, newItemData } from './documentsModel';

let storagePromise = null;

function loadStorage() {
  storagePromise ||= Promise.all([import('../../firebase'), import('firebase/storage')])
    .then(([firebase, sdk]) => {
      const storage = sdk.getStorage(firebase.app);
      if (firebase.USE_EMULATORS) sdk.connectStorageEmulator(storage, firebase.EMULATOR_HOST, firebase.EMULATOR_PORTS.storage);
      return { storage, sdk };
    })
    .catch(error => {
      storagePromise = null;
      throw error;
    });
  return storagePromise;
}

const itemsRef = (db, projectCode) => collection(db, 'chantiers', projectCode, 'documents');

// Abonnement : une requête par branche des règles, résultats fusionnés.
export function subscribeDocuments(db, { projectCode, uid, isManager }, onItems, onError) {
  const specs = documentQuerySpecs({ uid, isManager });
  const results = specs.map(() => null);
  const unsubscribers = specs.map((clauses, index) => onSnapshot(
    query(itemsRef(db, projectCode), ...clauses.map(([field, op, value]) => where(field, op, value))),
    snapshot => {
      results[index] = snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() }));
      if (results.every(Boolean)) onItems(mergeSnapshots(results));
    },
    onError,
  ));
  return () => unsubscribers.forEach(unsubscribe => unsubscribe());
}

export function newItemId(db, projectCode) {
  return doc(itemsRef(db, projectCode)).id;
}

// share = { scope: 'inherit' | 'chantier' | 'selected' | 'private', permission: 'read' | 'edit', uids }.
// Une sélection de membres est posée par le serveur juste après la création (élément d'abord privé).
async function createItem(db, { projectCode, kind, name, parent, uid, userName, file = null, share = {} }) {
  const id = newItemId(db, projectCode);
  const data = newItemData({
    id, kind, name, parent, uid, userName, file, projectCode, share: share.scope || 'inherit', shareEdit: share.permission === 'edit',
  });
  const itemRef = doc(itemsRef(db, projectCode), id);
  await setDoc(itemRef, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  if (creationShare(share.scope, parent).followUp === 'selected') {
    await shareDocument({ projectCode, itemId: id, scope: 'selected', permission: share.permission || 'read', uids: share.uids || [] });
  }
  return { id, data, itemRef };
}

export async function createFolder(db, payload) {
  return (await createItem(db, { ...payload, kind: 'folder' })).id;
}

// Fiche « pending » d'abord (les règles Storage la vérifient), place comptée par le serveur, envoi, puis confirmation.
// Stockage de la formule dépassé : le serveur retire la fiche et refuse avant tout envoi.
export async function uploadDocument(db, { projectCode, file: original, parent, uid, userName, share, onProgress }) {
  const file = await compressPhoto(original);
  const { id, data, itemRef } = await createItem(db, { projectCode, kind: 'file', name: file.name, parent, uid, userName, file, share });
  await callProjectAdmin('reserveDocumentUpload', { projectCode, itemId: id });
  const { storage, sdk } = await loadStorage();
  await new Promise((resolve, reject) => {
    const task = sdk.uploadBytesResumable(sdk.ref(storage, data.storagePath), file, { contentType: data.contentType });
    task.on('state_changed', snapshot => onProgress?.(snapshot.bytesTransferred / Math.max(1, snapshot.totalBytes)), reject, resolve);
  });
  await updateDoc(itemRef, { uploadState: 'ready', updatedAt: serverTimestamp(), updatedBy: uid });
  return id;
}

export function updateItem(db, { projectCode, id, uid, changes }) {
  return updateDoc(doc(itemsRef(db, projectCode), id), { ...changes, updatedAt: serverTimestamp(), updatedBy: uid });
}

export async function readDocumentBlob(item) {
  const { storage, sdk } = await loadStorage();
  return sdk.getBlob(sdk.ref(storage, item.storagePath));
}

export function shareDocument(payload) {
  return callProjectAdmin('setDocumentShare', payload);
}

export function archiveDocument(payload) {
  return callProjectAdmin('setDocumentArchived', payload);
}

export function deleteDocument(payload) {
  return callProjectAdmin('deleteDocumentItem', payload);
}
