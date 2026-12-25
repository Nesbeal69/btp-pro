const assert = require("node:assert/strict");
const test = require("node:test");
const {
  ALL_TERRAIN_ROLES, ESSENTIEL_TERRAIN_ROLES, accountLimit, companyPlanId, paymentGraceEnd, subscriptionPlanId, accountPlanId, countsTowardQuota, allowedTerrainRoles, exceeds, isArchived, projectPlanId,
} = require("./billingPlans");

test("chantiers without billingPlan are Essentiel, unknown values too", () => {
  assert.equal(projectPlanId({ name: "Ancien" }), "essentiel");
  assert.equal(projectPlanId({ billingPlan: "" }), "essentiel");
  assert.equal(projectPlanId({ billingPlan: "gold" }), "essentiel");
  assert.equal(projectPlanId({ billingPlan: "essentiel" }), "essentiel");
  assert.equal(projectPlanId(null), null);
});

test("account plan follows its chantiers; chantiers without billingPlan count as Essentiel", () => {
  assert.equal(accountPlanId([]), null);
  assert.equal(accountPlanId([{ billingPlan: "essentiel" }]), "essentiel");
  assert.equal(accountPlanId([{ billingPlan: "essentiel" }, {}]), "essentiel", "a legacy chantier does not make the account Pro");
  assert.equal(accountPlanId([{}]), "essentiel");
  assert.equal(countsTowardQuota({ status: "active" }), true, "no billingPlan: counted");
  assert.equal(countsTowardQuota({ status: "active", billingPlan: "essentiel" }), true);
  assert.equal(countsTowardQuota({ status: "archived", billingPlan: "essentiel" }), false);
  assert.equal(countsTowardQuota({ status: "readonly", billingPlan: "essentiel" }), false);
  assert.equal(accountPlanId([{ billingPlan: "essentiel", status: "archived" }, { billingPlan: "pro" }]), "pro");
});

test("Essentiel: one active chantier, one active team, one team lead", () => {
  assert.equal(exceeds("essentiel", "maxActiveProjects", 0).exceeded, false);
  assert.equal(exceeds("essentiel", "maxActiveProjects", 1).exceeded, true);
  assert.equal(exceeds("essentiel", "maxActiveTeamsPerProject", 1).exceeded, true);
  assert.equal(exceeds("essentiel", "maxTeamLeadsPerProject", 0).exceeded, false);
  assert.equal(exceeds("essentiel", "maxTeamLeadsPerProject", 1).exceeded, true);
  assert.deepEqual(exceeds("pro", "maxActiveProjects", 50), { limit: null, exceeded: false });
  assert.equal(exceeds(undefined, "maxActiveTeamsPerProject", 50).exceeded, true);
});

test("Essentiel field roles exclude direction and coordination office", () => {
  assert.deepEqual(allowedTerrainRoles("essentiel"), ESSENTIEL_TERRAIN_ROLES);
  assert.ok(!allowedTerrainRoles("essentiel").includes("direction_chantier"));
  assert.ok(!allowedTerrainRoles("essentiel").includes("bureau_coordination"));
  assert.deepEqual(allowedTerrainRoles("pro"), ALL_TERRAIN_ROLES);
});

test("archived status is recognised", () => {
  assert.equal(isArchived({ status: "archived" }), true);
  assert.equal(isArchived({ status: "active" }), false);
  assert.equal(isArchived(null), false);
});

test("late payment keeps the paid plan until the end of the grace period only", () => {
  const day = 24 * 60 * 60 * 1000;
  assert.equal(paymentGraceEnd(0, "charge_automatically"), 15 * day);
  assert.equal(paymentGraceEnd(0, "send_invoice"), 30 * day);
  assert.equal(paymentGraceEnd(0, undefined), 15 * day);
  assert.equal(subscriptionPlanId("pro", "past_due", { graceUntil: 10, now: 9 }), "pro");
  assert.equal(subscriptionPlanId("pro", "past_due", { graceUntil: 10, now: 10 }), "essentiel");
  assert.equal(subscriptionPlanId("pro", "past_due"), "essentiel");
  for (const status of ["unpaid", "canceled", "incomplete"]) {
    assert.equal(subscriptionPlanId("pro", status, { graceUntil: 10, now: 9 }), "essentiel", status);
  }
  const company = { plan: "pro", subscriptionStatus: "past_due", graceUntil: { toMillis: () => 10 } };
  assert.equal(companyPlanId(company, 9), "pro");
  assert.equal(companyPlanId(company, 11), "essentiel");
});

test("account limit: plan value, company cap on paid plans only", () => {
  assert.equal(accountLimit("essentiel", null), 6);
  assert.equal(accountLimit("essentiel", { accountLimit: 75 }), 6);
  assert.equal(accountLimit("pro", null), null);
  assert.equal(accountLimit("pro", { accountLimit: 30 }), 30);
  for (const invalid of [0, -1, 2.5, "30", null]) assert.equal(accountLimit("pro", { accountLimit: invalid }), null);
});
