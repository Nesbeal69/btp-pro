// Droit « rehab » porté par le jeton du compte (functions/setRehabClaim.js), vérifié aussi par les règles.
export const isRehabEnabled = (claims?: Record<string, unknown> | null): boolean => claims?.rehab === true;
