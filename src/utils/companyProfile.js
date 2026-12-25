// Profil de l'entreprise et en-tête des exports — copie navigateur de functions/companyProfile.js
// (le serveur valide de toute façon). src/utils/companyProfile.test.js vérifie l'alignement.
//
// Le profil est rattaché à l'entreprise du compte administrateur (companies/{companyId}) : il vaut pour
// tous ses chantiers, présents et futurs, en Essentiel comme en Pro. Il est lu dans le document entreprise
// déjà suivi par l'application (abonnement) : aucune lecture supplémentaire.

export const PROFILE_LIMITS = Object.freeze({ name: 120, phone: 30, email: 120, address: 200, logo: 200000 });
export const PROFILE_FIELDS = Object.freeze(['name', 'phone', 'email', 'address', 'siret', 'logo']);
export const STORED_KEYS = Object.freeze({
  name: 'name', phone: 'contactPhone', email: 'contactEmail', address: 'address', siret: 'siret', logo: 'logoDataUrl',
});
export const EMPTY_COMPANY_PROFILE = Object.freeze({ name: '', phone: '', email: '', address: '', siret: '', logo: '' });

const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
const PHONE_PATTERN = /^[+0-9 ().-]{6,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOGO_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const siretDigits = value => String(value ?? '').replace(/[\s.]/g, '');

export function parseCompanyProfile(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const values = {
    name: clean(source.name),
    phone: clean(source.phone),
    email: clean(source.email).toLowerCase(),
    address: clean(source.address),
    siret: siretDigits(source.siret),
    logo: String(source.logo ?? '').trim(),
  };
  const errors = [];
  if (!values.name) errors.push('name:required');
  for (const key of ['name', 'phone', 'email', 'address']) {
    if (values[key].length > PROFILE_LIMITS[key]) errors.push(`${key}:tooLong`);
  }
  if (values.phone && values.phone.length <= PROFILE_LIMITS.phone && !PHONE_PATTERN.test(values.phone)) errors.push('phone:invalid');
  if (values.email && values.email.length <= PROFILE_LIMITS.email && !EMAIL_PATTERN.test(values.email)) errors.push('email:invalid');
  if (values.siret && !/^(\d{9}|\d{14})$/.test(values.siret)) errors.push('siret:invalid');
  if (values.logo.length > PROFILE_LIMITS.logo) errors.push('logo:tooLarge');
  else if (values.logo && !LOGO_PATTERN.test(values.logo)) errors.push('logo:invalid');
  return { values, errors };
}

// Identité verrouillée (copie de functions/companyProfile.js) : nom et SIRET / SIREN, dès que le nom est
// renseigné (après l'accueil). Les modifier demande un déverrouillage confirmé.
export const IDENTITY_FIELDS = Object.freeze(['name', 'siret']);
const storedIdentity = company => ({ name: clean(company?.name), siret: siretDigits(company?.siret) });
export const identityLocked = company => Boolean(storedIdentity(company).name);
// Nom repris du profil de la personne à l'accueil, sans raison sociale saisie : à vérifier / corriger.
export const identityIsFallback = company => identityLocked(company) && !clean(company?.legalName);
export function identityChanges(company, values) {
  const current = storedIdentity(company);
  return IDENTITY_FIELDS.filter(field => current[field] !== String(values?.[field] ?? ''));
}

// Document companies/{id} → valeurs du formulaire (champs absents = vides).
export function companyProfileFromCompany(company) {
  if (!company) return { ...EMPTY_COMPANY_PROFILE };
  return Object.fromEntries(PROFILE_FIELDS.map(field => {
    // Ancien document sans `name` : la raison sociale saisie à l'accueil sert de nom.
    const raw = field === 'name' ? (company.name || company.legalName) : company[STORED_KEYS[field]];
    return [field, field === 'logo' ? String(raw || '') : clean(raw)];
  }));
}

export function companyInitials(name) {
  const parts = clean(name).split(' ').filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// « 123 456 789 00012 » (SIRET) ou « 123 456 789 » (SIREN).
export function formatSiret(value) {
  const digits = siretDigits(value);
  if (/^\d{14}$/.test(digits)) return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
  if (/^\d{9}$/.test(digits)) return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  return digits;
}

// En-tête des exports (PDF / tableur) : le nom d'opération du chantier (exportName) passe en titre
// seulement s'il est renseigné ; sinon le nom de l'entreprise, puis celui du chantier.
// `labels.siret` : préfixe traduit (« SIRET »).
export function exportHeader({ company = null, project = null, labels = {} } = {}) {
  const profile = companyProfileFromCompany(company);
  const exportName = clean(project?.exportName);
  const projectName = clean(project?.name);
  const companyName = profile.name;
  const projectAddress = [clean(project?.address), clean(project?.city)].filter(Boolean).join(', ');
  const siret = profile.siret ? `${labels.siret || (profile.siret.length === 9 ? 'SIREN' : 'SIRET')} ${formatSiret(profile.siret)}` : '';
  const title = exportName || companyName || projectName;
  return {
    title,
    subtitle: [exportName && companyName ? companyName : '', title === projectName ? '' : projectName].filter(Boolean).join(' · '),
    companyLines: [profile.address, [profile.phone, profile.email].filter(Boolean).join(' · '), siret].filter(Boolean),
    projectLine: projectAddress,
    logo: profile.logo,
    initials: companyInitials(companyName || projectName),
  };
}

// Lignes de texte simples (tableur / CSV) : titre, sous-titre, coordonnées, adresse du chantier.
export function exportHeaderLines(header) {
  if (!header) return [];
  return [header.title, header.subtitle, ...(header.companyLines || []), header.projectLine].filter(Boolean);
}

// Onglet « Entreprise » : administrateur de l'entreprise, ou créateur de chantier dont l'entreprise n'est pas encore
// créée (`isCreatorWorkspace`, voir canOpenCompanyWorkspace). Administrer un chantier ne suffit pas : ses informations
// sont dans l'onglet « Projet ». Même limite côté serveur : règle companies/{id} et Cloud Functions.
export function canOpenCompanyPage({ isCompanyAdmin = false, companyId = '', isCreatorWorkspace = false } = {}) {
  return Boolean(isCreatorWorkspace || (isCompanyAdmin && clean(companyId)));
}

// Projets de l'utilisateur (déjà chargés) : le projet actif d'abord, puis les actifs, puis les archivés,
// chacun par nom.
export function companyProjectList(projects, activeCode = '') {
  const active = clean(activeCode).toUpperCase();
  const rank = project => (clean(project?.code).toUpperCase() === active ? 0 : ['archived', 'readonly'].includes(clean(project?.status).toLowerCase()) ? 2 : 1);
  return (Array.isArray(projects) ? projects : [])
    .filter(project => clean(project?.code))
    .map(project => ({
      code: clean(project.code),
      name: clean(project.name) || clean(project.code),
      exportName: clean(project.exportName),
      city: clean(project.city),
      archived: clean(project.status).toLowerCase() === 'archived',
      readOnly: clean(project.status).toLowerCase() === 'readonly',
      current: clean(project.code).toUpperCase() === active,
      rank: rank(project),
    }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))
    .map(({ rank: _rank, ...project }) => project);
}
