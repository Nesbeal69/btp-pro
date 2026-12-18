// Routage minimal par URL : `/` (vitrine ou tableau de bord), `/login` (connexion / inscription),
// `/onboarding` (accueil d'un compte créateur) et `/entreprise` (vue Entreprise).
export const HOME_PATH = '/';
export const LOGIN_PATH = '/login';
export const ONBOARDING_PATH = '/onboarding';
export const COMPANY_PATH = '/entreprise';

const samePath = (pathname, path) => pathname === path || pathname === `${path}/`;

export function isLoginPath(pathname) {
  return samePath(pathname, LOGIN_PATH);
}

export function isCompanyPath(pathname) {
  return samePath(pathname, COMPANY_PATH);
}

// Écran d'un utilisateur connecté. L'accueil passe avant tout (compte créateur non terminé) ;
// la vue Entreprise seulement pour un administrateur d'entreprise qui l'a ouverte.
export function authenticatedPath({ onboarding = false, companyView = false } = {}) {
  if (onboarding) return ONBOARDING_PATH;
  return companyView ? COMPANY_PATH : HOME_PATH;
}

// Vitrine affichée au chargement seulement pour un visiteur inconnu arrivé ailleurs que sur /login.
export function initialShowVitrine({ pathname, knownAccount, landingEnabled = true }) {
  return Boolean(landingEnabled) && !isLoginPath(pathname) && !knownAccount;
}

// Chemin qui doit correspondre à l'écran affiché.
export function expectedPath({ authenticated, showVitrine, onboarding = false, companyView = false }) {
  if (authenticated) return authenticatedPath({ onboarding, companyView });
  return showVitrine ? HOME_PATH : LOGIN_PATH;
}

// Navigation par l'historique (Précédent / Suivant) : l'URL fait foi, sans redirection automatique.
export function showVitrineForPath(pathname, landingEnabled = true) {
  return Boolean(landingEnabled) && !isLoginPath(pathname);
}

export function pathUrl(path, { search = '', hash = '' } = {}) {
  return `${path}${search}${hash}`;
}
