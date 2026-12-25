// Accès au module Réhab : droit « rehab » porté par le jeton du compte (plus d'identifiant écrit dans le code).
// Simulation par défaut. À appliquer AVANT de déployer les règles. Effet après reconnexion ou sous une heure.
//   node setRehabClaim.js --project <id> --uid <uid> [--remove] [--apply]
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

function nextClaims(current, { remove = false } = {}) {
  const { rehab: _rehab, ...others } = current || {};
  return remove ? others : { ...others, rehab: true };
}

const argument = name => {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : "";
  return value && !value.startsWith("--") ? value : "";
};

if (require.main === module) {
  const projectId = argument("--project");
  const uid = argument("--uid");
  const apply = process.argv.includes("--apply");
  (async () => {
    if (!projectId || !uid) throw new Error("Préciser --project <id> et --uid <uid>.");
    initializeApp({ projectId });
    const user = await getAuth().getUser(uid);
    const claims = nextClaims(user.customClaims, { remove: process.argv.includes("--remove") });
    if (apply) await getAuth().setCustomUserClaims(uid, claims);
    console.info(JSON.stringify({ projectId, mode: apply ? "applied" : "dry-run", rehab: claims.rehab === true }, null, 1));
  })().catch(error => {
    console.error("Droit Réhab non modifié :", error.message);
    process.exitCode = 1;
  });
}

module.exports = { nextClaims };
