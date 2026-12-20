// Données fictives pour tester en local contre les émulateurs (npm run emulators, puis npm run emulators:seed).
// Refuse de s'exécuter ailleurs : projet « demo-… » et hôtes d'émulateur forcés, jamais la production.
// Comptes : mot de passe commun DEMO_PASSWORD ; tout est effacé en arrêtant les émulateurs.
const path = require("node:path");

const PROJECT_ID = "demo-btp-pro-local";
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.METADATA_SERVER_DETECTION = "none";
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;

const modules = path.join(__dirname, "..", "functions", "node_modules");
const { initializeApp } = require(path.join(modules, "firebase-admin", "lib", "app"));
const { getAuth } = require(path.join(modules, "firebase-admin", "lib", "auth"));
const { getFirestore } = require(path.join(modules, "firebase-admin", "lib", "firestore"));

const DEMO_PASSWORD = "Demo-1234!";
const A = "CHT-DEMOA1"; // Essentiel : places et plafond de missions
const B = "CHT-DEMOB2"; // Pro : cible des ajouts / transferts
const C = "CHT-AUTRE3"; // chantier d'une autre entreprise fictive
const COMPANY = "co-demo";
const now = new Date().toISOString();
const inMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

const FULL_ACCESS = {
  canViewPlanning: true, canViewRequests: true, canViewReclamations: true, canViewWorkers: true,
  canViewTools: true, canViewPointage: true, canAddReclamation: true, canAddRequest: true,
  notifTabs: { planning: true, requests: true, reclamations: true, workers: true, tools: true, pointage: true },
};

const accounts = [
  { uid: "demo-admin", email: "admin@demo.test", firstName: "Admin", name: "Démo", admin: true },
  { uid: "demo-sal1", email: "salarie1@demo.test", firstName: "Salarié", name: "Un", on: [[A, "permanent"]] },
  { uid: "demo-sal2", email: "salarie2@demo.test", firstName: "Salarié", name: "Deux", on: [[A, "permanent"]] },
  { uid: "demo-sal3", email: "salarie3@demo.test", firstName: "Salarié", name: "Trois", on: [[A, "permanent"]] },
  { uid: "demo-sal4", email: "salarie4@demo.test", firstName: "Salarié", name: "Quatre", on: [[A, "permanent"]] },
  { uid: "demo-int1", email: "interim1@demo.test", firstName: "Intérim", name: "Un", on: [[A, "interim"]] },
  { uid: "demo-int2", email: "interim2@demo.test", firstName: "Intérim", name: "Deux", on: [[A, "interim"]] },
  // Compte déjà validé ailleurs (autre entreprise) : rejoint A par code → demande en attente.
  { uid: "demo-ext1", email: "externe1@demo.test", firstName: "Externe", name: "Un", on: [[C, "permanent"]] },
];

async function main() {
  initializeApp({ projectId: PROJECT_ID });
  const auth = getAuth();
  const db = getFirestore();
  const batch = db.batch();

  for (const account of accounts) {
    await auth.deleteUser(account.uid).catch(() => {});
    await auth.createUser({ uid: account.uid, email: account.email, password: DEMO_PASSWORD, emailVerified: true });
    const home = account.admin ? A : account.on[0][0];
    batch.set(db.doc(`users/${account.uid}`), {
      uid: account.uid, firstName: account.firstName, name: account.name, email: account.email,
      status: "approved", projectCode: home, activeChantierCode: home, joinedAt: now.slice(0, 10), restModeEnabled: true,
      ...FULL_ACCESS,
      ...(account.admin
        ? { role: "Admin", team: "Direction", accountTier: "creator", canCreateChantiers: true, companyId: COMPANY, companyRole: "company_admin", onboarding: { status: "completed", path: "company" } }
        : { role: "Compagnon", team: "Ouvriers", accountTier: "member", canCreateChantiers: false, canAddRequest: false }),
    });
    batch.set(db.doc(`userPrivateEmails/${account.uid}`), { email: account.email });
    const memberships = account.admin ? [[A, "admin"], [B, "admin"]] : account.on;
    for (const [code, type] of memberships) {
      batch.set(db.doc(`chantier_members/${account.uid}_${code}`), {
        userUid: account.uid, userIdNum: "", userName: `${account.firstName} ${account.name}`,
        firstName: account.firstName, name: account.name, projectCode: code, status: "approved",
        approvedAt: now, requestedAt: now, joinedAt: now, specialty: "intervenant",
        ...(type === "admin"
          ? { chantierRole: "admin", terrainRole: "chef_equipe" }
          : {
            chantierRole: "member", terrainRole: "compagnon", teamId: null, canManageEquipment: false,
            canDispatchReclamations: false, allowedTeamIds: [], approvedBy: "demo-admin",
            // Salarié : un compte « ancien » sans type (rétrocompatibilité) ; intérim : mission bornée.
            ...(type === "interim" ? { assignmentType: "interim", assignmentStatus: "active", startAt: now.slice(0, 10), endAt: inMonth } : {}),
          }),
      });
    }
  }

  batch.set(db.doc(`companies/${COMPANY}`), {
    name: "Entreprise Démo", legalName: "Entreprise Démo", scope: "company", ownerUid: "demo-admin", adminUids: [], createdAt: now,
  });
  for (const [code, name, plan] of [[A, "Chantier Démo A (Essentiel)", "essentiel"], [B, "Chantier Démo B (Pro)", "pro"]]) {
    batch.set(db.doc(`chantiers/${code}`), {
      code, name, city: "Ville Démo", createdBy: "demo-admin", createdByUid: "demo-admin", createdAt: now, status: "active",
      billingPlan: plan, billingCompanyId: COMPANY, mode: "company", companyId: COMPANY,
    });
  }
  batch.set(db.doc(`chantiers/${C}`), {
    code: C, name: "Chantier d'une autre entreprise", createdBy: "demo-autre", createdByUid: "demo-autre", createdAt: now,
    status: "active", billingPlan: "essentiel",
  });
  // Rejouer le seed remet le parcours à zéro (demandes et vivier).
  for (const code of [A, B]) batch.delete(db.doc(`chantier_members/demo-ext1_${code}`));
  await batch.commit();
  console.log(`Émulateurs alimentés (${PROJECT_ID}). Mot de passe des comptes : ${DEMO_PASSWORD}`);
  for (const account of accounts) console.log(`  ${account.email}`);
  console.log(`  Chantiers : ${A} (Essentiel), ${B} (Pro), ${C} (autre entreprise)`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
