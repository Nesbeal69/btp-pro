// Photos d'une réclamation (problème signalé, puis passages) : Firestore ne garde que le chemin.
// Lues seulement dans la fiche (photo du signalement) et dans l'historique du lieu ouvert.
import { readBlob, uploadOnce } from '../../utils/lazyStorage';

export const reclamationPhotoPath = (projectCode, reclamationId, photoId) => `reclamations/${projectCode}/${reclamationId}/${photoId}.jpg`;
export const uploadReclamationPhoto = uploadOnce;

// Dernières photos vues, gardées en mémoire : rouvrir l'historique ne les retélécharge pas.
const MAX_KEPT = 30;
const kept = new Map();
export function readReclamationPhoto(path) {
  if (!kept.has(path)) {
    const reading = readBlob(path);
    kept.set(path, reading);
    reading.catch(() => kept.delete(path));
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value);
  }
  return kept.get(path);
}
