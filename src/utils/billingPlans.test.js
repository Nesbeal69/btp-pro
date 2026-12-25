import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  PAYMENT_GRACE_DAYS,
  hasFullPlan, suggestedPlanId,
  ALL_TERRAIN_ROLES,
  BILLING_ACTIONS,
  BILLING_PLANS,
  ESSENTIEL_TERRAIN_ROLES,
  FIELD_FEATURES,
  FIRST_PAID_PLAN_ID,
  PAID_FEATURES,
  isPaidFeatureLocked,
  LIMIT_REASON_ACTIONS,
  accountBillingPlanId,
  allowedTerrainRoles,
  billingActionFromError,
  billingPlanId,
  canUpgradeToPro,
  checkBillingLimit,
  countActiveProjects,
  countActiveTeams,
  countTeamLeads,
  countApprovedMembers,
  PAID_BILLING_PLAN_IDS,
  isArchivedProject,
  isFeatureIncluded,
  isTerrainRoleAllowed,
  projectBillingPlanId,
  resolveBillingPlan,
  PAID_SUBSCRIPTION_STATUSES,
  companyBillingPlanId,
  effectiveAccountPlanId,
  accountsNearLimit,
} from './billingPlans.js';

const require = createRequire(import.meta.url);
const server = require('../../functions/billingPlans.js');

test('la copie navigateur reste alignée sur les règles du serveur', () => {
  for (const id of Object.keys(server.PLAN_LIMITS)) {
    const front = BILLING_PLANS[id];
    const back = server.PLAN_LIMITS[id];
    assert.equal(front.maxActiveProjects, back.maxActiveProjects, id);
    assert.equal(front.maxTeamsPerProject, back.maxActiveTeamsPerProject, id);
    assert.equal(front.maxTeamLeadsPerProject, back.maxTeamLeadsPerProject, id);
    assert.equal(front.maxMembersPerProject, back.maxMembersPerProject, id);
    assert.equal(front.maxMissionsPerProject, back.maxMissionsPerProject, id);
    assert.equal(front.maxAccounts, back.maxAccounts, id);
  }
  assert.deepEqual(Object.keys(BILLING_PLANS).sort(), Object.keys(server.PLAN_LIMITS).sort());
  assert.deepEqual([...ALL_TERRAIN_ROLES], [...server.ALL_TERRAIN_ROLES]);
  assert.deepEqual([...ESSENTIEL_TERRAIN_ROLES], [...server.ESSENTIEL_TERRAIN_ROLES]);
  assert.deepEqual(Object.keys(LIMIT_REASON_ACTIONS).sort(), Object.values(server.LIMIT_REASONS).sort());
  for (const project of [{}, { billingPlan: 'essentiel' }, { billingPlan: 'pro' }, { billingPlan: 'gold' }, null]) {
    assert.equal(projectBillingPlanId(project), server.projectPlanId(project), JSON.stringify(project));
  }
});

test('Essentiel : 1 chantier, 1 équipe, 1 chef d’équipe — la 2e action est refusée', () => {
  const plan = BILLING_PLANS.essentiel;
  for (const action of [BILLING_ACTIONS.CREATE_PROJECT, BILLING_ACTIONS.CREATE_TEAM, BILLING_ACTIONS.ASSIGN_TEAM_LEAD]) {
    assert.equal(checkBillingLimit({ action, plan, used: 0 }).allowed, true, action);
    const second = checkBillingLimit({ action, plan, used: 1 });
    assert.equal(second.allowed, false, action);
    assert.equal(second.limit, 1, action);
    assert.equal(second.planId, 'essentiel');
  }
});

test('Pro et absence de formule : illimité', () => {
  for (const plan of [BILLING_PLANS.pro, null]) {
    for (const action of [BILLING_ACTIONS.CREATE_PROJECT, BILLING_ACTIONS.CREATE_TEAM, BILLING_ACTIONS.ASSIGN_TEAM_LEAD]) {
      const result = checkBillingLimit({ action, plan, used: 99 });
      assert.equal(result.allowed, true);
      assert.equal(result.limit, null);
    }
  }
});

test('action inconnue refusée explicitement', () => {
  assert.throws(() => checkBillingLimit({ action: 'deleteEverything', plan: null }), TypeError);
});

test('Essentiel : direction de chantier et bureau de coordination réservés à Pro', () => {
  assert.equal(isTerrainRoleAllowed('essentiel', 'direction_chantier'), false);
  assert.equal(isTerrainRoleAllowed('essentiel', 'bureau_coordination'), false);
  for (const role of ['chef_equipe', 'compagnon', 'compagnon_interimaire', 'intervenant']) {
    assert.equal(isTerrainRoleAllowed('essentiel', role), true, role);
  }
  assert.equal(isTerrainRoleAllowed('pro', 'direction_chantier'), true);
  assert.equal(isTerrainRoleAllowed(null, 'bureau_coordination'), true);
  assert.deepEqual(allowedTerrainRoles('pro'), ALL_TERRAIN_ROLES);
});

test('Outillage et Quitus : fermés en Essentiel, ouverts dès Équipe, comme le serveur', () => {
  assert.equal(FIRST_PAID_PLAN_ID, 'equipe');
  assert.deepEqual([...PAID_FEATURES], [...server.PAID_FEATURES]);
  for (const [billingPlan, locked] of [['essentiel', true], ['equipe', false], ['pro', false], ['entreprise', false], [undefined, true], ['gold', true]]) {
    for (const feature of PAID_FEATURES) assert.equal(isPaidFeatureLocked({ billingPlan }, feature), locked, `${billingPlan}:${feature}`);
    assert.equal(server.hasPaidFeatures(server.projectPlanId({ billingPlan })), !locked, String(billingPlan));
    assert.equal(isPaidFeatureLocked({ billingPlan }, 'reclamations'), false);
  }
  assert.equal(isPaidFeatureLocked(null, 'tools'), false);
  assert.equal(suggestedPlanId(BILLING_ACTIONS.USE_PAID_FEATURE, 'essentiel'), 'equipe');
  assert.equal(billingActionFromError({ details: { reason: 'feature-requires-paid-plan' } }), 'usePaidFeature');
});

test('les autres outils terrain restent inclus dans toutes les formules', () => {
  for (const plan of Object.values(BILLING_PLANS)) {
    for (const feature of ['planning', 'pointage', 'reclamations', 'requests', 'security', 'chat', 'help']) {
      assert.equal(isFeatureIncluded(plan, feature), true, `${plan.id}:${feature}`);
    }
    assert.deepEqual(plan.features, plan.id === 'essentiel' ? FIELD_FEATURES : [...FIELD_FEATURES, ...PAID_FEATURES]);
  }
  assert.equal(isFeatureIncluded(null, 'planning'), true);
});

test('chantiers sans formule : Essentiel', () => {
  assert.equal(projectBillingPlanId(null), null);
  assert.equal(projectBillingPlanId({ code: 'OLD' }), 'essentiel');
  assert.equal(projectBillingPlanId({ billingPlan: 'essentiel' }), 'essentiel');
  assert.equal(projectBillingPlanId({ billingPlan: 'gold' }), 'essentiel');
  assert.equal(resolveBillingPlan({ project: { code: 'OLD' } }), BILLING_PLANS.essentiel);
  assert.equal(resolveBillingPlan({ project: { billingPlan: 'essentiel' } }), BILLING_PLANS.essentiel);
  assert.equal(resolveBillingPlan(), null);
  assert.equal(billingPlanId(' Essentiel '), 'essentiel');
  assert.equal(billingPlanId(''), null);
});

test('formule du compte et passage en Pro', () => {
  const owned = extra => ({ createdByUid: 'u1', status: 'active', ...extra });
  assert.equal(accountBillingPlanId([], { uid: 'u1' }), null);
  assert.equal(accountBillingPlanId([owned({ billingPlan: 'essentiel' })], { uid: 'u1' }), 'essentiel');
  // Chantier sans billingPlan : Essentiel, il ne rend pas le compte Pro.
  assert.equal(accountBillingPlanId([owned({ billingPlan: 'essentiel' }), owned({})], { uid: 'u1' }), 'essentiel');
  assert.equal(accountBillingPlanId([owned({})], { uid: 'u1' }), 'essentiel');
  assert.equal(accountBillingPlanId([owned({ billingPlan: 'essentiel' }), owned({ billingPlan: 'pro' })], { uid: 'u1' }), 'pro');
  assert.equal(accountBillingPlanId([owned({ billingPlan: 'essentiel' }), { createdByUid: 'u2', billingPlan: 'pro' }], { uid: 'u1' }), 'essentiel');
  // Un chantier archivé garde sa formule pour le compte (même calcul que le serveur).
  assert.equal(accountBillingPlanId([owned({ status: 'archived', billingPlan: 'pro' }), owned({ billingPlan: 'essentiel' })], { uid: 'u1' }), 'pro');
  assert.equal(canUpgradeToPro('essentiel'), true);
  assert.equal(canUpgradeToPro('pro'), false);
  assert.equal(canUpgradeToPro(null), false);
});

test('chantiers actifs : archivé ou en lecture seule, il ne compte plus', () => {
  const projects = [
    { code: 'A', createdByUid: 'u1', status: 'active', billingPlan: 'essentiel' },
    { code: 'B', createdByUid: 'u1', billingPlan: 'pro' },
    { code: 'C', createdByUid: 'u1', status: 'archived', billingPlan: 'essentiel' },
    { code: 'D', createdByUid: 'u1', status: 'active' },
    { code: 'R', createdByUid: 'u1', status: 'readonly', billingPlan: 'essentiel' },
    { code: 'E', createdByUid: 'u2', status: 'active', billingPlan: 'essentiel' },
    null,
  ];
  assert.equal(countActiveProjects(projects, { uid: 'u1' }), 3, 'D (sans formule) compté, R (lecture seule) non');
  // Entreprise : tous ses chantiers quel que soit le créateur, jamais ceux d'une autre.
  const company = [
    { createdByUid: 'u1' }, { createdByUid: 'u2', companyId: 'c1' }, { createdByUid: 'u3', billingCompanyId: 'c1' },
    { createdByUid: 'u1', companyId: 'c2' }, { createdByUid: 'u2' },
  ];
  assert.equal(countActiveProjects(company, { uid: 'u2', companyId: 'c1', ownerUid: 'u1' }), 3);
  assert.equal(countActiveProjects(projects, {}), 0);
  assert.equal(countActiveProjects(undefined, { uid: 'u1' }), 0);
  assert.equal(isArchivedProject(projects[2]), true);
  assert.equal(isArchivedProject(projects[1]), false);
  const essentiel = BILLING_PLANS.essentiel;
  const archivedOnly = [{ createdByUid: 'u1', status: 'archived', billingPlan: 'essentiel' }];
  assert.equal(checkBillingLimit({
    action: BILLING_ACTIONS.CREATE_PROJECT, plan: essentiel, used: countActiveProjects(archivedOnly, { uid: 'u1' }),
  }).allowed, true);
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

test('erreurs des Cloud Functions → message de limite et lien vers Pro', () => {
  assert.equal(billingActionFromError({ details: { reason: 'limit-projects' } }), BILLING_ACTIONS.CREATE_PROJECT);
  assert.equal(billingActionFromError({ details: { reason: 'limit-teams' } }), BILLING_ACTIONS.CREATE_TEAM);
  assert.equal(billingActionFromError({ details: { reason: 'limit-team-leads' } }), BILLING_ACTIONS.ASSIGN_TEAM_LEAD);
  assert.equal(billingActionFromError({ details: { reason: 'role-requires-pro' } }), BILLING_ACTIONS.ASSIGN_PRO_ROLE);
  assert.equal(billingActionFromError({ details: { reason: 'not-project-admin' } }), null);
  assert.equal(billingActionFromError(new Error('réseau')), null);
});

test('Essentiel gratuit : 1 administrateur + 5 membres (chef d’équipe compris), le 6e membre est refusé', () => {
  assert.deepEqual([...PAID_BILLING_PLAN_IDS], [...server.PAID_PLAN_IDS]);
  assert.deepEqual([...PAID_BILLING_PLAN_IDS], ['equipe', 'pro', 'entreprise']);
  const code = 'CHT-1';
  const memberships = [
    { projectCode: code, status: 'approved', chantierRole: 'admin' },
    { projectCode: code, status: 'approved', chantierRole: 'member', terrainRole: 'chef_equipe' },
    ...Array.from({ length: 4 }, () => ({ projectCode: code, status: 'approved', chantierRole: 'member' })),
    { projectCode: code, status: 'pending', chantierRole: 'member' },
    { projectCode: 'CHT-2', status: 'approved', chantierRole: 'member' },
  ];
  assert.equal(countApprovedMembers(memberships, code), 5, 'admin, pending and other sites are not counted');
  const sixth = checkBillingLimit({ action: BILLING_ACTIONS.ADD_MEMBER, plan: BILLING_PLANS.essentiel, used: 5 });
  assert.equal(sixth.allowed, false);
  assert.equal(sixth.limit, 5);
  assert.equal(checkBillingLimit({ action: BILLING_ACTIONS.ADD_MEMBER, plan: BILLING_PLANS.essentiel, used: 4 }).allowed, true);
  assert.equal(checkBillingLimit({ action: BILLING_ACTIONS.ADD_MEMBER, plan: BILLING_PLANS.pro, used: 500 }).allowed, true);
  assert.equal(billingActionFromError({ details: { reason: 'limit-members' } }), BILLING_ACTIONS.ADD_MEMBER);
});

test('formule réelle : abonnement de l’entreprise prioritaire, aligné sur le serveur', () => {
  const companies = [
    null, {}, { subscriptionStatus: 'active', plan: 'pro' }, { subscriptionStatus: 'trialing', plan: 'pro' },
    { subscriptionStatus: 'past_due', plan: 'pro' }, { subscriptionStatus: 'canceled', plan: 'pro' },
    { subscriptionStatus: 'active', plan: 'inconnu' },
  ];
  for (const company of companies) {
    assert.equal(companyBillingPlanId(company), server.companyPlanId(company), JSON.stringify(company));
  }
  assert.deepEqual([...PAID_SUBSCRIPTION_STATUSES], [...server.PAID_SUBSCRIPTION_STATUSES]);
  const essentielProjects = [{ code: 'A', createdByUid: 'u1', billingPlan: 'essentiel', status: 'active' }];
  // Compte Pro par abonnement, chantier encore marqué Essentiel : Pro affiché, aucun blocage.
  assert.equal(effectiveAccountPlanId({ company: { subscriptionStatus: 'active', plan: 'pro' }, projects: essentielProjects, uid: 'u1' }), 'pro');
  // Abonnement résilié : retour à Essentiel même si un chantier est encore marqué Pro.
  assert.equal(effectiveAccountPlanId({ company: { subscriptionStatus: 'canceled', plan: 'pro' }, projects: [{ ...essentielProjects[0], billingPlan: 'pro' }], uid: 'u1' }), 'essentiel');
  // Sans abonnement : formule des chantiers du compte, sinon Essentiel.
  assert.equal(effectiveAccountPlanId({ projects: [{ ...essentielProjects[0], billingPlan: 'pro' }], uid: 'u1' }), 'pro');
  assert.equal(effectiveAccountPlanId({ projects: essentielProjects, uid: 'u1' }), 'essentiel');
  assert.equal(effectiveAccountPlanId(), 'essentiel');
});

test('stockage : mêmes limites que le serveur', () => {
  for (const [id, plan] of Object.entries(BILLING_PLANS)) assert.equal(plan.maxStorageBytes, server.PLAN_LIMITS[id].maxStorageBytes, id);
});

test('comptes : alerte dès 80 %, jamais sans plafond', () => {
  assert.equal(accountsNearLimit({ used: 9, limit: 12 }), null);
  assert.deepEqual(accountsNearLimit({ used: 10, limit: 12 }), { used: 10, limit: 12 });
  assert.equal(accountsNearLimit({ used: null, limit: null }), null);
  assert.equal(accountsNearLimit(undefined), null);
});

test('paiement en retard : formule gardée pendant le délai de grâce, comme le serveur', () => {
  const company = offset => ({ plan: 'pro', subscriptionStatus: 'past_due', graceUntil: { toMillis: () => Date.now() + offset } });
  for (const offset of [60_000, -60_000]) assert.equal(companyBillingPlanId(company(offset)), server.companyPlanId(company(offset)));
  assert.equal(companyBillingPlanId(company(60_000)), 'pro');
  assert.equal(companyBillingPlanId(company(-60_000)), 'essentiel');
});

test('Équipe, Pro et Entreprise : plafonds, rôles et anciens Pro sans limite', () => {
  assert.deepEqual(['essentiel', 'equipe', 'pro', 'entreprise'].map(id => BILLING_PLANS[id].maxAccounts), [6, 12, 30, 75]);
  for (const id of ['essentiel', 'equipe', 'pro', 'entreprise', null]) {
    assert.equal(hasFullPlan(id), id !== 'essentiel' && id !== 'equipe', String(id));
    if (id) assert.equal(hasFullPlan(id), server.isFullPlan(id));
    if (id) assert.deepEqual([...allowedTerrainRoles(id)], [...server.allowedTerrainRoles(id)], id);
  }
  assert.equal(server.accountLimit('pro', {}), null, 'souscrit avant les plafonds');
  assert.equal(server.accountLimit('pro', { offersVersion: server.OFFERS_VERSION }), 30);
  assert.equal(server.accountLimit('pro', { offersVersion: server.OFFERS_VERSION, accountLimit: 40 }), 40);
  assert.equal(server.accountLimit('equipe', {}), 12);
  assert.equal(server.accountLimit('entreprise', { accountLimit: 120 }), 120, 'sur devis');
  const owned = billingPlan => ({ createdByUid: 'u1', billingPlan });
  const mixed = [owned('equipe'), owned('entreprise'), owned('essentiel')];
  assert.equal(accountBillingPlanId(mixed, { uid: 'u1' }), 'entreprise');
  assert.equal(server.accountPlanId(mixed), 'entreprise');
});

test('formule conseillée : la plus petite qui lève la limite', () => {
  assert.equal(suggestedPlanId(BILLING_ACTIONS.CREATE_PROJECT, 'essentiel'), 'equipe');
  assert.equal(suggestedPlanId(BILLING_ACTIONS.CREATE_TEAM, 'essentiel'), 'pro');
  assert.equal(suggestedPlanId(BILLING_ACTIONS.DELEGATE_ADMIN, 'equipe'), 'pro');
  assert.equal(suggestedPlanId(BILLING_ACTIONS.ADD_ACCOUNT, 'equipe'), 'pro');
  assert.equal(suggestedPlanId(BILLING_ACTIONS.ADD_ACCOUNT, 'pro'), 'entreprise');
  assert.equal(suggestedPlanId(BILLING_ACTIONS.ADD_ACCOUNT, 'entreprise'), 'entreprise');
});

test('délais de paiement des CGU alignés sur le serveur', () => {
  assert.deepEqual({ ...PAYMENT_GRACE_DAYS }, { ...server.PAYMENT_GRACE_DAYS });
});

// Les CGU annoncent ces limites et ce délai : ils doivent rester ceux du serveur.
test('stockage et délai de choix annoncés identiques à ceux du serveur', async () => {
  const { readFile } = await import('node:fs/promises');
  const client = await import('./billingPlans.js');
  const { createRequire } = await import('node:module');
  const server = createRequire(import.meta.url)('../../functions/billingPlans.js');
  for (const plan of ['essentiel', 'equipe', 'pro', 'entreprise']) {
    assert.equal(client.BILLING_PLANS[plan].maxStorageBytes, server.PLAN_LIMITS[plan].maxStorageBytes);
  }
  const lock = await readFile(new URL('../../functions/projectLock.js', import.meta.url), 'utf8');
  assert.equal(Number(lock.match(/PROJECT_CHOICE_DAYS = (\d+);/)[1]), client.PROJECT_CHOICE_DAYS);
});
