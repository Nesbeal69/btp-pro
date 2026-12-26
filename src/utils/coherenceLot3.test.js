import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createSubmitLock } from './submitLock.js';
import { mergeLiveProfile } from './liveProfile.js';
import { historyReads, liveSince, mergeReads, olderMonths, periodState, weekPeriod } from './recordHistory.js';
import { openPointageSpecs, planSpecs, pointageSpecs } from './recordQueries.js';
import { filterProjectReclamationsForTeams, isProjectWideReclamation } from './projectScope.js';
import { isUrgent } from './urgency.js';
import { reclamationCounts } from './reclamations.js';
import { loanOverdue } from '../components/equipment/equipmentModel.js';

const since = '2026-11-01';
const spec = [['projectCode', '==', 'A']];

test('21 : un double appui n’enregistre qu’une fois, puis l’action redevient possible', async () => {
  const lock = createSubmitLock();
  let saved = 0;
  let finish;
  const task = () => new Promise(resolve => { finish = resolve; }).then(() => { saved += 1; });
  const first = lock('request', task);
  await lock('request', task);
  finish();
  await first;
  assert.equal(saved, 1);
  await assert.rejects(lock('request', async () => { throw new Error('réseau'); }));
  assert.equal(await lock('request', async () => 'ok'), 'ok');
});

test('31 : droits et statut en direct ; chantier actif et langue de l’appareil gardés', () => {
  const current = { uid: 'u1', firestoreId: 'u1', email: 'a@exemple.fr', activeChantierCode: 'A', projectCode: 'A', language: 'fr', canViewTools: true, accountTier: 'pro' };
  const next = mergeLiveProfile(current, 'u1', { status: 'approved', activeChantierCode: 'B', projectCode: 'B', language: 'en', canViewTools: false });
  assert.deepEqual([next.canViewTools, next.accountTier, next.activeChantierCode, next.projectCode, next.language, next.email], [false, undefined, 'A', 'A', 'fr', 'a@exemple.fr']);
  assert.equal(mergeLiveProfile(null, 'u1', {}), null); // déconnecté entre-temps
  assert.equal(mergeLiveProfile(current, 'u2', { canViewTools: false }), current);
});

test('5 : période en direct et mois anciens', () => {
  assert.equal(liveSince('2026-12-25'), '2026-11-01');
  assert.equal(liveSince('2026-02-03'), '2025-12-01');
  assert.deepEqual(olderMonths({ from: '2026-08-31', to: '2026-12-05' }, since), ['2026-08', '2026-09', '2026-10']);
  assert.deepEqual(olderMonths({ from: '2025-12-29', to: '2026-01-04' }, since), ['2025-12', '2026-01']);
  assert.deepEqual(olderMonths(weekPeriod({ year: 2026, week: 52 }), since), []);
  assert.deepEqual(historyReads([spec], { since, months: ['2026-06'] }).map(JSON.parse), [
    [...spec, ['date', '>=', since]],
    [...spec, ['date', '>=', '2026-06-01'], ['date', '<', '2026-07-01']],
  ]);
});

test('5 : une période n’est prête que si toutes ses lectures ont répondu', () => {
  const period = { from: '2026-10-26', to: '2026-11-01' };
  const [live, october] = historyReads([spec], { since, months: ['2026-10'] });
  assert.equal(periodState({ [live]: { documents: [] } }, [spec], period, since), 'loading');
  assert.equal(periodState({ [live]: { documents: [] }, [october]: { documents: [], error: true } }, [spec], period, since), 'error');
  const values = { [live]: { documents: [{ firestoreId: 'a' }, { firestoreId: 'b' }] }, [october]: { documents: [{ firestoreId: 'b' }] }, ancien: { documents: [{ firestoreId: 'x' }] } };
  assert.equal(periodState(values, [spec], period, since), 'ready');
  assert.deepEqual(mergeReads(values, [live, october]).map(item => item.firestoreId), ['a', 'b']);
});

test('5 : chaque lecture datée ou triée a son index', async () => {
  const { indexes } = JSON.parse(await readFile(new URL('../../firestore.indexes.json', import.meta.url), 'utf8'));
  const known = new Set(indexes.map(index => `${index.collectionGroup}:${index.fields.map(field => field.fieldPath).join(',')}`));
  const roles = [{ isAdmin: true }, { canViewAll: true }, { isTeamLead: true, teamId: 't' }, { teamId: 't' }, {}]
    .map(role => ({ projectCode: 'A', userId: 1, userUid: 'u', ...role }));
  for (const role of roles) {
    const reads = [
      ...historyReads(planSpecs(role), { since }).map(read => ['plans', read]),
      ...historyReads(pointageSpecs(role), { since, openSpecs: openPointageSpecs(role) }).map(read => ['pointages', read]),
    ];
    for (const [name, read] of reads) {
      const constraints = JSON.parse(read);
      if (constraints.every(([, op]) => ['==', 'in'].includes(op))) continue; // égalités seules : index simples
      assert.ok(known.has(`${name}:${constraints.map(([field]) => field).join(',')}`), `${name} ${read}`);
    }
  }
});

test('19 : la réclamation de chantier est affichée à toutes les équipes', () => {
  const site = { projectCode: 'A', scopeType: 'project', teamId: null, targetTeamIds: [] };
  const other = { projectCode: 'A', scopeType: 'team', teamId: 'b', targetTeamIds: ['b'] };
  assert.deepEqual([site, other, { ...site, teamId: 'b' }].map(isProjectWideReclamation), [true, false, false]);
  for (const strictTeam of [true, false]) {
    assert.deepEqual(filterProjectReclamationsForTeams([site, other], { projectCode: 'A', teamIds: ['a'], strictTeam }), [site]);
  }
});

test('29 : l’accueil et Réclamations comptent les mêmes urgences', () => {
  const list = ['Critique', 'Urgent', 'Normal', undefined].map(urgency => ({ urgency, status: 'À faire' }));
  assert.equal(list.filter(isUrgent).length, 2);
  assert.equal(reclamationCounts(list, '2026-12-25').urgent, 2);
});

test('30 : aucune date du jour calculée en UTC dans les écrans et les fonctions', async () => {
  assert.equal(loanOverdue({ dueAt: '2026-12-24' }, '2026-12-25'), true);
  for (const file of ['src/App.jsx', 'src/AppShell.jsx', 'src/hooks/useGuestState.js', 'src/utils/browserState.js', 'src/components/AccessDecisionSheet.jsx', 'src/components/equipment/equipmentModel.js',
    'src/components/equipment/EquipmentSheets.jsx', 'src/utils/accessDecision.js', 'functions/projectAdmin.js', 'functions/equipmentAdmin.js']) {
    const source = await readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)|now\(\)\.toISOString\(\)\.slice\(0, 10\)/, file);
  }
});

test('20 : demande de numéro à un collègue sans numéro interne, rattachée par son compte', async () => {
  const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
  assert.match(app, /targetUserId: workerId \?\? null/, 'Firestore refuse une valeur undefined');
  assert.match(app, /req\.targetUid\s*\? req\.targetUid === authUserUid/, 'jamais null === null');
});

test('connexion : la purge et la préparation du cache passent toujours avant, dans App.jsx', async () => {
  const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
  const inOrder = (start, end, steps) => {
    const from = app.indexOf(start);
    const body = app.slice(from, app.indexOf(end, from));
    assert.ok(from > 0 && body, start);
    const positions = steps.map(step => { const at = body.indexOf(step); assert.ok(at >= 0, step); return at; });
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b), start);
  };
  inOrder('onAuthStateChanged(auth, async user', 'setLoadingUser(false);\n        }\n      });', [
    'localData.claim(user.uid) : localSession.localData.release()', 'if (signupBusyRef.current) return;', 'await localDataReady;',
    'await signOut(auth);', 'await followProfile(user)', 'setCurrentUser({',
  ]);
  inOrder('const prepareSession = async', 'const handleGoogle = async', ['setPersistence(', 'localData.prepare(stayConnected)', "removeLocalStorage('loginTimestamp')"]);
  inOrder('const handleGoogle = async', 'const handleGoogleCancel', ['await prepareSession()', 'await openGoogleSignIn(']);
  inOrder('const choices = takeGoogleReturn()', 'setGoogleChecked(true)', ['setPersistence(', 'localData.prepare(choices.stay)', 'await finishGoogleSignIn()']);
  assert.match(app, /if \(!firebaseReady \|\| !googleChecked\) return undefined;/, 'suivi de session après le retour de Google');
  inOrder('const handleLogin = async', 'const handleForgotPassword', ['await prepareSession()', 'signInWithEmailAndPassword(', 'getDoc(']);
  inOrder('const handleRegister = async', 'const handleLogout', ['localData.prepare(', 'createUserWithEmailAndPassword(', 'registrationBatch.commit()']);
});
