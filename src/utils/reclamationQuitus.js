// Lien d'une réclamation vers son quitus : champs légers déjà chargés avec elle, aucune lecture ici.
import { shortTitle } from './reclamationText';

// 'none', 'draft' ou 'signed'.
export const quitusState = item => (!item?.quitusId ? 'none' : item.quitusStatus === 'signed' ? 'signed' : 'draft');

// Même forme que l'identifiant court d'un quitus : début de l'identifiant du document.
export const reclamationRef = id => String(id).replace(/-/g, '').slice(0, 8).toUpperCase();

// Ce que l'onglet Quitus reçoit. `photoBlob` : photo choisie dans la mise à jour en cours, pas encore enregistrée ;
// sinon la photo du passage le plus récent. Celle-ci n'est reprise que si l'utilisateur le demande.
// `after` : photo prise une fois l'intervention faite.
export function reclamationOrigin(item, { t, photoBlob = null, photoStatus = '' }) {
  const observation = String(item.observation ?? '').trim();
  const label = t('quitus.fromComplaint', { ref: reclamationRef(item.firestoreId) });
  const passage = (item.passages || []).find(entry => entry.photoPath);
  return {
    id: item.firestoreId,
    projectCode: item.projectCode,
    label,
    title: [label, shortTitle(observation)].filter(Boolean).join(' · '),
    observation,
    place: { client: item.clientName, building: item.building, floor: item.floor, apartment: item.apartment },
    folderId: item.quitusFolderId || '',
    quitusId: item.quitusId || '',
    quitusStatus: item.quitusStatus || '',
    // Photo jointe au signalement : reprise d'office dans « Photos avant » d'un nouveau quitus.
    reportPhoto: item.photoPath ? { path: item.photoPath, after: false } : null,
    photo: photoBlob ? { blob: photoBlob, after: photoStatus === 'Fait' } : passage ? { path: passage.photoPath, after: passage.status === 'Fait' } : null,
  };
}
