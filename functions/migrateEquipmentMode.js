// Mode de gestion de l'outillage par entreprise (companies/{id}.equipmentMode), sans attendre le premier accès :
//   - entreprise sans mode mais déjà équipée → « project » (même règle que getEquipmentSetup) ;
//   - entreprise sans mode ni outil → laissée à l'onboarding (aucune écriture) ;
//   - entreprise en mode « assignee » → cohérence des outils détenus : équipe et chantier de l'équipe
//     (teamId, teamProjectCode) recopiés depuis l'adhésion du détenteur sur le chantier de l'outil ; adhésion
//     close : équipe retirée, détenteur conservé (restitution à confirmer).
// Idempotent : relancer le script ne change rien.
//
// Simulation (par défaut, aucune écriture) :
//   node functions/migrateEquipmentMode.js --project <id-projet-firebase>
// Application :
//   node functions/migrateEquipmentMode.js --project <id-projet-firebase> --apply
// Option : --company <companyId> pour limiter à une entreprise.
// Contre l'émulateur : FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 et --project demo-btp-pro-local.
const { initializeApp } = require("firebase-admin/app");
const { FieldValue, getFirestore } = require("firebase-admin/firestore");
const { EQUIPMENT_MODES, companyHasEquipment } = require("./equipmentMode");

const clean = value => String(value ?? "").trim();

function argument(name) {
  const index = process.argv.indexOf(name);
  return index < 0 ? null : process.argv[index + 1];
}

// Équipe attendue d'un outil détenu, d'après l'adhésion du détenteur sur le chantier de l'outil.
async function expectedHolderTeam(db, tool, memberships) {
  const holder = clean(tool.assignedUid);
  const code = clean(tool.projectCode);
  if (!holder || !code || tool.locationType === "depot") return null;
  const key = `${holder}_${code}`;
  if (!memberships.has(key)) memberships.set(key, (await db.collection("chantier_members").doc(key).get()).data() || null);
  const membership = memberships.get(key);
  const approved = membership?.status === "approved" && clean(membership.userUid) === holder;
  return approved ? { teamId: clean(membership.teamId) || null, teamProjectCode: code } : { teamId: null, teamProjectCode: null };
}

async function migrateEquipmentMode(db, { apply = false, company = null, now = () => new Date() } = {}) {
  const report = {
    mode: apply ? "applied" : "dry-run", companies: 0, alreadySet: 0, setProject: [], pendingOnboarding: [],
    assigneeToolsChecked: 0, assigneeToolsFixed: 0,
  };
  const snapshots = company
    ? [await db.collection("companies").doc(company).get()].filter(snap => snap.exists)
    : (await db.collection("companies").get()).docs;
  const memberships = new Map();
  for (const snap of snapshots) {
    report.companies += 1;
    const companyId = snap.id;
    const current = snap.data()?.equipmentMode;
    if (EQUIPMENT_MODES.includes(current)) {
      report.alreadySet += 1;
      if (current !== "assignee") continue;
      const tools = await db.collection("equipment").where("companyId", "==", companyId).get();
      for (const doc of tools.docs) {
        const tool = doc.data();
        const expected = await expectedHolderTeam(db, tool, memberships);
        if (!expected) continue;
        report.assigneeToolsChecked += 1;
        const teamProjectCode = clean(tool.teamProjectCode) || null;
        if ((clean(tool.teamId) || null) === expected.teamId && teamProjectCode === expected.teamProjectCode) continue;
        report.assigneeToolsFixed += 1;
        if (apply) {
          await doc.ref.update({
            teamId: expected.teamId,
            teamProjectCode: expected.teamProjectCode || FieldValue.delete(),
          });
        }
      }
      continue;
    }
    if (!(await companyHasEquipment(db, companyId))) {
      report.pendingOnboarding.push(companyId);
      continue;
    }
    report.setProject.push(companyId);
    if (!apply) continue;
    await db.runTransaction(async tx => {
      const fresh = (await tx.get(snap.ref)).data();
      if (EQUIPMENT_MODES.includes(fresh?.equipmentMode)) return;
      const at = now().toISOString();
      tx.update(snap.ref, {
        equipmentMode: "project", equipmentModeSource: "existing-equipment", equipmentOnboardingCompletedAt: at,
        equipmentModeChangedAt: at, equipmentModeChangedBy: "migration",
      });
    });
  }
  return report;
}

async function main() {
  const projectId = argument("--project");
  const company = argument("--company");
  const apply = process.argv.includes("--apply");
  if (!projectId || projectId.startsWith("--")) throw new Error("Indiquez --project <id-projet-firebase>.");
  initializeApp({ projectId });
  const report = await migrateEquipmentMode(getFirestore(), { apply, company: company && !company.startsWith("--") ? company : null });
  console.info(JSON.stringify({ projectId, company: company || "toutes", ...report }, null, 1));
}

if (require.main === module) {
  main().catch(error => {
    console.error("Migration du mode d'outillage en échec :", error);
    process.exitCode = 1;
  });
}

module.exports = { migrateEquipmentMode };
