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
const D = "CHT-DEMOD4"; // 2e chantier du conducteur et du gestionnaire outillage (hors décompte de A)
const TEAM1 = "demo-team-1";
const TEAM2 = "demo-team-2";
const COMPANY = "co-demo";
// Entreprise fictive sans outil : onboarding du mode de gestion de l'outillage (tools.mode).
const E = "CHT-NEUVE5";
const NEW_COMPANY = "co-neuve";
// Entreprise fictive en mode « par personne » (outillage qui suit le compagnon) : vue entreprise de l'onglet.
const F = "CHT-PERSO6";
const PERSO_COMPANY = "co-perso";
const PERSO_TEAM = "perso-team-1";
const now = new Date().toISOString();
const inMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

const FULL_ACCESS = {
  canViewPlanning: true, canViewRequests: true, canViewReclamations: true, canViewWorkers: true,
  canViewTools: true, canViewPointage: true, canAddReclamation: true, canAddRequest: true,
  notifTabs: { planning: true, requests: true, reclamations: true, workers: true, tools: true, pointage: true },
};

const accounts = [
  { uid: "demo-admin", email: "admin@demo.test", firstName: "Admin", name: "Démo", admin: true },
  { uid: "demo-perso", email: "perso@demo.test", firstName: "Admin", name: "Par personne", admin: true, company: PERSO_COMPANY, adminOn: [F] },
  { uid: "demo-parc", email: "parc@demo.test", firstName: "Gestionnaire", name: "Parc", on: [[F, "permanent"]] },
  { uid: "demo-chefp", email: "chefperso@demo.test", firstName: "Chef", name: "Par personne", on: [[F, "permanent", { terrainRole: "chef_equipe", teamId: PERSO_TEAM }]] },
  { uid: "demo-porteur", email: "porteur@demo.test", firstName: "Compagnon", name: "Porteur", on: [[F, "permanent", { teamId: PERSO_TEAM }]] },
  { uid: "demo-intp", email: "interimperso@demo.test", firstName: "Intérim", name: "Par personne", on: [[F, "interim"]] },
  { uid: "demo-neuve", email: "neuve@demo.test", firstName: "Admin", name: "Entreprise neuve", admin: true, company: NEW_COMPANY, adminOn: [E] },
  { uid: "demo-sal1", email: "salarie1@demo.test", firstName: "Salarié", name: "Un", on: [[A, "permanent"]] },
  { uid: "demo-sal2", email: "salarie2@demo.test", firstName: "Salarié", name: "Deux", on: [[A, "permanent"]] },
  { uid: "demo-sal3", email: "salarie3@demo.test", firstName: "Salarié", name: "Trois", on: [[A, "permanent"]] },
  { uid: "demo-sal4", email: "salarie4@demo.test", firstName: "Salarié", name: "Quatre", on: [[A, "permanent"]] },
  { uid: "demo-int1", email: "interim1@demo.test", firstName: "Intérim", name: "Un", on: [[A, "interim"]] },
  { uid: "demo-int2", email: "interim2@demo.test", firstName: "Intérim", name: "Deux", on: [[A, "interim"]] },
  // Compte déjà validé ailleurs (autre entreprise) : rejoint A par code → demande en attente.
  { uid: "demo-ext1", email: "externe1@demo.test", firstName: "Externe", name: "Un", on: [[C, "permanent"]] },
  // Outillage cloisonné (chantier B, équipes 1 et 2) ; conducteur et gestionnaire sur A et B.
  { uid: "demo-chef", email: "chef@demo.test", firstName: "Chef", name: "Équipe", on: [[B, "permanent", { terrainRole: "chef_equipe", teamId: TEAM1, canDispatchReclamations: true }]] },
  { uid: "demo-comp", email: "compagnon@demo.test", firstName: "Compagnon", name: "Équipe", on: [[B, "permanent", { teamId: TEAM1 }]] },
  { uid: "demo-hors", email: "horsequipe@demo.test", firstName: "Compagnon", name: "Autre équipe", on: [[B, "permanent", { teamId: TEAM2 }]] },
  { uid: "demo-cond", email: "conducteur@demo.test", firstName: "Conducteur", name: "Travaux", on: [[D, "permanent", { terrainRole: "direction_chantier" }], [B, "permanent", { terrainRole: "direction_chantier" }]] },
  { uid: "demo-gest", email: "outillage@demo.test", firstName: "Gestionnaire", name: "Outillage", on: [[D, "permanent", { canManageEquipment: true }], [B, "permanent", { canManageEquipment: true }]] },
  { uid: "demo-wait", email: "attente@demo.test", firstName: "Compte", name: "En attente", on: [[B, "permanent", { status: "pending" }]] },
];

const TOOLS = [
  ["demo-tool-comp", B, "Perforateur", { teamId: TEAM1, assignedUid: "demo-comp", assignedTo: "Compagnon Équipe" }],
  ["demo-tool-team1", B, "Scie sauteuse", { teamId: TEAM1, assignedTo: "Équipe 1" }],
  ["demo-tool-team2", B, "Meuleuse", { teamId: TEAM2, assignedUid: "demo-hors", assignedTo: "Compagnon Autre équipe" }],
  ["demo-tool-free", B, "Laser", {}],
  ["demo-tool-a", A, "Visseuse", {}],
  ["demo-tool-d", D, "Carotteuse", {}],
  // Outil « ancien » sans companyId : lisible par son chantier, complété par la migration.
  ["demo-tool-legacy", A, "Niveau", { legacy: true }],
  ["demo-tool-depot", `DEPOT-${COMPANY}`, "Groupe électrogène", { locationType: "depot" }],
];

async function main() {
  initializeApp({ projectId: PROJECT_ID });
  const auth = getAuth();
  const db = getFirestore();
  const batch = db.batch();

  for (const account of accounts) {
    await auth.deleteUser(account.uid).catch(() => {});
    await auth.createUser({ uid: account.uid, email: account.email, password: DEMO_PASSWORD, emailVerified: true });
    const adminOn = account.adminOn || [A, B, D];
    const home = account.admin ? adminOn[0] : account.on[0][0];
    batch.set(db.doc(`users/${account.uid}`), {
      uid: account.uid, firstName: account.firstName, name: account.name, email: account.email,
      status: "approved", projectCode: home, activeChantierCode: home, joinedAt: now.slice(0, 10), restModeEnabled: true,
      ...FULL_ACCESS,
      ...(account.admin
        ? { role: "Admin", team: "Direction", accountTier: "creator", canCreateChantiers: true, companyId: account.company || COMPANY, companyRole: "company_admin", onboarding: { status: "completed", path: "company" } }
        : { role: "Compagnon", team: "Ouvriers", accountTier: "member", canCreateChantiers: false, canAddRequest: false }),
    });
    batch.set(db.doc(`userPrivateEmails/${account.uid}`), { email: account.email });
    const memberships = account.admin ? adminOn.map(code => [code, "admin"]) : account.on;
    for (const [code, type, extra = {}] of memberships) {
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
            ...extra,
          }),
      });
    }
  }

  batch.set(db.doc(`companies/${COMPANY}`), {
    name: "Entreprise Démo", legalName: "Entreprise Démo", scope: "company", ownerUid: "demo-admin", adminUids: [], createdAt: now,
  });
  for (const [code, name, plan] of [[A, "Chantier Démo A (Essentiel)", "essentiel"], [B, "Chantier Démo B (Pro)", "pro"], [D, "Chantier Démo D (Pro)", "pro"]]) {
    batch.set(db.doc(`chantiers/${code}`), {
      code, name, city: "Ville Démo", createdBy: "demo-admin", createdByUid: "demo-admin", createdAt: now, status: "active",
      billingPlan: plan, billingCompanyId: COMPANY, mode: "company", companyId: COMPANY,
    });
  }
  batch.set(db.doc(`companies/${NEW_COMPANY}`), {
    name: "Entreprise Neuve", legalName: "Entreprise Neuve", scope: "company", ownerUid: "demo-neuve", adminUids: [], createdAt: now,
  });
  batch.set(db.doc(`chantiers/${E}`), {
    code: E, name: "Chantier Neuf E (sans outil)", city: "Ville Démo", createdBy: "demo-neuve", createdByUid: "demo-neuve", createdAt: now,
    status: "active", billingPlan: "pro", billingCompanyId: NEW_COMPANY, mode: "company", companyId: NEW_COMPANY,
  });
  batch.set(db.doc(`companies/${PERSO_COMPANY}`), {
    name: "Entreprise Par personne", legalName: "Entreprise Par personne", scope: "company", ownerUid: "demo-perso", adminUids: [],
    createdAt: now, equipmentMode: "assignee", equipmentModeSource: "admin", equipmentOnboardingCompletedAt: now,
    equipmentManagerUids: ["demo-parc"],
  });
  batch.set(db.doc(`chantiers/${F}`), {
    code: F, name: "Chantier F (outillage par personne)", city: "Ville Démo", createdBy: "demo-perso", createdByUid: "demo-perso",
    createdAt: now, status: "active", billingPlan: "pro", billingCompanyId: PERSO_COMPANY, mode: "company", companyId: PERSO_COMPANY,
  });
  batch.set(db.doc(`chantier_teams/${PERSO_TEAM}`), { projectCode: F, name: "Équipe F", createdByUid: "demo-perso", status: "active", createdAt: now, updatedAt: now });
  for (const [id, name, fields] of [
    ["perso-tool-held", "Perforateur", { projectCode: F, assignedUid: "demo-porteur", assignedTo: "Compagnon Porteur", teamId: PERSO_TEAM, teamProjectCode: F, status: "Attribué" }],
    ["perso-tool-depot", "Meuleuse", { projectCode: `DEPOT-${PERSO_COMPANY}`, locationType: "depot", assignedUid: null, assignedTo: "Dépôt Central", teamId: null, status: "Disponible" }],
  ]) {
    batch.set(db.doc(`equipment/${id}`), {
      id: id.toUpperCase(), name, brand: "Démo", category: "Électroportatif", condition: "Bon", notes: [], companyId: PERSO_COMPANY,
      createdAt: now, updatedAt: now, ...fields,
    });
  }
  batch.set(db.doc(`chantiers/${C}`), {
    code: C, name: "Chantier d'une autre entreprise", createdBy: "demo-autre", createdByUid: "demo-autre", createdAt: now,
    status: "active", billingPlan: "essentiel",
  });
  for (const [teamId, name] of [[TEAM1, "Équipe 1"], [TEAM2, "Équipe 2"]]) {
    batch.set(db.doc(`chantier_teams/${teamId}`), { projectCode: B, name, createdByUid: "demo-admin", status: "active", createdAt: now, updatedAt: now });
  }
  for (const [id, projectCode, name, { legacy, ...fields }] of TOOLS) {
    batch.set(db.doc(`equipment/${id}`), {
      id: id.replace("demo-tool-", "OUT-").toUpperCase(), name, brand: "Démo", category: "Électroportatif", projectCode,
      status: "Disponible", condition: "Bon", assignedTo: "Dépôt Central", teamId: null, assignedUid: null, notes: [],
      createdAt: now, updatedAt: now, ...(legacy ? {} : { companyId: COMPANY }), ...fields,
    });
  }
  // Rejouer le seed remet le parcours à zéro (demandes et vivier).
  for (const code of [A, B]) batch.delete(db.doc(`chantier_members/demo-ext1_${code}`));
  await batch.commit();
  console.log(`Émulateurs alimentés (${PROJECT_ID}). Mot de passe des comptes : ${DEMO_PASSWORD}`);
  for (const account of accounts) console.log(`  ${account.email}`);
  console.log(`  Chantiers : ${A} (Essentiel), ${B} (Pro), ${D} (Pro), ${C} (autre entreprise), ${E} (entreprise neuve sans outil), ${F} (outillage par personne)`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
