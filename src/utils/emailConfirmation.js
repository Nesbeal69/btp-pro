// Confirmation de l'e-mail : demandée à qui crée des chantiers, jamais à qui en rejoint un.
// Le serveur décide (functions/emailConfirmation.js, même date) ; ici, seul le bandeau en dépend.
export const REQUIRED_SINCE = Date.parse('2026-12-26T00:00:00Z');

export function needsEmailConfirmation(authUser, profile) {
  if (!authUser || !profile || authUser.emailVerified) return false;
  const creator = ['creator', 'enterprise'].includes(profile.accountTier) || profile.canCreateChantiers === true;
  return creator && Date.parse(authUser.metadata?.creationTime) >= REQUIRED_SINCE;
}
