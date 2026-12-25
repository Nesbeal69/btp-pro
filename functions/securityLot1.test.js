const assert = require("node:assert/strict");
const test = require("node:test");
const { appCheckEnforced, createRateLimiter, requireCallRate } = require("./callGuard");
const { auditNumericIds } = require("./auditNumericIds");
const { nextClaims } = require("./setRehabClaim");

test("12 : App Check exigé seulement sur demande explicite", () => {
  assert.equal(appCheckEnforced({}), false);
  assert.equal(appCheckEnforced({ ENFORCE_APP_CHECK: "false" }), false);
  assert.equal(appCheckEnforced({ ENFORCE_APP_CHECK: "true" }), true);
});

test("12 : la limite de fréquence est tenue par compte et se rouvre après la fenêtre", () => {
  let time = 0;
  const allow = createRateLimiter({ limit: 2, windowMs: 1000, now: () => time });
  assert.deepEqual([allow("a"), allow("a"), allow("a"), allow("b")], [true, true, false, true]);
  time = 1000;
  assert.equal(allow("a"), true);
  assert.throws(() => requireCallRate({ auth: { uid: "a" } }, () => false),
    error => error.code === "resource-exhausted" && error.details.reason === "rate-limited");
});

test("1 : le recensement signale les numéros partagés, texte et nombre confondus", () => {
  const report = auditNumericIds([
    { uid: "a", data: { userIdNum: 12 } }, { uid: "b", data: { userIdNum: "12" } }, { uid: "c", data: { userIdNum: 13 } },
  ], [{ userUid: "a", projectCode: "S", status: "approved" }, { userUid: "b", projectCode: "S", status: "approved" }]);
  assert.deepEqual(report.duplicates, [{ numericId: "12", uids: ["a", "b"], sharedProjects: ["S"] }]);
  assert.equal(report.exposed, 1);
});

test("27 : le droit Réhab s'ajoute et se retire sans toucher aux autres droits du jeton", () => {
  assert.deepEqual(nextClaims({ other: 1 }), { other: 1, rehab: true });
  assert.deepEqual(nextClaims({ other: 1, rehab: true }, { remove: true }), { other: 1 });
});
