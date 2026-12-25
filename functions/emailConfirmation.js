// Confirmation de l'e-mail : demandée à qui crée des chantiers, jamais à qui en rejoint un.
//
// Sans elle, le créateur utilise son chantier, mais ne valide pas de membre et ne prend pas d'abonnement.
// Les comptes ouverts avant la mise en place gardent leur accès. Même date dans src/utils/emailConfirmation.js.
const { HttpsError } = require("firebase-functions/v2/https");

const REQUIRED_SINCE = Date.parse("2026-12-26T00:00:00Z");

const isCreator = user => ["creator", "enterprise"].includes(user?.accountTier) || user?.canCreateChantiers === true;

// Adresse non confirmée d'un compte récent. Aucune lecture Firestore ; le compte de connexion n'est relu que
// si le jeton ne porte pas la confirmation (date de création, et confirmation faite depuis l'émission du jeton).
async function emailUnconfirmed(auth, authAdmin) {
  if (!auth?.uid || auth.token?.email_verified === true) return false;
  const account = await authAdmin.getUser(auth.uid);
  return account.emailVerified !== true && Date.parse(account.metadata?.creationTime) >= REQUIRED_SINCE;
}

function requireConfirmedEmail(user, unconfirmed) {
  if (unconfirmed && isCreator(user)) {
    throw new HttpsError("failed-precondition", "Confirmez d'abord votre adresse e-mail.", { reason: "email-not-verified" });
  }
}

module.exports = { REQUIRED_SINCE, emailUnconfirmed, isCreator, requireConfirmedEmail };
