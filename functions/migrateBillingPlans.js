// Écrit billingPlan sur les chantiers qui n'en ont pas. Simulation par défaut. À lancer après auditBillingPlans.js et
// AVANT de déployer les règles et les fonctions du Lot 2, qui traitent un chantier sans formule comme Essentiel.
// Entreprise abonnée : sa formule. Autres chantiers : --default <essentiel|equipe|pro|entreprise>, à décider d'après l'audit.
//   node migrateBillingPlans.js --project <id> --default <formule> [--apply]
const { initializeApp } = require("firebase-admin/app");
const { FieldValue, getFirestore } = require("firebase-admin/firestore");
const { planId } = require("./billingPlans");
const { auditBillingPlans, readAuditData } = require("./auditBillingPlans");

async function migrateBillingPlans(db, { defaultPlan, apply = false } = {}) {
  const fallback = planId(defaultPlan);
  if (!fallback) throw new Error("Préciser --default <essentiel|equipe|pro|entreprise>.");
  const { details } = auditBillingPlans(await readAuditData(db));
  const report = { eligible: details.length, updated: 0, plans: {} };
  for (const { code, subscribedPlan } of details) {
    const plan = subscribedPlan || fallback;
    report.plans[plan] = (report.plans[plan] || 0) + 1;
    if (!apply) continue;
    // Relu dans la transaction : une formule posée entre-temps par Stripe n'est pas écrasée.
    report.updated += await db.runTransaction(async tx => {
      const ref = db.collection("chantiers").doc(code);
      const project = (await tx.get(ref)).data();
      if (!project || planId(project.billingPlan)) return 0;
      tx.update(ref, { billingPlan: plan, billingPlanUpdatedAt: FieldValue.serverTimestamp(), billingPlanUpdatedBy: "migration-lot2" });
      return 1;
    });
  }
  return report;
}

const argument = name => {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : "";
  return value && !value.startsWith("--") ? value : "";
};

if (require.main === module) {
  const projectId = argument("--project");
  const apply = process.argv.includes("--apply");
  (async () => {
    if (!projectId) throw new Error("Préciser --project <id du projet Firebase>.");
    initializeApp({ projectId });
    const report = await migrateBillingPlans(getFirestore(), { defaultPlan: argument("--default"), apply });
    console.info(JSON.stringify({ projectId, mode: apply ? "applied" : "dry-run", ...report }, null, 1));
  })().catch(error => {
    console.error("Migration des formules interrompue :", error.message);
    process.exitCode = 1;
  });
}

module.exports = { migrateBillingPlans };
