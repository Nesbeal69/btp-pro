// Une seule définition de « urgent » pour l'accueil, les réclamations et les demandes : Urgent ou Critique.
export const URGENT_LEVELS = Object.freeze(['Critique', 'Urgent']);
export const isUrgent = item => URGENT_LEVELS.includes(item?.urgency);
