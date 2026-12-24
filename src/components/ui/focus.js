// Contour de focus clavier commun à tous les contrôles.
export const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
// Bouton d'une barre d'outils ou d'un en-tête : 44 px au doigt, 36 px dès la tablette.
const SIZE = 'inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap px-3.5 text-sm font-semibold transition-colors md:min-h-9 md:text-[13px]';
export const PRIMARY_BUTTON = `app-cta ${SIZE} ${FOCUS}`;
export const SECONDARY_BUTTON = `app-key ${SIZE} ${FOCUS}`;
// Annuler, fermer : blanc à contour bleu.
export const CANCEL_BUTTON = `app-cancel ${SIZE} ${FOCUS}`;
// Refuser, supprimer : rouge, jamais bleu.
export const DANGER_BUTTON = `app-danger ${SIZE} ${FOCUS}`;
