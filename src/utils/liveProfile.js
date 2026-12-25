// Profil suivi en direct : les droits et le statut changés par un administrateur s'appliquent sans rechargement.
// Le chantier actif et la langue restent ceux de cet appareil (un autre appareil du même compte ne les change pas).
export function mergeLiveProfile(previous, uid, data) {
  if (!previous || !data || String(previous.uid || previous.firestoreId || '') !== uid) return previous;
  return {
    ...data,
    uid: previous.uid || uid,
    email: previous.email,
    firestoreId: previous.firestoreId || uid,
    activeChantierCode: previous.activeChantierCode || data.activeChantierCode || data.projectCode || data.adminProjectCode,
    projectCode: previous.projectCode || data.projectCode,
    ...(previous.language ? { language: previous.language } : {}),
    ...(data.phone == null && previous.phone != null ? { phone: previous.phone } : {}),
  };
}
