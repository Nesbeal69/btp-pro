export const LEGAL_TABS = ['mentions', 'privacy', 'cgu'];
export const OPEN_LEGAL_EVENT = 'batirplus:open-legal';

// Ouvre la fenêtre légale (onglet 'mentions', 'privacy' ou 'cgu') depuis n'importe quel écran
// qui affiche le pied de page légal, par exemple le formulaire d'inscription.
export function openLegalDocument(tab) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_LEGAL_EVENT, { detail: tab }));
}
