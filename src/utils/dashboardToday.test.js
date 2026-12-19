import assert from 'node:assert/strict';
import test from 'node:test';
import { DASHBOARD_PROFILES, buildTodayDashboard, dashboardProfile } from './dashboardToday.js';

const ALL = ['planning', 'reclamations', 'requests', 'pointage', 'workers', 'tools', 'security', 'accounts'];
const rights = list => module => list.includes(module);
const LOADED = {
  reclamationsOpen: 9, rdvToday: 3, rdvOverdue: 2, reclamationsUrgent: 1, requestsPending: 4, requestsUrgent: 1,
  pointagesToReview: 5, membershipsPending: 2, toolsFlagged: 1, myPointagesRejected: 1, mySignatures: 1, myPhoneRequests: 1,
};
const modulesOf = view => [...view.kpis, ...view.actions, ...view.shortcuts].map(item => item.module);

test('profil : gestion = pilotage, rôle terrain = terrain, sinon annexe', () => {
  assert.equal(dashboardProfile({ isManager: true, isFieldWorker: true }), DASHBOARD_PROFILES.PILOTAGE);
  assert.equal(dashboardProfile({ isFieldWorker: true }), DASHBOARD_PROFILES.TERRAIN);
  assert.equal(dashboardProfile({}), DASHBOARD_PROFILES.ANNEXE);
});

test('pilotage chargé : 4 indicateurs, actions triées par urgence, aucune ligne à 0', () => {
  const view = buildTodayDashboard({ profile: 'pilotage', canAccess: rights(ALL), isAdmin: true, counts: LOADED });
  assert.deepEqual(view.kpis.map(kpi => kpi.id), ['reclamationsOpen', 'rdvToday', 'requestsPending', 'pointagesToReview']);
  assert.equal(view.actions[0].severity, 'high');
  assert.ok(view.actions.every(action => action.count > 0));
  assert.equal(view.actions.find(action => action.id === 'requestsPending').count, 3, 'hors demandes urgentes');
  assert.ok(view.actions.some(action => action.id === 'membershipsPending'));
  assert.equal(view.calm, false);
});

test('pilotage tout à 0 : état calme, raccourcis, indicateurs à 0 conservés', () => {
  const view = buildTodayDashboard({ profile: 'pilotage', canAccess: rights(ALL), isAdmin: true, counts: {} });
  assert.equal(view.actions.length, 0);
  assert.equal(view.calm, true);
  assert.equal(view.kpis.length, 4);
  assert.deepEqual(view.shortcuts.map(item => item.id), ['planning', 'reclamations', 'pointage']);
});

test('chef d’équipe (non administrateur) : pas de validation d’adhésion', () => {
  const view = buildTodayDashboard({ profile: 'pilotage', canAccess: rights(ALL), isAdmin: false, counts: LOADED });
  assert.ok(!view.actions.some(action => action.id === 'membershipsPending'));
});

test('compte annexe Réclamations + Planning : rien hors droits, aucune validation', () => {
  const view = buildTodayDashboard({ profile: 'annexe', canAccess: rights(['reclamations', 'planning']), counts: LOADED });
  assert.ok(modulesOf(view).every(module => ['reclamations', 'planning'].includes(module)));
  assert.deepEqual(view.kpis.map(kpi => kpi.id), ['reclamationsOpen', 'rdvToday']);
  assert.deepEqual(view.actions.map(action => action.id), ['rdvOverdue', 'reclamationsUrgent', 'rdvToday']);
  assert.deepEqual(view.shortcuts.map(item => item.id), ['planning', 'reclamations']);
});

test('compagnon : ses actions seulement, aucun indicateur ni validation', () => {
  const view = buildTodayDashboard({
    profile: 'terrain', canAccess: rights(['planning', 'requests', 'reclamations', 'pointage', 'security']), counts: LOADED,
  });
  assert.equal(view.kpis.length, 0);
  assert.deepEqual(view.actions.map(action => action.id).sort(), ['myPointagesRejected', 'mySignatures']);
  assert.ok(!modulesOf(view).includes('workers'), 'demande de numéro : onglet Équipes hors droits');
});

test('un module retiré des droits disparaît des indicateurs, actions et raccourcis', () => {
  for (const removed of ALL) {
    const view = buildTodayDashboard({
      profile: 'pilotage', canAccess: rights(ALL.filter(module => module !== removed)), isAdmin: true, counts: LOADED,
    });
    assert.ok(!modulesOf(view).includes(removed), removed);
  }
});

test('compteurs invalides ou négatifs : traités comme 0', () => {
  const view = buildTodayDashboard({
    profile: 'pilotage', canAccess: rights(ALL), isAdmin: true, counts: { rdvOverdue: -2, requestsPending: 'x', pointagesToReview: 2.7 },
  });
  assert.deepEqual(view.actions.map(action => [action.id, action.count]), [['pointagesToReview', 2]]);
});
