// Connexion avec Google : fournisseur, fenêtre Google et lecture du compte. Chargé avec l'application, jamais par la coque.
import { GoogleAuthProvider, browserPopupRedirectResolver, reauthenticateWithPopup, signInWithPopup } from 'firebase/auth';
import { auth } from '../firebaseAuth';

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

export const openGoogleSignIn = () => signInWithPopup(auth, provider(), PopupResolver);
export const confirmWithGoogle = user => reauthenticateWithPopup(user, provider(), PopupResolver);
