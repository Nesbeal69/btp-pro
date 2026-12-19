const assert = require("node:assert/strict");
const test = require("node:test");
const {
  ALL_TERRAIN_ROLES, ESSENTIEL_TERRAIN_ROLES, accountPlanId, countsTowardQuota, allowedTerrainRoles, exceeds, isArchived, projectPlanId,
} = require("./billingPlans");

test("chantiers without billingPlan stay Pro, unknown values too", () => {
  assert.equal(projectPlanId({ name: "Ancien" }), "pro");
  assert.equal(projectPlanId({ billingPlan: "" }), "pro");
  assert.equal(projectPlanId({ billingPlan: "gold" }), "pro");
  assert.equal(projectPlanId({ billingPlan: "essentiel" }), "essentiel");
  assert.equal(projectPlanId(null), null);
});

test("account plan follows owned chantiers; legacy chantiers (no billingPlan) are isolated", () => {
  assert.equal(accountPlanId([]), null);
  assert.equal(accountPlanId([{ billingPlan: "essentiel" }]), "essentiel");
  assert.equal(accountPlanId([{ billingPlan: "essentiel" }, {}]), "essentiel", "a legacy chantier does not make the account Pro");
  assert.equal(accountPlanId([{}]), null);
  assert.equal(countsTowardQuota({ status: "active" }), false, "legacy chantiers are outside the quota");
  assert.equal(countsTowardQuota({ status: "active", billingPlan: "essentiel" }), true);
  assert.equal(countsTowardQuota({ status: "archived", billingPlan: "essentiel" }), false);
  assert.equal(accountPlanId([{ billingPlan: "essentiel", status: "archived" }, { billingPlan: "pro" }]), "pro");
});

test("Essentiel: one active chantier, one active team, one team lead", () => {
  assert.equal(exceeds("essentiel", "maxActiveProjects", 0).exceeded, false);
  assert.equal(exceeds("essentiel", "maxActiveProjects", 1).exceeded, true);
  assert.equal(exceeds("essentiel", "maxActiveTeamsPerProject", 1).exceeded, true);
  assert.equal(exceeds("essentiel", "maxTeamLeadsPerProject", 0).exceeded, false);
  assert.equal(exceeds("essentiel", "maxTeamLeadsPerProject", 1).exceeded, true);
  assert.deepEqual(exceeds("pro", "maxActiveProjects", 50), { limit: null, exceeded: false });
  assert.equal(exceeds(undefined, "maxActiveTeamsPerProject", 50).exceeded, false);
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
