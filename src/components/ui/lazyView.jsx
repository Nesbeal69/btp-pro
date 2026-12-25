import React, { Suspense, useState } from 'react';

// Groupe d'écrans chargé par import(). Garde le module reçu : voir lazyView.
export function lazyModule(load) {
  let loaded = null;
  const request = () => load().then(module => { loaded = module; return module; });
  request.loaded = () => loaded;
  return request;
}

// Écran ou fenêtre chargé à la première utilisation. `request` : lazyModule ; `name` : export à afficher.
// Le composant obtenu s'utilise comme l'original : mêmes props, attente comprise.
// Module déjà reçu : affichage direct. React.lazy passerait par `fallback`, que React garde au moins 300 ms.
// Le choix est fait au montage et ne change plus, pour ne jamais perdre une saisie.
export function lazyView(request, name = 'default', fallback = null) {
  const View = React.lazy(() => request().then(module => ({ default: module[name] })));
  return function LazyView(props) {
    const [Ready] = useState(() => request.loaded()?.[name] || null);
    if (Ready) return <Ready {...props} />;
    return <Suspense fallback={fallback}><View {...props} /></Suspense>;
  };
}
