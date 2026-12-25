const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { REQUIRED_SINCE, emailUnconfirmed, requireConfirmedEmail } = require("./emailConfirmation");

const accounts = account => ({ getUser: async () => ({ emailVerified: false, metadata: { creationTime: new Date(REQUIRED_SINCE + 1000).toUTCString() }, ...account }) });
const auth = verified => ({ uid: "u", token: { email_verified: verified } });

test("adresse non confirmée : comptes récents seulement, jeton périmé accepté", async () => {
  assert.equal(await emailUnconfirmed(auth(false), accounts()), true);
  assert.equal(await emailUnconfirmed(auth(false), accounts({ emailVerified: true })), false);
  assert.equal(await emailUnconfirmed(auth(false), accounts({ metadata: { creationTime: new Date(REQUIRED_SINCE - 1000).toUTCString() } })), false);
  assert.equal(await emailUnconfirmed(auth(true), { getUser: () => assert.fail("aucun appel si le jeton suffit") }), false);
  assert.equal(await emailUnconfirmed(undefined, accounts()), false);
});

test("exigée d'un créateur, jamais d'une personne qui a rejoint un chantier", () => {
  assert.throws(() => requireConfirmedEmail({ accountTier: "creator" }, true), error => error.details.reason === "email-not-verified");
  requireConfirmedEmail({ accountTier: "creator" }, false);
  requireConfirmedEmail({ accountTier: "member", canCreateChantiers: false }, true);
});

test("même date dans l'application, et contrôle branché sur les trois fonctions", async () => {
  const client = await import("../src/utils/emailConfirmation.js");
  assert.equal(client.REQUIRED_SINCE, REQUIRED_SINCE);
  const index = readFileSync(path.join(__dirname, "index.js"), "utf8");
  for (const name of ["approveMember", "setChantierEntryPolicy", "createCheckoutSession"]) {
    assert.match(index, new RegExp(`exports\\.${name} = \\w+\\(\\w+\\.${name}, emailState\\)`));
  }
  const recent = { emailVerified: false, metadata: { creationTime: new Date(REQUIRED_SINCE + 1000).toUTCString() } };
  assert.equal(client.needsEmailConfirmation(recent, { accountTier: "creator" }), true);
  assert.equal(client.needsEmailConfirmation(recent, { accountTier: "member" }), false);
  assert.equal(client.needsEmailConfirmation({ ...recent, emailVerified: true }, { accountTier: "creator" }), false);
});
