// Rattache les outils existants à l'entreprise de leur chantier (companyId), sans rien d'autre :
// emplacement (projectCode), affectation et historique inchangés. Idempotent : un outil déjà rattaché
// est ignoré ; relancer le script ne change rien.
//
// Simulation (par défaut, aucune écriture) :
//   node functions/migrateEquipmentCompany.js --project <id-projet-firebase>
// Application :
//   node functions/migrateEquipmentCompany.js --project <id-projet-firebase> --apply
// Option : --chantier <code> pour limiter à un chantier.
// Contre l'émulateur : FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 et --project demo-btp-pro-local.
const { initializeApp } = require("firebase-admin/app");
const { FieldPath, getFirestore } = require("firebase-admin/firestore");
const { equipmentCompanyUpdate } = require("./equipmentAdmin");

function argument(name) {
  const index = process.argv.indexOf(name);
  return index < 0 ? null : process.argv[index + 1];
}

// Parcourt les outils (par pages) et rattache ceux qui peuvent l'être. `apply` false : simulation.
async function migrateEquipmentCompany(db, { apply = false, chantier = null, pageSize = 250 } = {}) {
  const projects = new Map();
  const projectOf = async code => {
    if (!projects.has(code)) projects.set(code, code ? (await db.collection("chantiers").doc(code).get()).data() || null : null);
    return projects.get(code);
  };
  const report = { mode: apply ? "applied" : "dry-run", scanned: 0, alreadySet: 0, depot: 0, eligible: 0, updated: 0, withoutCompany: [] };
  let cursor = null;
  do {
    let page = db.collection("equipment");
    if (chantier) page = page.where("projectCode", "==", chantier);
    page = page.orderBy(FieldPath.documentId()).limit(pageSize);
    if (cursor) page = page.startAfter(cursor);
    const snapshot = await page.get();
    cursor = snapshot.docs.length === pageSize ? snapshot.docs.at(-1) : null;
    for (const document of snapshot.docs) {
      report.scanned += 1;
      const data = document.data();
      if (data.locationType === "depot") { report.depot += 1; continue; }
      if (String(data.companyId ?? "").trim()) { report.alreadySet += 1; continue; }
      const code = String(data.projectCode ?? "").trim();
      const update = equipmentCompanyUpdate(data, await projectOf(code));
      if (!update) { report.withoutCompany.push({ id: document.id, projectCode: code }); continue; }
      report.eligible += 1;
      if (!apply) continue;
      const changed = await db.runTransaction(async tx => {
        const current = (await tx.get(document.ref)).data();
        const next = current && current.projectCode === data.projectCode && equipmentCompanyUpdate(current, await projectOf(code));
        if (!next) return false;
        tx.update(document.ref, next);
        return true;
      });
      if (changed) report.updated += 1;
    }
  } while (cursor);
  return report;
}

async function main() {
  const projectId = argument("--project");
  const chantier = argument("--chantier");
  const apply = process.argv.includes("--apply");
  if (!projectId || projectId.startsWith("--")) throw new Error("Indiquez --project <id-projet-firebase>.");
  initializeApp({ projectId });
  const report = await migrateEquipmentCompany(getFirestore(), { apply, chantier: chantier ? chantier.toUpperCase() : null });
  console.info(JSON.stringify({ projectId, chantier: chantier || "tous", ...report }, null, 1));
}

if (require.main === module) {
  main().catch(error => {
    console.error("Migration de l'outillage (entreprise) en échec :", error);
    process.exitCode = 1;
  });
}

module.exports = { migrateEquipmentCompany };
