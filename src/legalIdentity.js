// Identité légale affichée dans les mentions légales. À compléter dès la réception du SIRET :
// `owner` = prénom et nom de l'exploitant suivis de « EI » (mention obligatoire), `siret` = 14 chiffres.
// Champ vide : le repère ci-dessous est affiché, et le SIRET est annoncé « en cours d'attribution ».
export const OWNER_PLACEHOLDER = '[NOM_PRENOM_EI]';
export const LEGAL_IDENTITY = Object.freeze({
  status: 'entrepreneur individuel (micro-entreprise)',
  owner: '',
  siret: '',
});
