// Connexion avec Google : fournisseur, fenêtre Google et lecture du compte. Chargé avec l'application, jamais par la coque.
import {
  GoogleAuthProvider, browserPopupRedirectResolver, getRedirectResult, reauthenticateWithPopup, signInWithPopup, signInWithRedirect,
} from 'firebase/auth';
import { INSTALLED_IOS, auth } from '../firebaseAuth';

// firebaseAuth.js n'installe pas ce composant à l'ouverture (il retarde Safari et les mobiles). Une seule instance,
// pour pouvoir la préparer avant le clic.
let shared;
class PopupResolver extends browserPopupRedirectResolver {
  constructor() {
    if (shared) return shared;
    super();
    shared = this;
  }
}

// Avant le clic : Safari refuse une fenêtre ouverte trop longtemps après lui. Sans effet si Firebase change
// ce point interne ou si le réseau manque : le premier clic fera la préparation.
export function prepareGoogleWindow() {
  if (INSTALLED_IOS) return;
  try {
    Promise.resolve(new PopupResolver()._initialize?.(auth)).catch(() => {});
  } catch (error) {
    console.warn('Fenêtre Google non préparée :', error?.message);
  }
}

const provider = () => {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' }); // téléphone ou poste partagé : toujours demander quel compte
  return google;
};

// iPhone installé : la page part chez Google puis se recharge. `choices` (réglages et choix d'inscription, rien de
// personnel) est gardé le temps de l'aller-retour.
const RETURN_KEY = 'btp:google-return';
export function openGoogleSignIn(choices) {
  if (!INSTALLED_IOS) return signInWithPopup(auth, provider(), PopupResolver);
  window.sessionStorage.setItem(RETURN_KEY, JSON.stringify(choices));
  return signInWithRedirect(auth, provider(), PopupResolver);
}

// Au chargement : choix gardés si la page revient de Google, sinon null.
export function takeGoogleReturn() {
  if (!INSTALLED_IOS) return null;
  try {
    const choices = JSON.parse(window.sessionStorage.getItem(RETURN_KEY));
    window.sessionStorage.removeItem(RETURN_KEY);
    return choices;
  } catch {
    return null;
  }
}
export const finishGoogleSignIn = () => getRedirectResult(auth, PopupResolver);
export const confirmWithGoogle = user => reauthenticateWithPopup(user, provider(), PopupResolver);
