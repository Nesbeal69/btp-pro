// Onglet Quitus : accès Firebase. Aucune lecture hors de l'onglet ouvert ; quitus lus par pages de PAGE_SIZE.
// Photos dans Storage (quitus/{code}/{id}/…), lues avec getBlob : jamais d'URL publique.
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, startAfter, updateDoc, writeBatch,
} from 'firebase/firestore';
import { loadStorage, readBlob, uploadOnce } from '../../utils/lazyStorage';
import { blobToDataUrl } from './quitusImages';
import { cleanAnswers, cleanForm, LIMITS, PAGE_SIZE, photoPath, photosOf, RECLAMATION_FORM_ID } from './quitusModel';

export const readPhoto = readBlob;

const formsRef = (db, code) => collection(db, 'chantiers', code, 'quitusForms');
const quitusRef = (db, code) => collection(db, 'chantiers', code, 'quitus');
const read = entry => ({ id: entry.id, ...entry.data({ serverTimestamps: 'estimate' }) });
const coded = code => Object.assign(new Error(code), { quitusCode: code });
export const requireNetwork = () => { if (globalThis.navigator?.onLine === false) throw coded('offline'); };

export function subscribeForms(db, projectCode, onItems, onError) {
  return onSnapshot(query(formsRef(db, projectCode), limit(100)), snapshot => onItems(snapshot.docs.map(read)), onError);
}

// Pages dans l'ordre de création, comme le classement : une page plus ancienne s'ajoute toujours à la fin.
// Première page en direct. onPage({ items, removedIds, cursor, full }).
export function subscribeQuitus(db, projectCode, onPage, onError) {
  return onSnapshot(query(quitusRef(db, projectCode), orderBy('createdAt', 'desc'), limit(PAGE_SIZE)), snapshot => {
    const full = snapshot.size === PAGE_SIZE;
    onPage({
      items: snapshot.docs.map(read),
      // Page pleine : un quitus « retiré » est seulement passé à la page suivante.
      removedIds: full ? [] : snapshot.docChanges().filter(change => change.type === 'removed').map(change => change.doc.id),
      cursor: snapshot.docs.at(-1) || null,
      full,
    });
  }, onError);
}

export async function readOlderQuitus(db, projectCode, cursor) {
  const snapshot = await getDocs(query(quitusRef(db, projectCode), orderBy('createdAt', 'desc'), startAfter(cursor), limit(PAGE_SIZE)));
  return { items: snapshot.docs.map(read), cursor: snapshot.docs.at(-1) || cursor, full: snapshot.size === PAGE_SIZE };
}

// Quitus lié à une réclamation, absent des pages déjà chargées (une lecture).
export async function readQuitus(db, projectCode, id) {
  const snapshot = await getDoc(doc(quitusRef(db, projectCode), id));
  return snapshot.exists() ? read(snapshot) : null;
}

// --- Réclamation liée : trois champs légers, écrits avec le quitus. Les règles vérifient qu'ils disent vrai. ---
const reclamationLink = (quitus, status) => ({ quitusId: quitus.id, quitusFolderId: quitus.formId, quitusStatus: status });
async function commitLinked(db, quitus, write, changes) {
  const batch = writeBatch(db);
  write(batch);
  if (quitus.reclamationId) batch.update(doc(db, 'reclamations', quitus.reclamationId), changes);
  await batch.commit();
}
const refused = error => ['permission-denied', 'not-found'].includes(error?.code);
// Statut resté en retard (signature faite depuis une ancienne version de l'application).
export async function syncReclamation(db, quitus) {
  await updateDoc(doc(db, 'reclamations', quitus.reclamationId), reclamationLink(quitus, quitus.status));
}

// Dossier désigné pour les réclamations : un seul par chantier. « Réclamations » l'est d'office, sans marque.
export async function setReclamationFolder(db, { projectCode, forms, form, uid }) {
  requireNetwork();
  const batch = writeBatch(db);
  const change = (id, forReclamations) => batch.update(doc(formsRef(db, projectCode), id), { forReclamations, updatedAt: serverTimestamp(), updatedBy: uid });
  forms.filter(other => other.forReclamations === true && other.id !== form.id).forEach(other => change(other.id, false));
  if (form.id !== RECLAMATION_FORM_ID) change(form.id, true);
  await batch.commit();
}

export async function saveForm(db, { projectCode, form, uid }) {
  requireNetwork();
  const stored = cleanForm(form);
  await setDoc(doc(formsRef(db, projectCode), form.id), { ...stored, ...(form.forReclamations === true ? { forReclamations: true } : {}), updatedAt: serverTimestamp(), updatedBy: uid });
  // Après la fiche : c'est elle qui autorise l'envoi de ce logo (règles Storage).
  if (stored.header?.logo && form.header.logoBlob) await uploadOnce(stored.header.logo, form.header.logoBlob);
  return { id: form.id, ...stored };
}

// Logos lus une seule fois par session : un chemin désigne toujours la même image.
const logos = new Map();
// Data URL du logo, ou null s'il n'existe pas (envoi interrompu). Une coupure réseau est signalée, pas ignorée.
export async function readLogo(path) {
  if (!logos.has(path)) {
    const reading = readPhoto(path).then(blobToDataUrl);
    logos.set(path, reading);
    reading.catch(() => logos.delete(path));
  }
  try {
    return await logos.get(path);
  } catch (error) {
    if (error?.code === 'storage/object-not-found') return null;
    throw error;
  }
}

// Un dossier n'est jamais supprimé : archivé, il n'est plus proposé mais ses quitus restent classés.
// `preset` : dossier « Réclamations » jamais enregistré, donc écrit en entier.
export async function archiveForm(db, { projectCode, form, archived, uid }) {
  requireNetwork();
  const target = doc(formsRef(db, projectCode), form.id);
  const change = { archived, updatedAt: serverTimestamp(), updatedBy: uid };
  await (form.preset ? setDoc(target, { ...cleanForm(form), ...change }) : updateDoc(target, change));
}

// Enregistre un brouillon, ou signe si `signing` = { signerName, signature }.
// `progress` ({ revision, uploaded: Set, photos: chemins enregistrés }) est tenu à jour à chaque étape : un nouvel essai
// après une coupure reprend où l'envoi s'est arrêté. `revision` protège d'un enregistrement simultané (règles Firestore).
export async function saveQuitus(db, { projectCode, quitus, progress, uid, userName, signing = null }) {
  requireNetwork();
  const target = doc(quitusRef(db, projectCode), quitus.id);
  const photos = photosOf(quitus);
  const answers = cleanAnswers(quitus.sections, quitus.answers);
  const base = { title: quitus.title.trim(), place: quitus.place };
  if (JSON.stringify([quitus.sections, answers, signing]).length > LIMITS.document) throw coded('tooLarge');
  const pending = photos.filter(photo => photo.blob && !progress.uploaded.has(photo.id));

  if (!progress.revision) {
    // Photos pas encore envoyées : ajoutées aux réponses seulement une fois dans Storage.
    const waiting = new Set(pending.map(photo => photo.id));
    const stored = !waiting.size ? answers : Object.fromEntries(Object.entries(answers)
      .map(([key, answer]) => [key, Array.isArray(answer) ? answer.filter(photo => !waiting.has(photo.id)) : answer]));
    await commitLinked(db, quitus, batch => batch.set(target, {
      ...(quitus.reclamationId ? { reclamationId: quitus.reclamationId } : {}),
      ...base, answers: stored, sections: quitus.sections, formId: quitus.formId, formName: quitus.formName,
      status: 'draft', revision: 1, createdBy: uid, createdByName: userName.slice(0, 120),
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: uid,
    }), reclamationLink(quitus, 'draft')).catch(error => { throw quitus.reclamationId && refused(error) ? coded('linked') : error; });
    progress.revision = 1;
    if (stored === answers && !signing) return;
  }
  if (pending.length) {
    const { storage, sdk } = await loadStorage();
    for (const photo of pending) {
      await sdk.uploadBytes(sdk.ref(storage, photoPath(projectCode, quitus.id, photo.id)), photo.blob, { contentType: 'image/jpeg' });
      progress.uploaded.add(photo.id);
    }
  }
  // Photos retirées : supprimées avant la signature, car plus rien n'est modifiable ensuite.
  const kept = new Set(photos.map(photo => photo.path));
  const dropped = progress.photos.filter(path => !kept.has(path));
  if (dropped.length && signing) {
    await updateDoc(target, { ...base, answers, revision: progress.revision + 1, updatedAt: serverTimestamp(), updatedBy: uid });
    progress.revision += 1;
    await removePhotos(dropped);
  }
  const changes = {
    ...base, answers, revision: progress.revision + 1, updatedAt: serverTimestamp(), updatedBy: uid,
    ...(signing ? { status: 'signed', signerName: signing.signerName.trim(), signature: signing.signature, signedAt: serverTimestamp(), signedBy: uid, ...(signing.header ? { header: signing.header } : {}) } : {}),
  };
  if (signing && quitus.reclamationId) {
    // Réclamation purgée ou chantier modifié entre-temps : la signature du client passe quand même.
    await commitLinked(db, quitus, batch => batch.update(target, changes), reclamationLink(quitus, 'signed'))
      .catch(error => { if (!refused(error)) throw error; return updateDoc(target, changes); });
  } else await updateDoc(target, changes);
  progress.revision += 1;
  progress.photos = [...kept];
  if (dropped.length && !signing) await removePhotos(dropped);
}

// Une photo déjà absente ne bloque rien.
async function removePhotos(paths) {
  if (!paths.length) return;
  const { storage, sdk } = await loadStorage();
  await Promise.all(paths.map(path => sdk.deleteObject(sdk.ref(storage, path)).catch(error => console.warn('Photo de quitus non supprimée :', error))));
}

export async function deleteQuitus(db, { projectCode, quitus }) {
  requireNetwork();
  await removePhotos(photosOf(quitus).map(photo => photo.path));
  // Le dossier choisi reste noté sur la réclamation : il sera reproposé.
  await commitLinked(db, quitus, batch => batch.delete(doc(quitusRef(db, projectCode), quitus.id)), { quitusId: deleteField(), quitusStatus: deleteField() })
    .catch(error => { if (!quitus.reclamationId || !refused(error)) throw error; return deleteDoc(doc(quitusRef(db, projectCode), quitus.id)); });
}
