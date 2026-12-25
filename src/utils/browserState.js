import { signupSearch, signupStepFromSearch } from './signupWizard';
import { HOME_PATH, initialShowVitrine, pathUrl } from './appRoute';

// Stockage local et adresse de la page, partagés par la coque (AppShell.jsx) et l'application (App.jsx).

// Page vitrine affichée aux visiteurs déconnectés qui n'ont jamais eu de compte sur cet appareil.
export const SHOW_LANDING_PAGE = true;

export const readLocalStorage = key => {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    console.warn(`Impossible de lire le stockage local (${key}) :`, error);
    return null;
  }
};

export const writeLocalStorage = (key, value) => {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    console.warn(`Impossible d'écrire dans le stockage local (${key}) :`, error);
  }
};

export const removeLocalStorage = key => {
  try {
    window.localStorage.removeItem(key);
  } catch (error) {
    console.warn(`Impossible de supprimer la donnée locale (${key}) :`, error);
  }
};

export const currentPathname = () => (typeof window === 'undefined' ? HOME_PATH : window.location.pathname);

// Remplace l'entrée d'historique (aucune entrée « Précédent » créée) ; garde paramètres et ancre.
export const replaceAppPath = path => {
  if (typeof window === 'undefined' || window.location.pathname === path) return;
  window.history.replaceState(
    window.history.state,
    '',
    pathUrl(path, { search: window.location.search, hash: window.location.hash })
  );
};

// Ajoute une entrée d'historique pour une navigation choisie par l'utilisateur.
export const pushAppPath = path => {
  if (typeof window === 'undefined' || window.location.pathname === path) return;
  window.history.pushState(null, '', pathUrl(path, { search: window.location.search }));
};

// Étape de l'inscription guidée dans l'URL (« ?inscription=2 ») : jamais les réponses. `push` : nouvelle
// entrée d'historique, pour que le bouton Précédent du navigateur revienne à la question d'avant.
export const writeSignupStep = (step, { push = false } = {}) => {
  if (typeof window === 'undefined') return;
  const { pathname, search, hash } = window.location;
  const url = pathUrl(pathname, { search: signupSearch(search, step), hash });
  if (push) window.history.pushState({ signupStep: step }, '', url);
  else if (signupStepFromSearch(search) !== step) window.history.replaceState(window.history.state, '', url);
};

export const startsOnVitrine = () => initialShowVitrine({
  pathname: currentPathname(),
  knownAccount: readLocalStorage('batirplus_has_account') === 'true',
  landingEnabled: SHOW_LANDING_PAGE,
});
