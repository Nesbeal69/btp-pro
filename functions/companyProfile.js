// Profil de l'entreprise (en-têtes d'export, écran « Entreprise & Chantier ») : nom, téléphone, email,
// adresse, SIRET / SIREN facultatif et logo (petite image encodée). Rattaché à l'entreprise du compte
// administrateur (companies/{companyId}), donc valable pour tous ses chantiers, présents et futurs.
// Écrit uniquement par la Cloud Function updateCompanyProfile (les règles Firestore restent fermées).
// src/utils/companyProfile.js en est la copie navigateur ; un test vérifie qu'elles restent alignées.

const PROFILE_LIMITS = Object.freeze({ name: 120, phone: 30, email: 120, address: 200, logo: 200000 });
const PROFILE_FIELDS = Object.freeze(["name", "phone", "email", "address", "siret", "logo"]);

const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const PHONE_PATTERN = /^[+0-9 ().-]{6,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOGO_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

// SIRET (14 chiffres) ou SIREN (9 chiffres), espaces et points ignorés.
const siretDigits = value => String(value ?? "").replace(/[\s.]/g, "");

// Renvoie { values, errors } ; errors : « champ:motif » (ex. « email:invalid », « name:required »).
function parseCompanyProfile(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const values = {
    name: clean(source.name),
    phone: clean(source.phone),
    email: clean(source.email).toLowerCase(),
    address: clean(source.address),
    siret: siretDigits(source.siret),
    logo: String(source.logo ?? "").trim(),
  };
  const errors = [];
  if (!values.name) errors.push("name:required");
  for (const key of ["name", "phone", "email", "address"]) {
    if (values[key].length > PROFILE_LIMITS[key]) errors.push(`${key}:tooLong`);
  }
  if (values.phone && values.phone.length <= PROFILE_LIMITS.phone && !PHONE_PATTERN.test(values.phone)) errors.push("phone:invalid");
  if (values.email && values.email.length <= PROFILE_LIMITS.email && !EMAIL_PATTERN.test(values.email)) errors.push("email:invalid");
  if (values.siret && !/^(\d{9}|\d{14})$/.test(values.siret)) errors.push("siret:invalid");
  if (values.logo.length > PROFILE_LIMITS.logo) errors.push("logo:tooLarge");
  else if (values.logo && !LOGO_PATTERN.test(values.logo)) errors.push("logo:invalid");
  return { values, errors };
}

// Champs stockés sur companies/{id} : `name` et `siret` existent déjà (accueil), les autres sont ajoutés.
const STORED_KEYS = Object.freeze({
  name: "name", phone: "contactPhone", email: "contactEmail", address: "address", siret: "siret", logo: "logoDataUrl",
});

// Identité (nom, SIRET / SIREN) verrouillée dès qu'elle est renseignée (après l'accueil) : la modifier
// demande un déverrouillage explicite (unlockIdentity), pour éviter tout remplacement accidentel.
const IDENTITY_FIELDS = Object.freeze(["name", "siret"]);
const storedIdentity = company => ({ name: clean(company?.name), siret: siretDigits(company?.siret) });
const identityLocked = company => Boolean(storedIdentity(company).name);
function identityChanges(company, values) {
  const current = storedIdentity(company);
  return IDENTITY_FIELDS.filter(field => current[field] !== String(values?.[field] ?? ""));
}

module.exports = {
  IDENTITY_FIELDS,
  identityLocked,
  identityChanges,
  PROFILE_LIMITS,
  PROFILE_FIELDS,
  STORED_KEYS,
  parseCompanyProfile,
};
