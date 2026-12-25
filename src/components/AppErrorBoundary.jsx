import React from 'react';
import { reportClientError } from '../utils/clientReport';

// Écran d'échec : erreur de rendu, ou application impossible à télécharger (AppShell.jsx).
export function AppFailure() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-white">
      <section role="alert" className="max-w-lg rounded-2xl border border-red-400/30 bg-slate-900 p-6 text-center shadow-xl">
        <h1 className="text-lg font-bold">L'interface n'a pas pu s'afficher</h1>
        <p className="mt-2 text-sm text-slate-300">
          Une erreur est survenue. Rechargez la page ou réessayez plus tard.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500"
        >
          Recharger la page
        </button>
      </section>
    </main>
  );
}

export default class AppErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("Erreur de rendu de l'application :", error, info);
    reportClientError(error, 'render');
  }

  render() {
    if (this.state.hasError) {
      return <AppFailure />;
    }
    return this.props.children;
  }
}
