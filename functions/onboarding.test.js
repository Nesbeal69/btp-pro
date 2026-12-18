const assert = require("node:assert/strict");
const test = require("node:test");
const { parseCompany, startOnboarding } = require("./onboarding");
const { parseDelegation } = require("./companyAdmin");
const { returnPath } = require("./stripeBilling");

test("company details: legal name required for the company path only, SIRET optional and 14 digits", () => {
  assert.deepEqual(parseCompany({}, "solo").errors, []);
  assert.deepEqual(parseCompany({}, "company").errors, ["legalName:required"]);
  assert.deepEqual(parseCompany({ legalName: "  Bâti  Sud  ", siret: "123 456 789 00012" }, "company"), {
    values: { legalName: "Bâti Sud", siret: "12345678900012" }, errors: [],
  });
  assert.deepEqual(parseCompany({ legalName: "X", siret: "12345" }, "company").errors, ["siret:invalid"]);
  assert.deepEqual(parseCompany({ legalName: "x".repeat(121) }, "company").errors, ["legalName:tooLong"]);
});

test("onboarding refuses an unknown path or invalid details before touching Firestore", async () => {
  const db = { runTransaction: () => { throw new Error("must not run"); } };
  await assert.rejects(startOnboarding(db, { uid: "u1" }, { path: "other" }), error => error.details.reason === "invalid-path");
  await assert.rejects(startOnboarding(db, { uid: "u1" }, { path: "company", chantier: { name: "A" } }),
    error => error.details.reason === "invalid-details" && error.details.errors.includes("legalName:required"));
  await assert.rejects(startOnboarding(db, {}, { path: "solo" }), error => error.details.reason === "unauthenticated");
});

test("delegation payload: users, action and target are bounded", () => {
  assert.deepEqual(parseDelegation({ userUids: ["a", "a", " b "], action: "grant", target: { projectCodes: ["cht-1", "CHT-1"] } }), {
    userUids: ["a", "b"], action: "grant", all: false, projectCodes: ["CHT-1"],
  });
  assert.equal(parseDelegation({ userUids: ["a"], action: "revoke", target: "all" }).all, true);
  for (const bad of [
    { userUids: [], action: "grant", target: "all" },
    { userUids: ["a"], action: "promote", target: "all" },
    { userUids: ["a"], action: "grant", target: { projectCodes: [] } },
    { userUids: Array.from({ length: 21 }, (_, index) => `u${index}`), action: "grant", target: "all" },
  ]) {
    assert.throws(() => parseDelegation(bad), error => error.details.reason === "invalid-delegation");
  }
});

test("Stripe return path is limited to known pages", () => {
  assert.equal(returnPath("/onboarding"), "/onboarding");
  assert.equal(returnPath(""), "/");
  assert.equal(returnPath("https://evil.example/"), "/");
  assert.equal(returnPath("/entreprise"), "/");
});
