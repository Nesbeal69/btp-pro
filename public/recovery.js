// Page blanche après une mise en ligne : si un fichier de l'ancienne ou de la nouvelle version manque, la page se
// recharge une seule fois. Chargé avant l'application, sans dépendance ; doit rester en JavaScript simple.
(function () {
  var KEY = 'btp:recovery-reload';
  var WINDOW_MS = 5 * 60 * 1000;

  function alreadyReloaded() {
    try {
      return Date.now() - Number(window.sessionStorage.getItem(KEY) || 0) < WINDOW_MS;
    } catch (error) { return true; }
  }

  function reloadOnce(delay) {
    // Une fenêtre de saisie est ouverte : ne jamais perdre ce qui est écrit.
    if (alreadyReloaded() || document.querySelector('[role="dialog"], [aria-modal="true"]')) return false;
    try { window.sessionStorage.setItem(KEY, String(Date.now())); } catch (error) { return false; }
    window.setTimeout(function () { window.location.reload(); }, delay);
    return true;
  }

  // Session probable (mêmes repères que src/utils/shellStart.js) : l'application se télécharge en même temps que la coque.
  // Simple avance : un échec ici est sans effet, la coque refera la demande.
  try {
    var app = document.querySelector('meta[name="btp-app"]');
    if (app && (window.localStorage.getItem('btp:local-data') || window.sessionStorage.getItem('btp:session-only') === 'true')) {
      app.content.split(' ').forEach(function (file) {
        var link = document.createElement('link');
        link.rel = 'modulepreload';
        link.crossOrigin = '';
        link.href = file;
        document.head.appendChild(link);
      });
    }
  } catch (error) { /* stockage indisponible : la coque suffit */ }

  // Fichier principal absent : rien ne s'affiche. Court délai, le temps que la publication se termine.
  window.addEventListener('error', function (event) {
    var target = event.target;
    var file = target && (target.tagName === 'SCRIPT' ? target.src : target.tagName === 'LINK' && target.rel === 'stylesheet' ? target.href : '');
    if (file && file.indexOf(window.location.origin + '/assets/') === 0 && !document.getElementById('root').hasChildNodes()) reloadOnce(2500);
  }, true);

  // Écran chargé à la demande (onglet) introuvable : l'ancienne version n'est plus en ligne.
  // Pas de recharge pour un chargement d'avance (src/privateViews.jsx) ni hors connexion : la page serait perdue.
  window.addEventListener('vite:preloadError', function () {
    if (window.btpPreloading || (window.navigator && window.navigator.onLine === false)) return;
    reloadOnce(0);
  });
})();
