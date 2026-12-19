// Vue Entreprise : présentation des données renvoyées par listCompanyChantiers (functions/companyAdmin.js).
// Les droits sont vérifiés côté serveur ; ce module ne fait que filtrer, compter et traduire les erreurs.

const clean = value => String(value ?? '').trim();

export const CHANTIER_FILTERS = Object.freeze(['active', 'archived', 'all']);

const normalize = value => clean(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterChantiers(chantiers, { filter = 'active', search = '' } = {}) {
  const needle = normalize(search);
  return (Array.isArray(chantiers) ? chantiers : []).filter(chantier => {
    if (filter !== 'all' && chantier.status !== filter) return false;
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

const ERROR_KEYS = Object.freeze({
  'cannot-revoke-owner': 'companyView.errors.owner',
  'last-admin': 'companyView.errors.lastAdmin',
  'not-company-member': 'companyView.errors.notMember',
  'other-company': 'companyView.errors.otherCompany',
  'owner-required': 'companyView.errors.ownerRequired',
  'not-company-admin': 'companyView.errors.notAdmin',
  'not-company-project': 'companyView.errors.notCompanyProject',
  'invalid-delegation': 'companyView.errors.invalid',
  'delegation-requires-pro': 'billing.limitReached.delegateAdmin',
});

// Refus « réservé à Pro » : le message propose le passage à Pro.
export function isProRequiredError(error) {
  return clean(error?.details?.reason) === 'delegation-requires-pro';
}

export function companyErrorKey(error) {
  return ERROR_KEYS[clean(error?.details?.reason)] || 'companyView.errors.failed';
}
