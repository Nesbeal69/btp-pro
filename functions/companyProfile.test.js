const test = require("node:test");
const assert = require("node:assert/strict");
const { FieldValue } = require("firebase-admin/firestore");
const { updateCompanyProfile } = require("./companyAdmin");

// Base factice : documents par chemin, transaction qui lit et enregistre les mises à jour.
function fakeDb(docs) {
  const updates = [];
  const ref = path => ({ path });
  const db = {
    collection: name => ({ doc: id => ref(`${name}/${id}`) }),
    runTransaction: async fn => fn({
      get: async target => ({ data: () => docs[target.path] }),
      update: (target, data) => updates.push({ path: target.path, data }),
    }),
  };
  return { db, updates };
}

const admin = { status: "approved", companyId: "c1", companyRole: "company_admin" };

test("profil entreprise : un administrateur de l'entreprise l'enregistre en une écriture", async () => {
  const { db, updates } = fakeDb({ "users/u1": admin, "companies/c1": { name: "Ancien", ownerUid: "u1", subscription: { status: "active" } } });
  const result = await updateCompanyProfile(db, { uid: "u1" }, {
    name: " Démo BTP ", phone: "01 02 03 04 05", email: "Contact@Exemple.fr", address: "", siret: "123 456 789", logo: "",
    unlockIdentity: true,
  });
  assert.deepEqual(result, { companyId: "c1" });
  assert.equal(updates.length, 1);
  const { path, data } = updates[0];
  assert.equal(path, "companies/c1");
  assert.equal(data.name, "Démo BTP");
  assert.equal(data.contactPhone, "01 02 03 04 05");
  assert.equal(data.contactEmail, "contact@exemple.fr");
  assert.equal(data.siret, "123456789");
  assert.ok(data.address instanceof FieldValue, "champ vidé = supprimé");
  assert.ok(data.logoDataUrl instanceof FieldValue);
  assert.equal(data.profileUpdatedBy, "u1");
  assert.ok(!("subscription" in data) && !("scope" in data) && !("ownerUid" in data), "abonnement et périmètre jamais touchés");
});

test("profil entreprise : refus sans droit ou avec des valeurs invalides", async () => {
  const { db, updates } = fakeDb({ "users/u2": { ...admin, companyRole: "member" }, "companies/c1": { ownerUid: "u1" } });
  await assert.rejects(() => updateCompanyProfile(db, { uid: "u2" }, { name: "Démo" }), err => err.details?.reason === "not-company-admin");
  await assert.rejects(() => updateCompanyProfile(db, null, { name: "Démo" }), err => err.details?.reason === "unauthenticated");
  await assert.rejects(
    () => updateCompanyProfile(db, { uid: "u1" }, { name: "", email: "x" }),
    err => err.details?.reason === "invalid-profile" && err.details.errors.includes("name:required") && err.details.errors.includes("email:invalid"),
  );
  assert.equal(updates.length, 0);
});

test("identité verrouillée après l'accueil : nom / SIRET modifiables seulement après déverrouillage", async () => {
  const company = { name: "Démo BTP", siret: "12345678900012", ownerUid: "u1" };
  const { db, updates } = fakeDb({ "users/u1": admin, "companies/c1": company });
  // Contact seul modifié, identité identique : accepté sans déverrouillage.
  await updateCompanyProfile(db, { uid: "u1" }, { name: "Démo BTP", siret: "123 456 789 00012", phone: "01 02 03 04 05" });
  assert.equal(updates.length, 1);
  assert.equal(updates[0].data.name, "Démo BTP");
  // Nom ou SIRET changé sans déverrouillage : refusé, rien n'est écrit.
  await assert.rejects(
    () => updateCompanyProfile(db, { uid: "u1" }, { name: "Autre nom", siret: "12345678900012" }),
    err => err.details?.reason === "identity-locked" && err.details.fields.join() === "name",
  );
  await assert.rejects(
    () => updateCompanyProfile(db, { uid: "u1" }, { name: "Démo BTP", siret: "" }),
    err => err.details?.reason === "identity-locked" && err.details.fields.join() === "siret",
  );
  assert.equal(updates.length, 1);
  // Déverrouillage explicite : accepté.
  await updateCompanyProfile(db, { uid: "u1" }, { name: "Autre nom", siret: "", unlockIdentity: true });
  assert.equal(updates.length, 2);
  assert.equal(updates[1].data.name, "Autre nom");
});

test("reprise d'un ancien compte : nom corrigé après déverrouillage, raison sociale alignée", async () => {
  const { db, updates } = fakeDb({ "users/u1": admin, "companies/c1": { name: "Prénom Nom", ownerUid: "u1" } });
  await updateCompanyProfile(db, { uid: "u1" }, { name: "Démo BTP SAS", siret: "12345678900012", unlockIdentity: true });
  assert.equal(updates[0].data.name, "Démo BTP SAS");
  assert.equal(updates[0].data.legalName, "Démo BTP SAS");
  assert.equal(updates[0].data.siret, "12345678900012");
  // Sans changement de nom : la raison sociale n'est pas touchée.
  const second = fakeDb({ "users/u1": admin, "companies/c1": { name: "Démo", ownerUid: "u1" } });
  await updateCompanyProfile(second.db, { uid: "u1" }, { name: "Démo", phone: "01 02 03 04 05" });
  assert.ok(!("legalName" in second.updates[0].data));
});
