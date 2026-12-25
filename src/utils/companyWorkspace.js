// Vue Entreprise : présentation des données renvoyées par listCompanyChantiers (functions/companyAdmin.js).
// Les droits sont vérifiés côté serveur ; ce module ne fait que filtrer, compter et traduire les erreurs.

const clean = value => String(value ?? '').trim();

export const CHANTIER_FILTERS = Object.freeze(['active', 'archived', 'all']);

const normalize = value => clean(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterChantiers(chantiers, { filter = 'active', search = '' } = {}) {
  const needle = normalize(search);
  return (Array.isArray(chantiers) ? chantiers : []).filter(chantier => {
    // Lecture seule : rangé avec les actifs, pour rester visible sans changer de filtre.
    if (filter !== 'all' && (chantier.status === 'readonly' ? 'active' : chantier.status) !== filter) return false;
    if (!needle) return true;
    return [chantier.name, chantier.code, chantier.city].some(value => normalize(value).includes(needle));
  });
}

export function workspaceStats(data) {
  const chantiers = Array.isArray(data?.chantiers) ? data.chantiers : [];
  return {
    active: chantiers.filter(chantier => chantier.status === 'active').length,
    archived: chantiers.filter(chantier => chantier.status === 'archived').length,
    accessible: chantiers.filter(chantier => chantier.hasAccess).length,
    companyAdmins: (Array.isArray(data?.people) ? data.people : []).filter(person => person.companyAdmin).length,
  };
}

export function initials(name) {
  const parts = clean(name).split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// Personnes proposées dans le panneau : le propriétaire ne peut pas perdre ses droits.
export function delegationCandidates(people, action) {
  return (Array.isArray(people) ? people : []).filter(person => !(action === 'revoke' && person.owner));
}

// Message après une délégation : la promotion « tous les chantiers » compte même quand la personne
// administrait déjà chaque chantier (aucun accès de chantier ajouté) ; « aucun changement » sinon.
export function delegationNotice(result) {
  const action = result?.action === 'revoke' ? 'revoke' : 'grant';
  const companyAdmins = Number(result?.companyAdmins) || 0;
  const changed = Number(result?.changed) || 0;
  if (result?.all === true && companyAdmins > 0) return { key: `companyView.done.${action}All`, count: companyAdmins };
  if (changed > 0) return { key: `companyView.done.${action}`, count: changed };
  return { key: 'companyView.done.unchanged', count: 0 };
}

// ---------- Accès : créateurs de chantier seulement ----------
// Même règle que le serveur (functions/companyAdmin.js, loadCompanyAdmin requireCreator) : compte validé
// créateur (accountTier creator / enterprise ou canCreateChantiers) ayant créé au moins un chantier
// (createdByUid / createdBy). Ancien chantier sans champ créateur : adhésion d'administrateur validée.
// Rattaché à une entreprise sans en être l'administrateur : jamais.

const CREATOR_TIERS = Object.freeze(['creator', 'enterprise']);
export const isCreatorAccount = user => CREATOR_TIERS.includes(clean(user?.accountTier)) || user?.canCreateChantiers === true;

const codeOf = chantier => clean(chantier?.code || chantier?.firestoreId).toUpperCase();
const hasCreatorField = chantier => Boolean(clean(chantier?.createdByUid) || clean(chantier?.createdBy));

export function createdChantiers({ uid, chantiers, memberships } = {}) {
  const me = clean(uid);
  if (!me) return [];
  const adminCodes = new Set(list(memberships)
    .filter(membership => clean(membership.userUid) === me && clean(membership.status).toLowerCase() === 'approved' && membership.chantierRole === 'admin')
    .map(membership => clean(membership.projectCode).toUpperCase()));
  return list(chantiers).filter(chantier => clean(chantier?.createdByUid) === me || clean(chantier?.createdBy) === me
    || (!hasCreatorField(chantier) && adminCodes.has(codeOf(chantier))));
}

export function canOpenCompanyWorkspace({ user, uid, companyRole, chantiers, memberships } = {}) {
  if (clean(user?.status).toLowerCase() !== 'approved' || !isCreatorAccount(user)) return false;
  if (clean(user?.companyId) && companyRole !== 'company_admin') return false;
  return createdChantiers({ uid, chantiers, memberships }).length > 0;
}

// ---------- Comptes (lecture seule) ----------

// Rôles affichés, dans l'ordre des badges. « mission » : intérim, sous-traitance… (non salarié).
export const ACCOUNT_ROLES = Object.freeze(['admin', 'conductor', 'teamLead', 'dispatcher', 'toolManager', 'mission']);
export const ACCOUNT_FILTERS = Object.freeze(['all', 'admin', 'conductor', 'dispatcher', 'mission', 'pending']);

const list = value => (Array.isArray(value) ? value : []);

// Comptes de l'entreprise : validés (people, avec leurs accès par chantier) puis demandes en attente
// (une ligne par demande). Les chantiers sont nommés d'après data.chantiers.
export function companyAccounts(data) {
  const names = new Map(list(data?.chantiers).map(chantier => [chantier.code, clean(chantier.name) || chantier.code]));
  const site = code => ({ code, name: names.get(code) || code });
  const active = list(data?.people).map(person => {
    const access = list(person.access);
    const roles = ACCOUNT_ROLES.filter(role => (role === 'admin' && person.companyAdmin) || access.some(item => (role === 'mission' ? Boolean(item.mission) : item[role] === true)));
    const missionEnds = access.map(item => clean(item.mission?.endAt)).filter(Boolean).sort();
    return {
      key: person.uid, uid: person.uid, name: clean(person.name), status: 'active', roles,
      owner: person.owner === true, companyAdmin: person.companyAdmin === true,
      chantiers: access.map(item => site(item.code)), missionEnd: missionEnds[0] || null, requestedAt: null,
    };
  });
  const pending = list(data?.pendingRequests).map(request => ({
    key: `${request.uid}_${request.code}`, uid: request.uid, name: clean(request.name), status: 'pending',
    roles: request.mission ? ['mission'] : [], owner: false, companyAdmin: false,
    chantiers: [site(request.code)], missionEnd: clean(request.mission?.endAt) || null, requestedAt: clean(request.requestedAt) || null,
  }));
  return [...active, ...pending];
}

export function filterAccounts(accounts, { filter = 'all', search = '' } = {}) {
  const needle = normalize(search);
  return list(accounts).filter(account => {
    if (filter === 'pending' ? account.status !== 'pending' : filter !== 'all' && !account.roles.includes(filter)) return false;
    if (!needle) return true;
    return [account.name, ...account.chantiers.flatMap(item => [item.name, item.code])].some(value => normalize(value).includes(needle));
  });
}

export function accountStats(accounts) {
  const all = list(accounts);
  return Object.fromEntries(ACCOUNT_FILTERS.map(filter => [filter, filterAccounts(all, { filter }).length]));
}

const ERROR_KEYS = Object.freeze({
  'cannot-revoke-owner': 'companyView.errors.owner',
  'last-admin': 'companyView.errors.lastAdmin',
  'not-company-member': 'companyView.errors.notMember',
  'other-company': 'companyView.errors.otherCompany',
  'owner-required': 'companyView.errors.ownerRequired',
  'not-company-admin': 'companyView.errors.notAdmin',
  'creator-required': 'companyView.errors.creatorRequired',
  'not-company-project': 'companyView.errors.notCompanyProject',
  'invalid-delegation': 'companyView.errors.invalid',
  'invalid-choice': 'companyView.errors.invalid',
  'delegation-requires-pro': 'billing.limitReached.delegateAdmin',
  'limit-accounts': 'billing.limitReached.addAccountShort',
});

// Refus « réservé à Pro » : le message propose le passage à Pro.
export function isProRequiredError(error) {
  return clean(error?.details?.reason) === 'delegation-requires-pro';
}

export function companyErrorKey(error) {
  return ERROR_KEYS[clean(error?.details?.reason)] || 'companyView.errors.failed';
}
