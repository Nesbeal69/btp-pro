// Code d'accès d'un chantier : même format que la Cloud Function createChantier (functions/projectAdmin.js),
// « CHT- » suivi de 6 caractères sans 0/O ni 1/I pour éviter les confusions à la lecture.
// Les anciens codes « CH-… » restent valides : seul le format des nouveaux codes change.
export const CHANTIER_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CHANTIER_CODE_PATTERN = /^CHT-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

// Tirage sûr (crypto.getRandomValues) ; rejet des valeurs hors multiple de l'alphabet pour un tirage uniforme.
export function generateChantierCode(randomValues = buffer => globalThis.crypto.getRandomValues(buffer)) {
  const size = CHANTIER_CODE_ALPHABET.length;
  const limit = 256 - (256 % size);
  let suffix = '';
  while (suffix.length < 6) {
    for (const value of randomValues(new Uint8Array(12))) {
      if (value < limit && suffix.length < 6) suffix += CHANTIER_CODE_ALPHABET[value % size];
    }
  }
  return `CHT-${suffix}`;
}
