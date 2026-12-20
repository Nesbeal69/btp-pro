// Périmètre multi-chantiers (outillage, matériel, réclamations) : quels chantiers un compte peut voir
// en entier, et quel filtre lui proposer. Les règles Firestore restent la seule vérité : ce module évite
// seulement d'afficher un choix qui serait refusé.
//
// - 1 chantier géré : aucun filtre (comportement classique, zéro clic en plus).
// - N chantiers gérés (administrateur, direction, conducteur de l'entreprise ; gestionnaire outillage
//   pour l'outillage) : « Ce chantier » (défaut), « Tous mes chantiers », chaque chantier ; dépôt de
//   l'entreprise pour l'outillage de l'administrateur d'entreprise.
// Compagnon, intérimaire, chef d'équipe : jamais de filtre multi-chantiers.

export const SCOPE_KINDS = Object.freeze(['tools', 'requests', 'reclamations']);
export const ACTIVE_SCOPE = 'active';
export const ALL_SCOPE = 'all';
export const DEPOT_SCOPE = 'depot';
export const DEPOT_PREFIX = 'DEPOT-';

const clean = value => String(value ?? '').trim();
const upper = value => clean(value).toUpperCase();
const approved = membership => clean(membership?.status).toLowerCase() === 'approved';

// Le compte voit-il tout ce chantier pour ce type de données ?
export function managesProject(kind, membership, { canManageProject = () => false, project = null } = {}) {
  if (!approved(membership)) return false;
  if (membership.chantierRole === 'admin' || membership.terrainRole === 'direction_chantier') return true;
  if (kind === 'tools' && membership.canManageEquipment === true && membership.terrainRole !== 'chef_equipe') return true;
  return Boolean(project) && canManageProject(project, membership) === true;
}

// Chantiers actifs gérés, triés par nom ; `canManageProject` : périmètre entreprise (conducteur, admin).
export function scopeProjects(kind, { projects = [], memberships = [], canManageProject } = {}) {
  const byCode = new Map((memberships || []).filter(approved).map(membership => [upper(membership.projectCode), membership]));
  return (projects || [])
    .map(project => ({ code: upper(project?.code || project?.firestoreId), name: clean(project?.name), archived: clean(project?.status).toLowerCase() === 'archived', project }))
    .filter(item => item.code && !item.archived && managesProject(kind, byCode.get(item.code), { canManageProject, project: item.project }))
    .map(({ code, name }) => ({ code, name: name || code }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}

// Choix du filtre ; [] = pas de filtre affiché.
export function scopeChoices(kind, { managed = [], activeCode = '', depotCompanyId = '' } = {}) {
  const depot = kind === 'tools' && Boolean(clean(depotCompanyId));
  if (managed.length < 2 && !depot) return [];
  const active = upper(activeCode);
  return [
    { value: ACTIVE_SCOPE },
    ...(managed.length >= 2 ? [{ value: ALL_SCOPE }] : []),
    ...managed.filter(project => project.code !== active).map(project => ({ value: project.code, name: project.name })),
    ...(depot ? [{ value: DEPOT_SCOPE }] : []),
  ];
}

// Chantiers à charger pour un choix (« Ce chantier » est déjà chargé par l'application).
export function scopeCodes(scope, managed = []) {
  if (!scope || scope === ACTIVE_SCOPE || scope === DEPOT_SCOPE) return [];
  if (scope === ALL_SCOPE) return managed.map(project => project.code);
  return managed.some(project => project.code === scope) ? [scope] : [];
}

// Un choix qui n'existe plus (chantier archivé, droits retirés) revient à « Ce chantier ».
export function validScope(scope, choices) {
  return choices.some(choice => choice.value === scope) ? scope : ACTIVE_SCOPE;
}

export const isDepotCode = code => upper(code).startsWith(DEPOT_PREFIX);

// Ligne de la vue d'ensemble : titre, détail, statut et badge du chantier (ou du dépôt).
export function scopeRow(kind, item, projectNames = new Map()) {
  const code = upper(item?.projectCode);
  const depot = item?.locationType === 'depot' || isDepotCode(code);
  const base = { id: item?.firestoreId, code, depot, badge: depot ? '' : (projectNames.get(code) || code), status: clean(item?.status) };
  if (kind === 'tools') {
    return {
      ...base,
      title: [clean(item.brand), clean(item.name)].filter(Boolean).join(' ') || clean(item.id),
      detail: [clean(item.id), clean(item.assignedTo)].filter(Boolean).join(' · '),
      // Outil détenu par une personne : le transfert peut lui laisser (keepAssignee, contrôlé par le serveur).
      holder: Boolean(clean(item.assignedUid) || clean(item.assignedUserId)),
    };
  }
  if (kind === 'requests') {
    return {
      ...base,
      title: clean(Array.isArray(item.items) ? item.items.join(', ') : item.items) || clean(item.description),
      detail: [clean(item.requester), clean(item.createdAt).slice(0, 10), item.quantity ? `× ${item.quantity}` : ''].filter(Boolean).join(' · '),
    };
  }
  return {
    ...base,
    title: clean(item.title) || clean(item.description) || [clean(item.building), clean(item.floor), clean(item.apartment)].filter(Boolean).join(' · '),
    detail: [[clean(item.building), clean(item.apartment)].filter(Boolean).join(' '), clean(item.createdAt).slice(0, 10)].filter(Boolean).join(' · '),
  };
}

// Cibles d'un transfert d'outil : autres chantiers gérés de la même entreprise, et le dépôt pour
// l'administrateur de l'entreprise. Le serveur (transferEquipment) refait tous les contrôles.
// Option « le détenteur garde l'outil » : outil détenu, vers un chantier (le dépôt remet toujours l'affectation à zéro).
export function canKeepAssignee(row, target) {
  return Boolean(row?.holder) && Boolean(target) && target !== DEPOT_SCOPE;
}

export function transferTargets(row, { managed = [], depotCompanyId = '' } = {}) {
  return [
    ...managed.filter(project => project.code !== row.code).map(project => ({ value: project.code, name: project.name })),
    ...(clean(depotCompanyId) && !row.depot ? [{ value: DEPOT_SCOPE }] : []),
  ];
}
