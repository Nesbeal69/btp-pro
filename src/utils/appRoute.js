// Routage minimal par URL : `/` (vitrine ou tableau de bord) et `/login` (connexion / inscription).
export const HOME_PATH = '/';
export const LOGIN_PATH = '/login';

export function isLoginPath(pathname) {
  return pathname === LOGIN_PATH || pathname === `${LOGIN_PATH}/`;
}

// Vitrine affichée au chargement seulement pour un visiteur inconnu arrivé ailleurs que sur /login.
export function initialShowVitrine({ pathname, knownAccount, landingEnabled = true }) {
  return Boolean(landingEnabled) && !isLoginPath(pathname) && !knownAccount;
}

// Chemin qui doit correspondre à l'écran affiché.
export function expectedPath({ authenticated, showVitrine }) {
  if (authenticated) return HOME_PATH;
  return showVitrine ? HOME_PATH : LOGIN_PATH;
}

// Navigation par l'historique (Précédent / Suivant) : l'URL fait foi, sans redirection automatique.
export function showVitrineForPath(pathname, landingEnabled = true) {
  return Boolean(landingEnabled) && !isLoginPath(pathname);
}

export function pathUrl(path, { search = '', hash = '' } = {}) {
  return `${path}${search}${hash}`;
}
