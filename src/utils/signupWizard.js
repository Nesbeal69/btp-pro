// Inscription guidée (écran de connexion) : règles des étapes, sans React ni Firebase.
// Seul le numéro d'étape passe dans l'URL ; les réponses restent en mémoire et disparaissent au rechargement.
import { DETAIL_LIMITS, PROJECT_TYPES } from './chantierDetails.js';
import { ONBOARDING_PATHS, companyErrors } from './onboarding.js';
import { isValidMobile } from './phone.js';

// Une question par écran. Créer un chantier demande en plus l'usage (Essentiel ou Entreprise), car
// l'accueil du compte (startOnboarding) se termine avec l'inscription.
const STEPS = Object.freeze({
  join: ['path', 'join', 'contact', 'password'],
  create: ['path', 'usage', 'site', 'contact', 'password'],
});
// Compte Google : pas de mot de passe à choisir, la dernière étape ne garde que les conditions.
export const signupSteps = (type, google = false) => {
  const steps = STEPS[type] || STEPS.join;
  return google ? steps.map(id => (id === 'password' ? 'terms' : id)) : steps;
};
export const SIGNUP_PARAM = 'inscription';
export const MIN_PASSWORD_LENGTH = 6;

export const EMPTY_SIGNUP = Object.freeze({
  type: 'join',
  projectCode: '',
  usage: 'solo', legalName: '', siret: '',
  siteName: '', siteCity: '', siteType: '', siteRole: '',
  firstName: '', lastName: '', phone: '', sharePhone: true, email: '',
  password: '', acceptTerms: false,
  google: false, // session Google ouverte, inscription à terminer (App.jsx)
});

// Rôle déclaré par le créateur du chantier. `specialty` est un simple libellé affiché sur sa fiche :
// il ne donne ni ne retire aucun droit, le créateur est toujours administrateur de son chantier.
export const SIGNUP_ROLES = Object.freeze([
  { id: 'conductor', specialty: 'conducteur de travaux', label: 'scope.roles.conductor' },
  { id: 'teamLead', specialty: 'chef d’équipe', label: 'scope.roles.teamLead' },
  { id: 'owner', specialty: 'gérant / artisan', label: 'signup.site.roleOwner' },
  { id: 'office', specialty: 'bureau / coordination', label: 'scope.roles.officeCoordination' },
  { id: 'companion', specialty: 'compagnon', label: 'scope.roles.companion' },
]);
export const signupSpecialty = id => SIGNUP_ROLES.find(role => role.id === id)?.specialty || 'intervenant';

const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');

// Volontairement plus large que CHANTIER_CODE_PATTERN (nouveaux codes, sans O, I, 0 ni 1) : un code existant
// ne doit jamais être refusé ici, le serveur décide. Anciens codes « CH-… » : toujours valides.
const CODE_PATTERN = /^(?:CHT-[A-Z0-9]{6}|CH-[A-Z0-9-]{1,20})$/;

// « cht k7m2qx », « CHTK7M2QX » ou « K7M2QX » → « CHT-K7M2QX ».
export function normalizeSignupCode(value) {
  const code = String(value ?? '').toUpperCase().replace(/[\s–—]+/g, match => (match.trim() ? '-' : ''));
  const suffix = /^(?:CHT-?)?([A-Z0-9]{6})$/.exec(code)?.[1];
  return suffix ? `CHT-${suffix}` : code;
}

export function isValidSignupCode(value) {
  return CODE_PATTERN.test(normalizeSignupCode(value));
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Erreurs d'une étape : { champ: motif }, traduites par « signup.errors.<motif> ».
export function signupStepErrors(step, form) {
  const errors = {};
  const id = signupSteps(form.type, form.google)[step - 1];
  if (id === 'path') {
    if (!['join', 'create'].includes(form.type)) errors.type = 'choose';
  } else if (id === 'usage') {
    if (!ONBOARDING_PATHS.includes(form.usage)) errors.usage = 'choose';
    if (form.usage === 'company') {
      const { siret, ...company } = companyErrors(form, form.usage);
      Object.assign(errors, company, siret ? { siret: 'siretInvalid' } : {});
    }
  } else if (id === 'join') {
    if (!clean(form.projectCode)) errors.projectCode = 'codeRequired';
    else if (!isValidSignupCode(form.projectCode)) errors.projectCode = 'codeInvalid';
  } else if (id === 'site') {
    if (!clean(form.siteName)) errors.siteName = 'required';
    else if (clean(form.siteName).length > DETAIL_LIMITS.name) errors.siteName = 'tooLong';
    if (clean(form.siteCity).length > DETAIL_LIMITS.city) errors.siteCity = 'tooLong';
    if (form.siteType && !PROJECT_TYPES.includes(form.siteType)) errors.siteType = 'choose';
    if (!SIGNUP_ROLES.some(role => role.id === form.siteRole)) errors.siteRole = 'choose';
  } else if (id === 'contact') {
    if (!clean(form.firstName)) errors.firstName = 'required';
    if (!clean(form.lastName)) errors.lastName = 'required';
    if (clean(form.phone) && !isValidMobile(form.phone)) errors.phone = 'phoneInvalid';
    if (!clean(form.email)) errors.email = 'required';
    else if (!EMAIL_PATTERN.test(clean(form.email))) errors.email = 'emailInvalid';
  } else if (id === 'password') {
    if (!form.password) errors.password = 'required';
    else if (form.password.length < MIN_PASSWORD_LENGTH) errors.password = 'passwordShort';
    if (!form.acceptTerms) errors.acceptTerms = 'terms';
  } else if (id === 'terms') {
    if (!form.acceptTerms) errors.acceptTerms = 'terms';
  }
  return errors;
}

// Première étape incomplète avant `step` (lien direct, rechargement, bouton Suivant du navigateur).
export function reachableSignupStep(step, form) {
  const wanted = Math.min(Math.max(Math.trunc(Number(step)) || 1, 1), signupSteps(form.type).length);
  for (let current = 1; current < wanted; current += 1) {
    if (Object.keys(signupStepErrors(current, form)).length) return current;
  }
  return wanted;
}

// 0 : trop court, 1 : faible, 2 : moyen, 3 : bon, 4 : excellent. Indication seulement.
export function passwordStrength(password) {
  const value = String(password ?? '');
  if (value.length < MIN_PASSWORD_LENGTH) return 0;
  if (value.length < 8) return 1;
  const points = 1 + (value.length >= 12) + (/\p{Ll}/u.test(value) && /\p{Lu}/u.test(value))
    + /\d/.test(value) + /[^\p{L}\d]/u.test(value);
  return Math.min(points, 4);
}

// Étape à rouvrir après un refus du serveur, pour corriger le bon champ.
const ERROR_STEPS = Object.freeze({
  'auth.errors.joinDenied': 'join',
  'auth.errors.emailInUse': 'contact',
  'auth.errors.invalidEmail': 'contact',
});
export function stepForSignupError(key, type, google = false) {
  const steps = signupSteps(type, google);
  return steps.indexOf(ERROR_STEPS[key]) + 1 || steps.length;
}

// Étape lue dans l'URL, ou 0 hors inscription.
export function signupStepFromSearch(search) {
  const value = new URLSearchParams(search).get(SIGNUP_PARAM);
  return /^[1-5]$/.test(value || '') ? Number(value) : 0;
}

// Paramètres de l'URL avec l'étape (0 : retirée) ; les autres paramètres sont gardés.
export function signupSearch(search, step) {
  const params = new URLSearchParams(search);
  if (step) params.set(SIGNUP_PARAM, String(step));
  else params.delete(SIGNUP_PARAM);
  const text = params.toString();
  return text ? `?${text}` : '';
}
