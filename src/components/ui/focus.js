// Contour de focus clavier commun à tous les contrôles.
export const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
// Bouton d'une barre d'outils ou d'un en-tête : 44 px au doigt, 36 px dès la tablette.
const SIZE = 'inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap px-3.5 text-sm font-semibold transition-colors md:min-h-9';
export const PRIMARY_BUTTON = `app-cta ${SIZE} ${FOCUS}`;
// Bleu plein ; blanc à contour bleu dans une ligne, une carte ou un panneau (règle de src/index.css).
export const SECONDARY_BUTTON = `app-key ${SIZE} md:text-[13px] ${FOCUS}`;
// Annuler, fermer : blanc à contour bleu.
export const CANCEL_BUTTON = `app-cancel ${SIZE} md:text-[13px] ${FOCUS}`;
// Refuser, supprimer, signaler un retard : rouge sur blanc, jamais bleu.
export const DANGER_BUTTON = `app-danger ${SIZE} md:text-[13px] ${FOCUS}`;
