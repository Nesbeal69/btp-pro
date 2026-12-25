// Envoi des erreurs du navigateur au serveur (functions/clientReports.js), qui masque les données personnelles.
// Production seulement ; 5 rapports au plus par ouverture de page, jamais deux fois la même erreur.
const ENDPOINT = '/api/client-report';
const MAX_REPORTS = 5;
// Bruit sans panne : redimensionnement, coupure réseau, extensions du navigateur.
const IGNORED = /ResizeObserver loop|^Script error\.?$|Failed to fetch|NetworkError|Load failed|client is offline|AbortError|-extension:\/\//i;

export function createReporter({ send, page = () => '', build = '', browser = '' }) {
  const seen = new Set();
  return (error, kind = 'error') => {
    const message = String(error?.message || error || '').slice(0, 500);
    const stack = String(error?.stack || '').slice(0, 3000);
    if (!message || IGNORED.test(message) || IGNORED.test(stack)) return false;
    const key = `${kind}:${message}`;
    if (seen.has(key) || seen.size >= MAX_REPORTS) return false;
    seen.add(key);
    // Un rapport perdu ne doit jamais gêner l'utilisateur.
    try { send({ message, stack, kind, page: page(), build, browser }); } catch { /* rien à faire */ }
    return true;
  };
}

const enabled = typeof window !== 'undefined' && /(^|\.)batirpluspro\.com$/.test(window.location.hostname);
const reporter = enabled ? createReporter({
  send: report => {
    fetch(ENDPOINT, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report), keepalive: true, credentials: 'omit',
    }).catch(() => {});
  },
  // Chemin seul : jamais les paramètres (code chantier).
  page: () => window.location.pathname,
  build: (document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src') || '').split('/').pop(),
  browser: navigator.userAgent,
}) : () => false;

export const reportClientError = (error, kind) => reporter(error, kind);

export function startClientReports() {
  if (!enabled) return;
  window.addEventListener('error', event => { if (event.error) reporter(event.error, 'error'); });
  window.addEventListener('unhandledrejection', event => reporter(event.reason, 'promise'));
}
