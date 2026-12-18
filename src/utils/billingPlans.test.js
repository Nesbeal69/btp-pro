import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BILLING_ACTIONS,
  BILLING_ENFORCEMENT_ENABLED,
  BILLING_PLANS,
  FIELD_FEATURES,
  accountBillingPlanId,
  billingPlanId,
  canUpgradeToPro,
  checkBillingLimit,
  projectBillingPlanId,
  countActiveProjects,
  countActiveTeams,
  countTeamLeads,
  isBillingEnforcementEnabled,
  isFeatureIncluded,
  resolveBillingPlan,
} from './billingPlans.js';

test('interrupteur désactivé par défaut et pour toute valeur autre que « true »', () => {
  assert.equal(BILLING_ENFORCEMENT_ENABLED, false);
  assert.equal(isBillingEnforcementEnabled({}), false);
  assert.equal(isBillingEnforcementEnabled(undefined), false);
  for (const value of ['', 'false', '0', '1', 'yes', 'on']) {
    assert.equal(isBillingEnforcementEnabled({ VITE_BILLING_ENFORCEMENT_ENABLED: value }), false, value);
  }
  assert.equal(isBillingEnforcementEnabled({ VITE_BILLING_ENFORCEMENT_ENABLED: 'true' }), true);
  assert.equal(isBillingEnforcementEnabled({ VITE_BILLING_ENFORCEMENT_ENABLED: ' TRUE ' }), true);
});

test('en veille, aucune action n’est bloquée même au-delà de la limite', () => {
  for (const action of Object.values(BILLING_ACTIONS)) {
    const result = checkBillingLimit({ action, plan: BILLING_PLANS.essentiel, used: 5 });
    assert.equal(result.allowed, true, action);
    assert.equal(result.wouldExceed, true, action);
    assert.equal(result.enforced, false, action);
  }
});

test('formule essentiel activée : 1 chantier, 1 équipe, 1 chef d’équipe', () => {
  const plan = BILLING_PLANS.essentiel;
  for (const action of Object.values(BILLING_ACTIONS)) {
    assert.equal(checkBillingLimit({ action, plan, used: 0, enforced: true }).allowed, true, action);
    const second = checkBillingLimit({ action, plan, used: 1, enforced: true });
    assert.equal(second.allowed, false, action);
    assert.equal(second.limit, 1, action);
    assert.equal(second.planId, 'essentiel');
  }
});

test('formule pro et absence de formule : illimité', () => {
  for (const plan of [BILLING_PLANS.pro, null]) {
    for (const action of Object.values(BILLING_ACTIONS)) {
      const result = checkBillingLimit({ action, plan, used: 99, enforced: true });
      assert.equal(result.allowed, true);
      assert.equal(result.wouldExceed, false);
      assert.equal(result.limit, null);
    }
  }
});

test('action inconnue refusée explicitement', () => {
  assert.throws(() => checkBillingLimit({ action: 'deleteEverything', plan: null }), TypeError);
});

test('tous les outils terrain restent inclus dans les deux formules', () => {
  for (const plan of Object.values(BILLING_PLANS)) {
    for (const feature of ['planning', 'pointage', 'reclamations', 'requests', 'tools', 'security', 'chat', 'help']) {
      assert.equal(isFeatureIncluded(plan, feature), true, `${plan.id}:${feature}`);
    }
    assert.deepEqual(plan.features, FIELD_FEATURES);
  }
  assert.equal(isFeatureIncluded(null, 'planning'), true);
});

test('résolution de la formule : chantier puis compte, sinon aucune', () => {
  assert.equal(resolveBillingPlan(), null);
  assert.equal(resolveBillingPlan({ user: { billingPlan: 'inconnue' } }), null);
  assert.equal(resolveBillingPlan({ user: { billingPlan: ' PRO ' } }), BILLING_PLANS.pro);
  assert.equal(
    resolveBillingPlan({ project: { billingPlan: 'essentiel' }, user: { billingPlan: 'pro' } }),
    BILLING_PLANS.essentiel,
  );
});

test('chantiers existants sans formule : Pro, sans valeur par défaut pour le reste', () => {
  assert.equal(projectBillingPlanId(null), null);
  assert.equal(projectBillingPlanId({ code: 'OLD' }), 'pro');
  assert.equal(projectBillingPlanId({ billingPlan: 'essentiel' }), 'essentiel');
  assert.equal(projectBillingPlanId({ billingPlan: 'gold' }), 'pro');
  assert.equal(resolveBillingPlan({ project: { code: 'OLD' } }), BILLING_PLANS.pro);
  assert.equal(resolveBillingPlan({ user: {} }), null);
  assert.equal(billingPlanId(' Essentiel '), 'essentiel');
  assert.equal(billingPlanId(''), null);
});

test('formule du compte et passage en Pro', () => {
  const owned = extra => ({ createdByUid: 'u1', status: 'active', ...extra });
  assert.equal(accountBillingPlanId([], { uid: 'u1' }), null);
  assert.equal(accountBillingPlanId([owned({ billingPlan: 'essentiel' })], { uid: 'u1' }), 'essentiel');
  assert.equal(accountBillingPlanId([owned({ billingPlan: 'essentiel' }), owned({})], { uid: 'u1' }), 'pro');
  assert.equal(accountBillingPlanId([owned({ billingPlan: 'essentiel' }), { createdByUid: 'u2', billingPlan: 'pro' }], { uid: 'u1' }), 'essentiel');
  assert.equal(canUpgradeToPro('essentiel'), true);
  assert.equal(canUpgradeToPro('pro'), false);
  assert.equal(canUpgradeToPro(null), false);
});

test('comptage des chantiers actifs', () => {
  const projects = [
    { code: 'A', createdByUid: 'u1', status: 'active' },
    { code: 'B', ownerId: 'u1' },
    { code: 'C', createdByUid: 'u1', status: 'archived' },
    { code: 'D', createdByUid: 'u2', companyId: 'co1', status: 'active' },
    { code: 'E', createdByUid: 'u2', status: 'active' },
    null,
  ];
  assert.equal(countActiveProjects(projects, { uid: 'u1' }), 2);
  assert.equal(countActiveProjects(projects, { uid: 'u1', companyId: 'co1' }), 3);
  assert.equal(countActiveProjects(projects, {}), 0);
  assert.equal(countActiveProjects(undefined, { uid: 'u1' }), 0);
});

test('comptage des équipes actives et des chefs d’équipe par chantier', () => {
  const teams = [
    { projectCode: 'abc', status: 'active' },
    { projectCode: 'ABC', status: 'active' },
    { projectCode: 'ABC', status: 'archived' },
    { projectCode: 'XYZ', status: 'active' },
  ];
  assert.equal(countActiveTeams(teams, 'ABC'), 2);
  const memberships = [
    { projectCode: 'ABC', status: 'approved', chantierRole: 'member', terrainRole: 'chef_equipe' },
    { projectCode: 'ABC', status: 'pending', chantierRole: 'member', terrainRole: 'chef_equipe' },
    { projectCode: 'ABC', status: 'approved', chantierRole: 'admin', terrainRole: 'chef_equipe' },
    { projectCode: 'ABC', status: 'approved', chantierRole: 'member', terrainRole: 'compagnon' },
    { projectCode: 'XYZ', status: 'approved', chantierRole: 'member', terrainRole: 'chef_equipe' },
  ];
  assert.equal(countTeamLeads(memberships, 'abc'), 1);
});
