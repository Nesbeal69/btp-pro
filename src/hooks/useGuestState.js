import { useEffect, useRef, useState } from 'react';
import { isLoginPath, showVitrineForPath } from '../utils/appRoute';
import { SHOW_LANDING_PAGE, currentPathname, startsOnVitrine } from '../utils/browserState';
import { EMPTY_SIGNUP, reachableSignupStep, signupStepFromSearch } from '../utils/signupWizard';

// Écran et saisie d'un visiteur (vitrine, connexion, inscription). Tenus par la coque : rien n'est perdu quand
// l'application arrive. App.jsx les lit et les modifie comme son propre état.
export function useGuestState() {
  const [showVitrine, setShowVitrine] = useState(startsOnVitrine);
  const [authMode, setAuthMode] = useState(() => (
    typeof window !== 'undefined' && isLoginPath(currentPathname()) && signupStepFromSearch(window.location.search) ? 'register' : 'login'
  ));
  // Clé de traduction, traduite à l'affichage (la langue peut changer).
  const [authError, setAuthError] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [stayConnected, setStayConnected] = useState(true);
  const [resetSent, setResetSent] = useState(false);
  // Inscription guidée : réponses et étape gardées ici, pour l'envoi, l'URL et le retour sur l'étape à corriger.
  const [signup, setSignup] = useState(EMPTY_SIGNUP);
  const [signupStep, setSignupStep] = useState(1);
  const [signupBusy, setSignupBusy] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const signupBusyRef = useRef(false);
  const signupRef = useRef(signup);
  useEffect(() => { signupRef.current = signup; }, [signup]);

  // Boutons Précédent / Suivant : l'URL décide de l'écran, sans redirection automatique.
  useEffect(() => {
    const handlePopState = () => {
      setShowVitrine(showVitrineForPath(currentPathname(), SHOW_LANDING_PAGE));
      if (!isLoginPath(currentPathname()) || signupBusyRef.current) return;
      const step = signupStepFromSearch(window.location.search);
      setAuthError('');
      setAuthMode(step ? 'register' : 'login');
      if (step) setSignupStep(reachableSignupStep(step, signupRef.current));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return {
    showVitrine, setShowVitrine, authMode, setAuthMode, authError, setAuthError,
    loginEmail, setLoginEmail, loginPassword, setLoginPassword, showLoginPassword, setShowLoginPassword,
    stayConnected, setStayConnected, resetSent, setResetSent,
    signup, setSignup, signupStep, setSignupStep, signupBusy, setSignupBusy, signupBusyRef,
    showRegPassword, setShowRegPassword,
  };
}
