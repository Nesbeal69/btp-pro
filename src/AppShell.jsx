import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebaseAuth';
import AppErrorBoundary, { AppFailure } from './components/AppErrorBoundary';
import AuthScreen from './components/AuthScreen';
import { openLegalDocument } from './components/legalDocuments';
import { lazyModule, lazyView } from './components/ui/lazyView';
import { useGuestState } from './hooks/useGuestState';
import { useTranslation } from './i18n/useTranslation';
import { HOME_PATH, LOGIN_PATH, expectedPath } from './utils/appRoute';
import { pushAppPath, replaceAppPath, startsOnVitrine, writeSignupStep } from './utils/browserState';
import { hasSessionTrace, shellView, waitForOtherTab } from './utils/shellStart';

// Vitrine : hors du chargement de /login, mais demandée dès l'ouverture quand c'est elle qui sera affichée.
const loadVitrine = lazyModule(() => import('./vitrine/Vitrine'));
const Vitrine = lazyView(loadVitrine, 'default', <div className="min-h-screen bg-slate-950" aria-busy="true" />);
if (typeof window !== 'undefined' && startsOnVitrine()) loadVitrine().catch(() => {});

const loadApp = lazyModule(() => import('./App'));
const readTrace = () => hasSessionTrace({ storage: () => window.localStorage, session: () => window.sessionStorage });

// Coque : écran de connexion et vitrine sans attendre l'application. Elle ne connecte, ne déconnecte et n'efface rien :
// tout passe par App.jsx, qui garde l'ordre purge → préparation du cache → connexion.
// - Repère de session sur l'appareil : application d'abord (elle purge si besoin), formulaire ensuite.
// - Sinon, dès qu'Auth confirme qu'il n'y a pas de session : formulaire, puis application en arrière-plan.
function Shell() {
  const { t } = useTranslation();
  const guest = useGuestState();
  const [trace] = useState(readTrace);
  const [account, setAccount] = useState(undefined);
  const [App, setApp] = useState(() => loadApp.loaded()?.default || null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState('');
  const [ready, setReady] = useState(false);
  const accountRef = useRef(undefined);
  const actionsRef = useRef(null);
  const readyRef = useRef(null);
  if (!readyRef.current) {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    readyRef.current = { promise, resolve };
  }

  // `quiet` : chargement d'avance. Un échec ne recharge pas la page (public/recovery.js) : la saisie serait perdue.
  const startApp = useCallback(async ({ quiet = false } = {}) => {
    if (quiet) window.btpPreloading = true;
    try {
      const module = await loadApp();
      await waitForOtherTab({ trace, hasTrace: readTrace, account: () => accountRef.current });
      setApp(() => module.default);
    } finally {
      if (quiet) window.btpPreloading = false;
    }
  }, [trace]);

  const handleStage = useCallback(next => {
    setStage(next);
    if (next !== 'loading') setReady(true);
  }, []);
  // Résolue une fois les actions de l'application à jour (posées dans la même image que son état).
  useLayoutEffect(() => { if (ready) readyRef.current.resolve(); }, [ready]);

  // Jusqu'à la première réponse de l'application : une connexion faite dans un autre onglet est vue ici aussi.
  useEffect(() => {
    if (ready) return undefined;
    const note = uid => { accountRef.current = uid; setAccount(uid); };
    return onAuthStateChanged(auth, user => note(user ? user.uid : null), error => {
      console.error('Session non vérifiée :', error);
      note(null);
    });
  }, [ready]);

  const view = shellView({ trace, account, stage, ready });
  const onLoginScreen = view === 'guest' && !guest.showVitrine;
  const appFirst = trace || Boolean(account);

  useEffect(() => {
    if (App || !appFirst) return;
    startApp().catch(error => {
      console.error("Application impossible à charger :", error);
      setFailed(true);
    });
  }, [App, appFirst, startApp]);

  // Formulaire affiché : l'application se charge derrière, une fois l'écran peint.
  useEffect(() => {
    if (App || !onLoginScreen) return undefined;
    const timer = setTimeout(() => {
      startApp({ quiet: true }).catch(error => console.warn('Application pas encore chargée :', error?.message));
    }, 50);
    return () => clearTimeout(timer);
  }, [App, onLoginScreen, startApp]);

  // Tant que l'application n'a pas répondu, la coque tient l'adresse à jour (App.jsx fait de même ensuite).
  const { showVitrine, authMode, signupStep } = guest;
  useEffect(() => {
    if (ready || view !== 'guest') return;
    replaceAppPath(expectedPath({ authenticated: false, showVitrine }));
    writeSignupStep(!showVitrine && authMode === 'register' ? signupStep : 0);
  }, [ready, view, showVitrine, authMode, signupStep]);

  // Envoi du formulaire : attend l'application si besoin, puis lui passe la main avec la saisie du moment.
  const send = name => async event => {
    event?.preventDefault?.();
    if (!ready) {
      guest.setAuthError('');
      if (name === 'handleRegister') guest.setSignupBusy(true);
      try {
        await startApp();
        await readyRef.current.promise;
      } catch (error) {
        console.error("Application impossible à charger :", error);
        guest.setAuthError('auth.errors.servicesUnavailable');
        return;
      } finally {
        if (name === 'handleRegister') guest.setSignupBusy(false);
      }
    }
    await actionsRef.current[name]({ preventDefault() {} });
  };

  const goToSignupStep = step => {
    guest.setAuthError('');
    guest.setSignupStep(step);
    writeSignupStep(step, { push: true });
  };
  // Retour : même effet que le bouton Précédent du navigateur, sauf si l'étape a été ouverte directement.
  const goBackInSignup = () => {
    if (window.history.state?.signupStep === signupStep) {
      window.history.back();
      return;
    }
    guest.setAuthError('');
    guest.setSignupStep(Math.max(signupStep - 1, 1));
  };

  if (failed && !App) return <AppFailure />;
  return (
    <>
      {App && <App guest={guest} onStage={handleStage} actionsRef={actionsRef} />}
      {view === 'loading' && <SessionLoading />}
      {view === 'guest' && showVitrine && (
        <Vitrine
          onOpenAuth={(mode, type) => {
            pushAppPath(LOGIN_PATH);
            guest.setAuthMode(mode);
            if (type === 'create' || type === 'join') guest.setSignup(current => ({ ...current, type }));
            guest.setSignupStep(1);
            guest.setAuthError('');
            guest.setShowVitrine(false);
          }}
        />
      )}
      {onLoginScreen && (
        <AuthScreen
          t={t}
          mode={authMode}
          onSelectMode={mode => {
            guest.setAuthMode(mode);
            guest.setAuthError('');
            if (mode === 'login') guest.setResetSent(false);
            else guest.setSignupStep(1);
          }}
          error={guest.authError ? t(guest.authError) : ''}
          resetSent={guest.resetSent}
          login={{
            email: guest.loginEmail,
            onEmail: guest.setLoginEmail,
            password: guest.loginPassword,
            onPassword: guest.setLoginPassword,
            showPassword: guest.showLoginPassword,
            onTogglePassword: () => guest.setShowLoginPassword(value => !value),
            stayConnected: guest.stayConnected,
            onStayConnected: guest.setStayConnected,
            onSubmit: send('handleLogin'),
            onForgot: send('handleForgotPassword'),
          }}
          register={{
            form: guest.signup,
            onChange: patch => { guest.setSignup(current => ({ ...current, ...patch })); guest.setAuthError(''); },
            step: signupStep,
            onStep: goToSignupStep,
            onBack: goBackInSignup,
            submitting: guest.signupBusy,
            showPassword: guest.showRegPassword,
            onTogglePassword: () => guest.setShowRegPassword(value => !value),
            onSubmit: send('handleRegister'),
          }}
          google={{ ready: ready && Boolean(App), onContinue: send('handleGoogle'), onCancel: send('handleGoogleCancel') }}
          onOpenLegal={openLegalDocument}
          onBackToLogin={() => { guest.setAuthMode('login'); guest.setAuthError(''); }}
          onOpenLanding={() => { pushAppPath(HOME_PATH); guest.setShowVitrine(true); }}
        />
      )}
    </>
  );
}

function SessionLoading() {
  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p className="text-xs text-slate-500 font-medium">Chargement de votre session BÂTIR+ PRO...</p>
      </div>
    </div>
  );
}

export default function AppShell() {
  return (
    <AppErrorBoundary>
      <Shell />
    </AppErrorBoundary>
  );
}
