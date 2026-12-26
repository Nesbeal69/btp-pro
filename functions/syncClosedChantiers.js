// Chantiers déjà archivés ou en lecture seule avant la fonction syncClosedChantier : recopie leur état sur les adhésions
// (projectLock.js), pour que storage.rules y refuse les photos. À lancer une fois. Simulation par défaut ; --apply écrit.
//   node syncClosedChantiers.js --project <id> [--apply]
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { syncClosedChantier } = require("./projectLock");

const index = process.argv.indexOf("--project");
const projectId = index >= 0 ? process.argv[index + 1] : "";
const apply = process.argv.includes("--apply");

async function main() {
  initializeApp({ projectId });
  const db = getFirestore();
  const closed = await db.collection("chantiers").where("status", "in", ["archived", "readonly"]).get();
  let updated = 0;
  if (apply) for (const document of closed.docs) updated += (await syncClosedChantier(db, document.id)).updated;
  console.info(JSON.stringify({ projectId, mode: apply ? "applied" : "dry-run", closedChantiers: closed.size, updated }));
}

if (!projectId || projectId.startsWith("--")) {
  console.error("Préciser --project <id du projet Firebase>.");
  process.exitCode = 1;
} else {
  main().catch(error => { console.error("Recopie interrompue :", error); process.exitCode = 1; });
}
