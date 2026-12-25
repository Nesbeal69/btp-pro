import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  FieldPath,
} from 'firebase/firestore';
import { presetLayout, toStoredPreferences } from '../src/utils/dashboardLayout.js';
import { securityAuthorName } from '../src/utils/securityTalks.js';

const projectId = 'demo-btp-pro-team-rules-test';
const projectCode = 'SITE-1';
const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
let testEnv;

const membership = ({
  uid,
  userIdNum,
  role = 'member',
  terrainRole = 'compagnon',
  teamId,
  canManageEquipment = false,
  canDispatchReclamations = false,
  allowedTeamIds = [],
}) => ({
  userUid: uid,
  projectCode,
  status: 'approved',
  chantierRole: role,
  terrainRole,
  userIdNum,
  canManageEquipment,
  canDispatchReclamations,
  allowedTeamIds,
  ...(teamId ? { teamId } : {}),
});

test.before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules },
  });
});

test.after(async () => {
  await testEnv?.cleanup();
});

test.beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const users = [
      ['admin-a', 100, 'admin'],
      ['lead-a', 201, 'chef_equipe'],
      ['lead-b', 202, 'chef_equipe'],
      ['worker-a', 301, 'compagnon'],
      ['worker-b', 302, 'compagnon'],
      ['dispatcher-a', 304, 'compagnon'],
      ['equipment-manager', 305, 'compagnon'],
      ['worker-c', 306, 'compagnon'],
      ['chat-member', 408, 'compagnon'],
      ['direction-office', 409, 'bureau_coordination'],
      ['company-admin', 401, 'compagnon'],
      ['company-admin-other', 404, 'compagnon'],
      ['conductor-a', 402, 'compagnon'],
      ['conductor-b', 403, 'compagnon'],
      ['pending-member', 406, 'compagnon'],
      ['rejected-member', 407, 'compagnon'],
    ];
    const companyProfiles = {
      'company-admin': { companyId: 'company-a', companyRole: 'company_admin' },
      'company-admin-other': { companyId: 'company-b', companyRole: 'company_admin' },
      'conductor-a': { companyId: 'company-a', companyRole: 'conducteur_travaux' },
      'conductor-b': { companyId: 'company-a', companyRole: 'conducteur_travaux' },
    };

    for (const [uid, userIdNum, terrainRole] of users) {
      await setDoc(doc(db, 'users', uid), {
        uid,
        status: 'approved',
        userIdNum,
        ...(uid === 'worker-a' ? { firstName: 'Worker', name: 'A' } : {}),
        ...(companyProfiles[uid] || {}),
        activeChantierCode: projectCode,
        canViewPlanning: true,
        canViewRequests: true,
        canViewReclamations: true,
        canViewWorkers: true,
        canViewTools: !['chat-member', 'direction-office'].includes(uid),
        canViewPointage: true,
        ...(uid === 'dispatcher-a' ? { canAddReclamation: true } : {}),
      });
      await setDoc(doc(db, 'chantier_members', `${uid}_${projectCode}`), membership({
        uid,
        userIdNum,
        role: uid === 'admin-a' ? 'admin' : 'member',
        terrainRole,
        teamId: uid === 'lead-a' || uid === 'worker-a'
          || uid === 'dispatcher-a'
          || uid === 'equipment-manager'
          || uid === 'chat-member'
          ? 'team-a'
          : uid === 'lead-b' || uid === 'worker-b'
            ? 'team-b'
            : uid === 'worker-c'
              ? 'team-c'
            : undefined,
        canManageEquipment: uid === 'equipment-manager',
        canDispatchReclamations: uid === 'dispatcher-a',
        allowedTeamIds: uid === 'dispatcher-a' ? ['team-a', 'team-b'] : [],
      }));
    }

    await setDoc(doc(db, 'chantiers', projectCode), {
      code: projectCode,
      mode: 'company',
      companyId: 'company-a',
      ownerId: 'conductor-a',
      conductorIds: ['conductor-a'],
      createdByUid: 'conductor-a',
      billingPlan: 'pro',
    });
    await setDoc(doc(db, 'chantiers', 'SITE-2'), {
      code: 'SITE-2',
      mode: 'company',
      companyId: 'company-a',
      ownerId: 'conductor-a',
      conductorIds: ['conductor-a'],
      createdByUid: 'conductor-a',
      billingPlan: 'pro',
    });
    for (const [uid, status] of [
      ['pending-member', 'pending'],
      ['rejected-member', 'rejected'],
    ]) {
      await setDoc(doc(db, 'chantier_members', `${uid}_${projectCode}`), {
        ...membership({ uid, userIdNum: uid === 'pending-member' ? 406 : 407 }),
        status,
      });
    }

    await setDoc(doc(db, 'chantier_teams', 'team-a'), {
      projectCode,
      name: 'Ã‰quipe A',
      createdByUid: 'admin-a',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'chantier_teams', 'team-b'), {
      projectCode,
      name: 'Ã‰quipe B',
      createdByUid: 'admin-a',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'chantier_teams', 'team-c'), {
      projectCode,
      name: 'Ã‰quipe C',
      createdByUid: 'admin-a',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    for (const [talkId, shareScope, teamId] of [
      ['security-all', 'all', null],
      ['security-team-a', 'team', 'team-a'],
      ['security-team-b', 'team', 'team-b'],
    ]) {
      await setDoc(doc(db, 'chantiers', projectCode, 'securityTalks', talkId), {
        projectCode,
        title: `Causerie ${talkId}`,
        meetingDate: '2026-01-15',
        summary: 'Rappel des consignes de prÃ©vention.',
        attendees: [{ uid: 'worker-a', name: 'Worker A' }],
        shareScope,
        teamId,
        authorUid: 'worker-a',
        authorName: 'Worker A',
        createdAt: new Date('2026-01-15T10:00:00.000Z'),
        ...(talkId === 'security-all' ? { legacyMetadata: 'preserve-on-read' } : {}),
      });
    }

    for (const [channelId, channelType, teamId] of [
      ['general', 'general', null],
      ['team-a', 'team', 'team-a'],
      ['team-b', 'team', 'team-b'],
      ['team-c', 'team', 'team-c'],
    ]) {
      await setDoc(doc(db, 'chantiers', projectCode, 'chatChannels', channelId), {
        projectCode,
        channelId,
        channelType,
        teamId,
      });
      await setDoc(doc(
        db,
        'chantiers',
        projectCode,
        'chatChannels',
        channelId,
        'messages',
        `${channelId}-message`
      ), {
        text: `Message ${channelId}`,
        authorUid: 'worker-a',
        authorName: 'Worker A',
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
      });
    }

    const scopedRecords = [
      ['requests', 'request-a', 'team-a', 'team'],
      ['requests', 'request-b', 'team-b', 'team'],
      ['reclamations', 'reclamation-a', 'team-a', 'team'],
      ['reclamations', 'reclamation-b', 'team-b', 'team'],
      ['pointages', 'pointage-a', 'team-a', 'team'],
      ['pointages', 'pointage-b', 'team-b', 'team'],
      ['plans', 'plan-a', 'team-a', 'team'],
      ['plans', 'plan-b', 'team-b', 'team'],
      ['notifications', 'notification-a', 'team-a', 'team'],
      ['notifications', 'notification-b', 'team-b', 'team'],
    ];

    for (const [collectionName, id, teamId, scopeType] of scopedRecords) {
      const base = {
        projectCode,
        teamId,
        scopeType,
        createdByUid: 'admin-a',
      };
      if (collectionName === 'requests') {
        const owner = teamId === 'team-b' ? ['worker-b', 302] : ['worker-a', 301];
        Object.assign(base, { requesterUid: owner[0], requesterId: owner[1], status: 'En attente' });
      } else if (collectionName === 'reclamations') {
        Object.assign(base, {
          createdByUid: id === 'reclamation-a' ? 'worker-a' : 'worker-b',
          createdBy: id === 'reclamation-a' ? 'Worker A' : 'Worker B',
        });
      } else if (collectionName === 'pointages') {
        const owner = teamId === 'team-b' ? ['worker-b', 302] : ['worker-a', 301];
        Object.assign(base, { userUid: owner[0], userId: owner[1], date: '2026-01-05', isValidated: false });
      } else if (collectionName === 'plans') {
        Object.assign(base, {
          targetUserId: 'all',
          targetUserIds: ['all'],
        });
      } else if (collectionName === 'notifications') {
        Object.assign(base, {
          targetUserId: 'all',
          tabName: 'planning',
          read: false,
        });
      }
      await setDoc(doc(db, collectionName, id), base);
    }

    await setDoc(doc(db, 'reclamations', 'reclamation-multi'), {
      projectCode,
      teamId: 'team-a',
      targetTeamIds: ['team-a', 'team-b'],
      scopeType: 'team',
      createdByUid: 'admin-a',
      createdBy: 'Admin',
    });
    await setDoc(doc(db, 'reclamations', 'reclamation-c'), {
      projectCode,
      teamId: 'team-c',
      targetTeamIds: ['team-c'],
      scopeType: 'team',
      createdByUid: 'admin-a',
      createdBy: 'Admin',
    });
    await setDoc(doc(db, 'notifications', 'notification-reclamation-b'), {
      projectCode,
      teamId: 'team-b',
      scopeType: 'team',
      createdByUid: 'admin-a',
      targetUserId: 'all',
      tabName: 'reclamations',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'notification-user-lead-a'), {
      projectCode,
      teamId: null,
      scopeType: 'user',
      createdByUid: 'admin-a',
      targetUserId: 201,
      tabName: 'planning',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'notification-user-admin'), {
      projectCode,
      teamId: null,
      scopeType: 'user',
      createdByUid: 'admin-a',
      targetUserId: 100,
      tabName: 'planning',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'notification-user-other'), {
      projectCode,
      teamId: null,
      scopeType: 'user',
      createdByUid: 'admin-a',
      targetUserId: 202,
      tabName: 'planning',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'notification-user-all'), {
      projectCode,
      teamId: null,
      scopeType: 'user',
      createdByUid: 'admin-a',
      targetUserId: 'all',
      tabName: 'planning',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'notification-user-team'), {
      projectCode,
      teamId: 'team-a',
      scopeType: 'user',
      createdByUid: 'admin-a',
      targetUserId: 201,
      tabName: 'planning',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'notification-user-uid-mismatch'), {
      projectCode,
      teamId: null,
      scopeType: 'user',
      createdByUid: 'admin-a',
      targetUserId: 301,
      targetUserUid: 'worker-b',
      tabName: 'planning',
      read: false,
    });

    await setDoc(doc(db, 'plans', 'plan-a-targeted'), {
      projectCode,
      teamId: 'team-a',
      scopeType: 'team',
      createdByUid: 'admin-a',
      targetUserId: 301,
      targetUserIds: [301],
    });
    await setDoc(doc(db, 'plans', 'plan-user-legacy'), {
      projectCode,
      scopeType: null,
      teamId: null,
      targetUserId: 201,
      targetUserIds: [201],
    });
    await setDoc(doc(db, 'plans', 'plan-user-targeted'), {
      projectCode,
      scopeType: 'user',
      teamId: null,
      targetUserId: 301,
      targetUserIds: [301],
    });
    await setDoc(doc(db, 'plans', 'plan-user-all-invalid'), {
      projectCode,
      scopeType: 'user',
      teamId: null,
      targetUserId: 'all',
      targetUserIds: ['all'],
    });
    await setDoc(doc(db, 'requests', 'request-own-legacy'), {
      projectCode,
      requesterUid: 'lead-a',
      requesterId: 201,
      status: 'En attente',
    });
    await setDoc(doc(db, 'requests', 'request-other-legacy'), {
      projectCode,
      requesterUid: 'worker-b',
      requesterId: 302,
      status: 'En attente',
    });
    await setDoc(doc(db, 'pointages', 'pointage-own-legacy'), {
      projectCode,
      userId: 201,
      isValidated: false,
    });
    await setDoc(doc(db, 'pointages', 'pointage-own-uid-legacy'), {
      projectCode,
      userUid: 'lead-a',
      isValidated: false,
    });
    await setDoc(doc(db, 'pointages', 'pointage-other-legacy'), {
      projectCode,
      userUid: 'worker-b',
      userId: 302,
      isValidated: false,
    });

    await setDoc(doc(db, 'equipment', 'tool-a'), {
      projectCode,
      teamId: 'team-a',
      id: 'TOOL-A',
      assignedTo: 'Worker A',
      status: 'Disponible',
    });
    await setDoc(doc(db, 'equipment', 'tool-b'), {
      projectCode,
      teamId: 'team-b',
      id: 'TOOL-B',
      assignedTo: 'Worker B',
      status: 'Disponible',
    });
    await setDoc(doc(db, 'equipment', 'tool-legacy'), {
      projectCode,
      id: 'TOOL-LEGACY',
      assignedTo: 'DÃ©pÃ´t Central',
      status: 'Disponible',
    });
    await setDoc(doc(db, 'equipment', 'tool-assigned-legacy'), {
      projectCode,
      id: 'TOOL-ASSIGNED-LEGACY',
      assignedUserId: 'worker-c',
      assignedTo: 'Worker C',
      status: 'Disponible',
    });
    await setDoc(doc(db, 'equipment', 'tool-site-2'), {
      projectCode: 'SITE-2',
      id: 'TOOL-SITE-2',
      assignedTo: 'DÃ©pÃ´t Central',
      status: 'Disponible',
    });
    await setDoc(doc(db, 'chantier_teams', 'team-site-2'), {
      projectCode: 'SITE-2',
      name: 'Ã‰quipe hors pÃ©rimÃ¨tre',
      createdByUid: 'conductor-a',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'plans', 'plan-site-2'), {
      projectCode: 'SITE-2',
      scopeType: 'team',
      teamId: 'team-site-2',
      targetUserId: 'all',
      createdByUid: 'conductor-a',
    });

    await setDoc(doc(db, 'plans', 'plan-global'), {
      projectCode,
      scopeType: 'project',
      isGlobalAdminBroadcast: true,
      teamId: null,
      createdByUid: 'admin-a',
      targetUserId: 'all',
      targetUserIds: ['all'],
    });
    await setDoc(doc(db, 'notifications', 'notification-global'), {
      projectCode,
      scopeType: 'project',
      isGlobalAdminBroadcast: true,
      teamId: null,
      createdByUid: 'admin-a',
      targetUserId: 'all',
      tabName: 'planning',
      read: false,
    });
    await setDoc(doc(db, 'plans', 'plan-legacy'), {
      projectCode,
      targetUserId: 'all',
      targetUserIds: ['all'],
    });
    await setDoc(doc(db, 'reclamations', 'reclamation-legacy'), {
      projectCode,
      createdBy: 'Ancien document',
    });
  });
});

test('FCM token ownership prevents takeover and permits registration after owner deletion', async () => {
  const first = testEnv.authenticatedContext('worker-a').firestore();
  const second = testEnv.authenticatedContext('worker-b').firestore();
  const payload = uid => ({
    token: 'shared-device-token', userId: uid, userAgent: 'test', updatedAt: serverTimestamp(),
  });
  const firstToken = doc(first, 'fcmTokens', 'shared-device-token');
  const secondToken = doc(second, 'fcmTokens', 'shared-device-token');
  await assertSucceeds(setDoc(firstToken, payload('worker-a')));
  await assertFails(setDoc(secondToken, payload('worker-b'), { merge: true }));
  await assertFails(deleteDoc(secondToken));
  await assertSucceeds(deleteDoc(firstToken));
  await assertSucceeds(setDoc(secondToken, payload('worker-b'), { merge: true }));
});

test('rehab is restricted to the designated account and signed tasks are immutable', async () => {
  const ownerId = 'rehab-owner';
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'users', ownerId), { status: 'approved' });
    await setDoc(doc(db, 'chantier_members', `${ownerId}_${projectCode}`), membership({ uid: ownerId, userIdNum: 999, role: 'admin' }));
  });
  // Le droit vient du jeton, plus d'un identifiant personnel écrit dans les règles.
  await assertFails(setDoc(doc(testEnv.authenticatedContext(ownerId).firestore(),
    'chantiers', projectCode, 'rehabQuitusModels', 'm0'), { payload: { id: 'm0', nom: 'Sans droit', sections: [] } }));
  const owner = testEnv.authenticatedContext(ownerId, { rehab: true }).firestore();
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  const worker = testEnv.authenticatedContext('worker-a').firestore();
  const outsider = testEnv.authenticatedContext('pending-member').firestore();
  const modelPath = ['chantiers', projectCode, 'rehabQuitusModels', 'm1'];
  const housingPath = ['chantiers', projectCode, 'rehabHousing', 'h1'];
  const taskPath = [...housingPath, 'tasks', 't1'];
  const model = { payload: { id: 'm1', nom: 'Test', sections: [] } };
  await assertFails(setDoc(doc(worker, ...modelPath), model));
  await assertFails(setDoc(doc(admin, ...modelPath), model));
  await assertSucceeds(setDoc(doc(owner, ...modelPath), model));
  await assertFails(getDoc(doc(worker, ...modelPath)));
  await assertFails(getDoc(doc(admin, ...modelPath)));
  await assertSucceeds(getDoc(doc(owner, ...modelPath)));
  await assertFails(getDoc(doc(outsider, ...modelPath)));
  await assertFails(setDoc(doc(worker, ...housingPath), { payload: { id: 'h1' } }));
  await assertSucceeds(setDoc(doc(owner, ...housingPath), { payload: { id: 'h1' } }));
  const signed = { payload: { id: 't1', quitus: { signePar: 'Locataire', signatureDataUrl: 'signature' } } };
  await assertSucceeds(setDoc(doc(owner, ...taskPath), signed));
  await assertFails(setDoc(doc(worker, ...taskPath), { payload: { id: 't1' } }));
  await assertFails(deleteDoc(doc(worker, ...taskPath)));
  await assertFails(setDoc(doc(owner, ...taskPath), { payload: { id: 't1' } }));
  await assertFails(getDoc(doc(outsider, ...taskPath)));
  await assertFails(getDoc(doc(owner, 'chantiers', 'SITE-2', 'rehabQuitusModels', 'm1')));
});

test('a team lead can read only their team records and explicit project broadcasts', async () => {
  const db = testEnv.authenticatedContext('lead-a').firestore();
  const teamRequests = query(
    collection(db, 'requests'),
    where('projectCode', '==', projectCode),
    where('teamId', '==', 'team-a')
  );
  const teamEquipment = query(
    collection(db, 'equipment'),
    where('projectCode', '==', projectCode),
    where('teamId', '==', 'team-a')
  );
  const otherTeamEquipment = query(
    collection(db, 'equipment'),
    where('projectCode', '==', projectCode),
    where('teamId', '==', 'team-b')
  );
  const teamPlans = query(
    collection(db, 'plans'),
    where('projectCode', '==', projectCode),
    where('scopeType', '==', 'team'),
    where('teamId', '==', 'team-a')
  );
  const ownLegacyPlan = query(
    collection(db, 'plans'),
    where('projectCode', '==', projectCode),
    where('scopeType', '==', null),
    where('teamId', '==', null),
    where('targetUserId', '==', 201)
  );
  const ownLegacyRequests = query(
    collection(db, 'requests'),
    where('projectCode', '==', projectCode),
    where('requesterId', '==', 201)
  );
  const teamReclamations = query(
    collection(db, 'reclamations'),
    where('projectCode', '==', projectCode),
    where('scopeType', '==', 'team'),
    where('teamId', '==', 'team-a')
  );
  const teamPointages = query(
    collection(db, 'pointages'),
    where('projectCode', '==', projectCode),
    where('teamId', '==', 'team-a')
  );
  const ownLegacyPointages = query(
    collection(db, 'pointages'),
    where('projectCode', '==', projectCode),
    where('userId', '==', 201)
  );
  const ownUidPointages = query(
    collection(db, 'pointages'),
    where('projectCode', '==', projectCode),
    where('userUid', '==', 'lead-a')
  );
  const globalPlans = query(
    collection(db, 'plans'),
    where('projectCode', '==', projectCode),
    where('scopeType', '==', 'project'),
    where('isGlobalAdminBroadcast', '==', true),
    where('teamId', '==', null),
    where('targetUserId', '==', 'all')
  );
  const teamNotifications = query(
    collection(db, 'notifications'),
    where('projectCode', '==', projectCode),
    where('tabName', '==', 'planning'),
    where('scopeType', '==', 'team'),
    where('teamId', '==', 'team-a'),
    where('targetUserId', '==', 'all')
  );
  const globalNotifications = query(
    collection(db, 'notifications'),
    where('projectCode', '==', projectCode),
    where('tabName', '==', 'planning'),
    where('scopeType', '==', 'project'),
    where('isGlobalAdminBroadcast', '==', true),
    where('teamId', '==', null),
    where('targetUserId', '==', 'all')
  );

  assert.deepEqual((await assertSucceeds(getDocs(teamRequests))).docs.map(snapshot => snapshot.id), ['request-a']);
  assert.deepEqual((await assertSucceeds(getDocs(teamEquipment))).docs.map(snapshot => snapshot.id), ['tool-a']);
  await assertFails(getDocs(otherTeamEquipment));
  await assertFails(getDocs(ownLegacyRequests));
  assert.deepEqual((await assertSucceeds(getDocs(teamPlans))).docs.map(snapshot => snapshot.id).sort(), ['plan-a', 'plan-a-targeted']);
  assert.deepEqual((await assertSucceeds(getDocs(ownLegacyPlan))).docs.map(snapshot => snapshot.id), ['plan-user-legacy']);
  assert.deepEqual((await assertSucceeds(getDocs(teamReclamations))).docs.map(snapshot => snapshot.id).sort(), [
    'reclamation-a',
    'reclamation-multi',
  ]);
  assert.deepEqual((await assertSucceeds(getDocs(teamPointages))).docs.map(snapshot => snapshot.id), ['pointage-a']);
  assert.deepEqual((await assertSucceeds(getDocs(ownLegacyPointages))).docs.map(snapshot => snapshot.id), ['pointage-own-legacy']);
  assert.deepEqual((await assertSucceeds(getDocs(ownUidPointages))).docs.map(snapshot => snapshot.id), ['pointage-own-uid-legacy']);
  assert.deepEqual((await assertSucceeds(getDocs(globalPlans))).docs.map(snapshot => snapshot.id), ['plan-global']);
  assert.deepEqual((await assertSucceeds(getDocs(teamNotifications))).docs.map(snapshot => snapshot.id), ['notification-a']);
  assert.deepEqual((await assertSucceeds(getDocs(globalNotifications))).docs.map(snapshot => snapshot.id), ['notification-global']);

  await assertFails(getDoc(doc(db, 'requests', 'request-b')));
  await assertFails(getDoc(doc(db, 'requests', 'request-other-legacy')));
  await assertFails(getDoc(doc(db, 'plans', 'plan-b')));
  await assertFails(getDoc(doc(db, 'reclamations', 'reclamation-b')));
  await assertSucceeds(getDoc(doc(db, 'reclamations', 'reclamation-multi')));
  await assertFails(getDoc(doc(db, 'reclamations', 'reclamation-c')));
  await assertFails(getDoc(doc(db, 'pointages', 'pointage-b')));
  await assertFails(getDoc(doc(db, 'pointages', 'pointage-other-legacy')));
  await assertFails(getDoc(doc(db, 'equipment', 'tool-b')));
  await assertFails(getDoc(doc(db, 'equipment', 'tool-legacy')));
  await assertFails(getDoc(doc(db, 'notifications', 'notification-b')));
  await assertFails(getDoc(doc(db, 'notifications', 'notification-reclamation-b')));
  await assertFails(getDoc(doc(db, 'plans', 'plan-legacy')));
  await assertFails(getDoc(doc(db, 'reclamations', 'reclamation-legacy')));
  const teamBDb = testEnv.authenticatedContext('lead-b').firestore();
  await assertSucceeds(getDoc(doc(teamBDb, 'reclamations', 'reclamation-multi')));
  await assertFails(getDoc(doc(teamBDb, 'reclamations', 'reclamation-c')));

  const workerBDb = testEnv.authenticatedContext('worker-b').firestore();
  await assertSucceeds(getDoc(doc(workerBDb, 'requests', 'request-other-legacy')));
  await assertSucceeds(getDoc(doc(workerBDb, 'pointages', 'pointage-other-legacy')));
  // Compagnon : plus d'accès aux outils de son équipe qui ne lui sont pas affectés (cloisonnement).
  await assertFails(getDoc(doc(workerBDb, 'equipment', 'tool-b')));
  await assertFails(getDoc(doc(workerBDb, 'equipment', 'tool-a')));

  const workerCDb = testEnv.authenticatedContext('worker-c').firestore();
  await assertSucceeds(getDoc(doc(workerCDb, 'equipment', 'tool-assigned-legacy')));
  await assertFails(getDoc(doc(workerBDb, 'equipment', 'tool-assigned-legacy')));
});

test('individual planning assignments are readable only by the assignee and project admins', async () => {
  const workerADb = testEnv.authenticatedContext('worker-a').firestore();
  const workerBDb = testEnv.authenticatedContext('worker-b').firestore();
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();

  await assertFails(setDoc(doc(adminDb, 'plans', 'plan-user-all-create-invalid'), {
    projectCode,
    createdByUid: 'admin-a',
    scopeType: 'user',
    teamId: null,
    targetUserId: 100,
    targetUserIds: [100, 'all'],
  }));
  await assertSucceeds(getDoc(doc(workerADb, 'plans', 'plan-user-targeted')));
  await assertFails(getDoc(doc(workerBDb, 'plans', 'plan-user-targeted')));
  await assertFails(getDoc(doc(workerADb, 'plans', 'plan-user-all-invalid')));
  await assertFails(getDoc(doc(workerBDb, 'plans', 'plan-user-all-invalid')));
  await assertSucceeds(getDoc(doc(adminDb, 'plans', 'plan-user-targeted')));
  await assertSucceeds(getDoc(doc(adminDb, 'plans', 'plan-user-all-invalid')));
});

test('worker planning listeners use targetUserId in queries within the rules budget', async () => {
  const db = testEnv.authenticatedContext('worker-a').firestore();
  const planQuery = (...constraints) => query(
    collection(db, 'plans'),
    where('projectCode', '==', projectCode),
    ...constraints
  );
  const ids = async firestoreQuery =>
    (await assertSucceeds(getDocs(firestoreQuery))).docs.map(snapshot => snapshot.id).sort();

  assert.deepEqual(await ids(planQuery(
    where('scopeType', '==', 'team'), where('teamId', '==', 'team-a'),
    where('targetUserId', 'in', [301, 'all'])
  )), ['plan-a', 'plan-a-targeted']);
  assert.deepEqual(await ids(planQuery(
    where('scopeType', '==', 'user'), where('targetUserId', 'in', [301])
  )), ['plan-user-targeted']);
  // array-contains n'est pas prouvable par les règles : le client ne doit pas l'utiliser.
  await assertFails(getDocs(planQuery(
    where('scopeType', '==', 'user'), where('targetUserIds', 'array-contains', 301)
  )));
});

test('grouped planning assignments remain readable only by their recipients and can be replaced atomically', async () => {
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  const workerA = testEnv.authenticatedContext('worker-a').firestore();
  const workerB = testEnv.authenticatedContext('worker-b').firestore();
  const makePlan = (id, ids, names) => ({
    projectCode, teamId: null, scopeType: 'user', isGlobalAdminBroadcast: false,
    createdByUid: 'admin-a', date: '2026-03-01', tasksList: [],
    assignmentGroupId: 'group-test', assignedUserIds: ids, assignedUserNames: names,
    targetUserId: id, targetUserIds: [id], targetName: names[ids.indexOf(id)],
  });
  const first = writeBatch(admin);
  first.set(doc(admin, 'plans', 'group-a'), makePlan(301, [301, 302], ['Worker A', 'Worker B']));
  first.set(doc(admin, 'plans', 'group-b'), makePlan(302, [301, 302], ['Worker A', 'Worker B']));
  await assertSucceeds(first.commit());
  for (const [db, id, expected] of [[workerA, 301, 'group-a'], [workerB, 302, 'group-b']]) {
    const result = await assertSucceeds(getDocs(query(collection(db, 'plans'),
      where('projectCode', '==', projectCode), where('scopeType', '==', 'user'),
      where('targetUserId', 'in', [id]))));
    const own = result.docs.find(snapshot => snapshot.id === expected);
    assert.deepEqual(own.data().assignedUserNames, ['Worker A', 'Worker B']);
  }
  await assertFails(getDoc(doc(workerA, 'plans', 'group-b')));
  const replacement = writeBatch(admin);
  replacement.delete(doc(admin, 'plans', 'group-a'));
  replacement.delete(doc(admin, 'plans', 'group-b'));
  replacement.set(doc(admin, 'plans', 'group-new'), makePlan(302, [302], ['Worker B']));
  await assertSucceeds(replacement.commit());
  const updated = await assertSucceeds(getDocs(query(collection(workerB, 'plans'),
    where('projectCode', '==', projectCode), where('scopeType', '==', 'user'),
    where('targetUserId', 'in', [302]))));
  assert.equal(updated.docs.some(snapshot => snapshot.id === 'group-b'), false);
  assert.deepEqual(updated.docs.find(snapshot => snapshot.id === 'group-new').data().assignedUserIds, [302]);
  await assertSucceeds(deleteDoc(doc(admin, 'plans', 'group-new')));
});
test('user-scoped notifications are private, unassigned to teams, and never global', async () => {
  const leadDb = testEnv.authenticatedContext('lead-a').firestore();
  const personalNotifications = query(
    collection(leadDb, 'notifications'),
    where('projectCode', '==', projectCode),
    where('tabName', '==', 'planning'),
    where('scopeType', '==', 'user'),
    where('teamId', '==', null),
    where('targetUserId', '==', 201)
  );
  const result = await assertSucceeds(getDocs(personalNotifications));
  assert.deepEqual(result.docs.map(snapshot => snapshot.id), ['notification-user-lead-a']);
  await assertFails(getDoc(doc(leadDb, 'notifications', 'notification-user-other')));
  await assertFails(getDoc(doc(leadDb, 'notifications', 'notification-user-all')));
  await assertFails(getDoc(doc(leadDb, 'notifications', 'notification-user-team')));
  const workerADb = testEnv.authenticatedContext('worker-a').firestore();
  const workerBDb = testEnv.authenticatedContext('worker-b').firestore();
  await assertFails(getDoc(doc(workerADb, 'notifications', 'notification-user-uid-mismatch')));
  await assertSucceeds(getDoc(doc(workerBDb, 'notifications', 'notification-user-uid-mismatch')));

  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const adminPersonalNotifications = query(
    collection(adminDb, 'notifications'),
    where('projectCode', '==', projectCode),
    where('tabName', '==', 'planning'),
    where('scopeType', '==', 'user'),
    where('teamId', '==', null),
    where('targetUserId', '==', 100)
  );
  const adminResult = await assertSucceeds(getDocs(adminPersonalNotifications));
  assert.deepEqual(adminResult.docs.map(snapshot => snapshot.id), ['notification-user-admin']);
  await assertFails(getDoc(doc(adminDb, 'notifications', 'notification-user-all')));
  await assertFails(getDoc(doc(adminDb, 'notifications', 'notification-user-team')));
});

test('profiles cannot self-assign privileged fields and missing module permissions deny access', async () => {
  const memberDb = testEnv.authenticatedContext('worker-a').firestore();
  await assertFails(updateDoc(doc(memberDb, 'users', 'worker-a'), { companyId: 'company-a' }));
  await assertFails(updateDoc(doc(memberDb, 'users', 'worker-a'), { companyRole: 'company_admin' }));
  await assertFails(updateDoc(doc(memberDb, 'users', 'worker-a'), { canViewPlanning: false }));
  await assertFails(updateDoc(doc(memberDb, 'users', 'worker-a'), { role: 'Admin' }));

  await testEnv.withSecurityRulesDisabled(async context => {
    const userRef = doc(context.firestore(), 'users', 'worker-a');
    await updateDoc(userRef, { canViewPlanning: 'true' });
  });
  await assertFails(getDoc(doc(memberDb, 'plans', 'plan-a')));

  await testEnv.withSecurityRulesDisabled(async context => {
    const userRef = doc(context.firestore(), 'users', 'worker-a');
    await updateDoc(userRef, { canViewPlanning: deleteField() });
  });
  await assertFails(getDoc(doc(memberDb, 'plans', 'plan-a')));
});

test('new member profiles and private contact documents are created atomically without public contacts', async () => {
  const uid = 'new-member';
  const signupId = Date.now();
  const db = testEnv.authenticatedContext(uid).firestore();
  const profile = {
    uid,
    firestoreId: uid,
    id: signupId,
    userIdNum: signupId,
    name: 'Member',
    firstName: 'New',
    sharePhone: true,
    role: 'Employé',
    team: 'Ouvriers',
    status: 'pending',
    projectCode,
    activeChantierCode: projectCode,
    canCreateChantiers: false,
    accountTier: 'member',
    createdChantiersCount: 0,
    joinedAt: '2026-03-01',
    restModeEnabled: true,
    canViewPlanning: false,
    canViewRequests: false,
    canViewReclamations: false,
    canViewWorkers: false,
    canViewTools: false,
    canViewPointage: false,
    canAddReclamation: false,
    canAddRequest: false,
    notifTabs: { planning: false },
    language: 'fr',
  };
  const invalidFields = [
    { companyId: 'company-a' },
    { companyRole: 'company_admin' },
    { role: 'Admin' },
    { role: 'EmployÃ©' },
    { phone: '0612345678' },
    { email: 'public@example.com' },
    { canViewPlanning: 'true' },
    { canViewPlanning: true },
    { canAddRequest: true },
  ];
  for (const [index, fields] of invalidFields.entries()) {
    const invalidUid = `invalid-member-${index}`;
    const invalidDb = testEnv.authenticatedContext(invalidUid).firestore();
    const invalidBatch = writeBatch(invalidDb);
    invalidBatch.set(doc(invalidDb, 'users', invalidUid), {
      ...profile,
      ...fields,
      uid: invalidUid,
      firestoreId: invalidUid,
      id: signupId + index,
      userIdNum: signupId + index,
    });
    invalidBatch.set(doc(invalidDb, 'chantier_members', `${invalidUid}_${projectCode}`), {
      userUid: invalidUid,
      projectCode,
      status: 'pending',
      chantierRole: 'member',
    });
    await assertFails(invalidBatch.commit());
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), profile);
  batch.set(doc(db, 'chantier_members', `${uid}_${projectCode}`), {
    userUid: uid,
    projectCode,
    status: 'pending',
    chantierRole: 'member',
  });
  batch.set(doc(db, 'userPrivateContacts', uid), {
    phone: '0612345678',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'userPrivateEmails', uid), { email: 'new@example.com' });
  await assertSucceeds(batch.commit());

  const publicProfile = await assertSucceeds(getDoc(doc(db, 'users', uid)));
  assert.equal(publicProfile.data().phone, undefined);
  assert.equal(publicProfile.data().email, undefined);
  assert.equal(
    (await assertSucceeds(getDoc(doc(db, 'userPrivateContacts', uid)))).data().phone,
    '0612345678'
  );
  assert.equal(
    (await assertSucceeds(getDoc(doc(db, 'userPrivateEmails', uid)))).data().email,
    'new@example.com'
  );
});

test('dashboard preferences: only the account itself writes a bounded, well-formed value', async () => {
  const prefs = { version: 1, preset: 'custom', order: ['hoursWeek', 'fieldTeam'], hidden: ['fieldTeam'], updatedAt: 1766448000000 };
  await testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'users', 'worker-a'), { role: 'Compagnon' });
  });
  const workerDb = testEnv.authenticatedContext('worker-a').firestore();
  const ref = doc(workerDb, 'users', 'worker-a');
  await assertSucceeds(updateDoc(ref, { dashboardPrefs: prefs }));
  // Valeur réellement écrite par l'accueil V2 (tous les widgets).
  await assertSucceeds(updateDoc(ref, { dashboardPrefs: toStoredPreferences(presetLayout('terrain'), 1766448000002) }));
  for (const invalid of [
    'admin', { ...prefs, order: 'hoursWeek' }, { ...prefs, extra: true }, { ...prefs, order: Array(31).fill('x') },
    { ...prefs, updatedAt: 'now' }, { order: [] },
  ]) await assertFails(updateDoc(ref, { dashboardPrefs: invalid }));
  await assertFails(updateDoc(ref, { dashboardPrefs: prefs, role: 'Admin' }));
  // Colonnes des quitus : même principe, par dossier.
  const quitusColumns = { version: 1, updatedAt: 1766448000000, folders: { 'dossier-1': ['client'] } };
  await assertSucceeds(updateDoc(ref, { quitusColumns }));
  for (const invalid of [{ ...quitusColumns, extra: 1 }, { ...quitusColumns, folders: [] }, 'x', { ...quitusColumns, folders: Object.fromEntries(Array.from({ length: 101 }, (_, index) => [`d${index}`, []])) }]) {
    await assertFails(updateDoc(ref, { quitusColumns: invalid }));
  }
  await assertFails(updateDoc(ref, { quitusColumns, role: 'Admin' }));
  // Modèles de quitus personnels : ajoutés et supprimés un par un, 20 au plus, par leur propriétaire.
  const template = { name: 'Mon modèle', sections: [] };
  await assertSucceeds(updateDoc(ref, new FieldPath('quitusTemplates', 'a-1'), template));
  await assertSucceeds(updateDoc(ref, new FieldPath('quitusTemplates', 'b-2'), template));
  await assertSucceeds(updateDoc(ref, new FieldPath('quitusTemplates', 'a-1'), deleteField()));
  assert.deepEqual(Object.keys((await getDoc(ref)).data().quitusTemplates), ['b-2']);
  await assertFails(updateDoc(ref, { quitusTemplates: 'x' }));
  await assertFails(updateDoc(ref, { quitusTemplates: Object.fromEntries(Array.from({ length: 21 }, (_, index) => [`m${index}`, template])) }));
  await assertFails(updateDoc(doc(testEnv.authenticatedContext('admin-a').firestore(), 'users', 'worker-a'), { quitusTemplates: {} }));
  for (const uid of ['worker-b', 'admin-a']) {
    const otherDb = testEnv.authenticatedContext(uid).firestore();
    await assertFails(updateDoc(doc(otherDb, 'users', 'worker-a'), { dashboardPrefs: { ...prefs, updatedAt: 1766448000001 } }));
  }
});

test('private contacts honor sharing and accepted requests while email remains admin-only', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await updateDoc(doc(db, 'users', 'worker-a'), { sharePhone: false });
    await setDoc(doc(db, 'userPrivateEmails', 'worker-a'), {
      email: 'worker-a@example.com',
    });
  });

  const workerBDb = testEnv.authenticatedContext('worker-b').firestore();
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  await assertFails(getDoc(doc(workerBDb, 'userPrivateContacts', 'worker-a')));
  await assertFails(getDoc(doc(workerBDb, 'userPrivateEmails', 'worker-a')));
  // Coordonnées d'un autre membre : par la Cloud Function updateMemberProfile, jamais depuis le navigateur.
  await assertFails(setDoc(doc(adminDb, 'userPrivateContacts', 'worker-a'), {
    phone: '0612345678',
    updatedAt: serverTimestamp(),
  }));
  await testEnv.withSecurityRulesDisabled(context =>
    setDoc(doc(context.firestore(), 'userPrivateContacts', 'worker-a'), { phone: '0612345678' }));
  await assertSucceeds(getDoc(doc(adminDb, 'userPrivateContacts', 'worker-a')));
  await assertSucceeds(getDoc(doc(adminDb, 'userPrivateEmails', 'worker-a')));

  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'phoneRequests', 'SITE-1_worker-b_worker-a'), {
      projectCode,
      requesterUid: 'worker-b',
      targetUid: 'worker-a',
      status: 'accepted',
    });
  });
  await assertSucceeds(getDoc(doc(workerBDb, 'userPrivateContacts', 'worker-a')));

  await testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'users', 'worker-a'), {
      phone: 'legacy-public-phone',
      email: 'legacy-public-email@example.com',
    });
  });
  await assertFails(getDoc(doc(workerBDb, 'users', 'worker-a')));
  await assertFails(getDoc(doc(workerBDb, 'userPrivateContacts', 'worker-a')));
  await assertSucceeds(getDoc(doc(
    testEnv.authenticatedContext('worker-a').firestore(),
    'users',
    'worker-a'
  )));
});

test('member profile and private contact reads respect project, team and explicit permission', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'userPrivateContacts', 'worker-a'), { phone: '0612345678' });
    await setDoc(doc(db, 'userPrivateContacts', 'worker-b'), { phone: '0699999999' });
    await setDoc(doc(db, 'userPrivateEmails', 'worker-a'), { email: 'a@example.com' });
    await setDoc(doc(db, 'userPrivateContacts', 'pending-member'), { phone: '0611111111' });
    await setDoc(doc(db, 'userPrivateEmails', 'pending-member'), { email: 'p@example.com' });
    await setDoc(doc(db, 'users', 'legacy-unlinked'), { status: 'approved', activeChantierCode: projectCode });
  });
  const lead = testEnv.authenticatedContext('lead-a').firestore();
  const worker = testEnv.authenticatedContext('worker-b').firestore();
  const outsider = testEnv.authenticatedContext('outsider').firestore();
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  await assertSucceeds(getDoc(doc(admin, 'users', 'legacy-unlinked')));
  await assertFails(getDoc(doc(worker, 'users', 'legacy-unlinked')));
  await assertSucceeds(getDoc(doc(admin, 'userPrivateContacts', 'pending-member')));
  await assertSucceeds(getDoc(doc(admin, 'userPrivateEmails', 'pending-member')));
  await assertFails(getDoc(doc(worker, 'userPrivateContacts', 'pending-member')));
  await assertSucceeds(getDoc(doc(lead, 'users', 'worker-a')));
  await assertSucceeds(getDoc(doc(lead, 'userPrivateContacts', 'worker-a')));
  await assertSucceeds(getDoc(doc(lead, 'users', 'worker-b')));
  await assertFails(getDoc(doc(lead, 'userPrivateContacts', 'worker-b')));
  await assertFails(getDoc(doc(outsider, 'users', 'worker-a')));
  await assertFails(getDoc(doc(outsider, 'userPrivateContacts', 'worker-a')));
  await assertFails(getDoc(doc(outsider, 'userPrivateEmails', 'worker-a')));
  await testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'users', 'worker-b'), { canViewWorkers: deleteField() });
  });
  await assertFails(getDoc(doc(worker, 'users', 'worker-a')));
  await assertFails(getDoc(doc(worker, 'userPrivateContacts', 'worker-a')));
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await updateDoc(doc(db, 'users', 'worker-b'), { canViewWorkers: true });
    await deleteDoc(doc(db, 'chantier_members', 'worker-a_SITE-1'));
  });
  await assertFails(getDoc(doc(worker, 'userPrivateContacts', 'worker-a')));
  await assertFails(getDoc(doc(admin, 'userPrivateEmails', 'worker-a')));
});

test('revoked members: admin revokes without rewriting chantierRole and their profile leaves the roster', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const uid of ['revoked-member', 'legacy-role-member']) {
      await setDoc(doc(db, 'users', uid), {
        uid, status: 'approved', firstName: 'Ex', name: uid, projectCode, activeChantierCode: projectCode,
      });
    }
    await setDoc(doc(db, 'chantier_members', `revoked-member_${projectCode}`), {
      ...membership({ uid: 'revoked-member', userIdNum: 501 }),
      status: 'revoked',
      removedAt: '2026-12-10T10:00:00.000Z',
    });
    const { chantierRole: _omitted, ...legacyMembership } = membership({ uid: 'legacy-role-member', userIdNum: 502 });
    await setDoc(doc(db, 'chantier_members', `legacy-role-member_${projectCode}`), legacyMembership);
  });
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  const worker = testEnv.authenticatedContext('worker-b').firestore();
  const lead = testEnv.authenticatedContext('lead-a').firestore();

  // Un profil qui pointe encore vers le chantier ne suffit plus : seule l'adhésion compte.
  await assertFails(getDoc(doc(worker, 'users', 'revoked-member')));
  await assertFails(getDoc(doc(lead, 'users', 'revoked-member')));
  await assertSucceeds(getDoc(doc(admin, 'users', 'revoked-member')));
  await assertFails(getDocs(query(collection(worker, 'users'),
    where('activeChantierCode', '==', projectCode), where('status', '==', 'approved'))));
  await assertSucceeds(getDocs(query(collection(admin, 'users'), where('activeChantierCode', '==', projectCode))));

  // Retrait d'une ancienne adhésion sans chantierRole : seuls le statut et la trace changent.
  const removalEvent = { removedAt: '2026-12-17T09:00:00.000Z', removedBy: 'admin-a', removedByName: 'Admin A' };
  const legacyRef = `legacy-role-member_${projectCode}`;
  await assertSucceeds(getDoc(doc(worker, 'users', 'legacy-role-member')));
  await assertFails(updateDoc(doc(worker, 'chantier_members', legacyRef), {
    status: 'revoked', ...removalEvent, removedHistory: [removalEvent],
  }));
  await assertFails(updateDoc(doc(admin, 'chantier_members', legacyRef), {
    status: 'revoked', chantierRole: 'member', ...removalEvent, removedHistory: [removalEvent],
  }));
  await assertSucceeds(updateDoc(doc(admin, 'chantier_members', legacyRef), {
    status: 'revoked', ...removalEvent, removedHistory: [removalEvent],
  }));
  await assertFails(getDoc(doc(worker, 'users', 'legacy-role-member')));
  await assertFails(getDoc(doc(worker, 'chantier_members', legacyRef)));

  // Un membre réintégré redevient lisible.
  await testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantier_members', `revoked-member_${projectCode}`), { status: 'approved' });
  });
  await assertSucceeds(getDoc(doc(worker, 'users', 'revoked-member')));
});

test('member profile listener handles missing profiles without exposing protected profiles', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const [uid, teamId] of [['orphan-a', 'team-a'], ['orphan-b', 'team-b']]) {
      await setDoc(doc(db, 'chantier_members', `${uid}_${projectCode}`), membership({
        uid, userIdNum: 900, teamId,
      }));
    }
    await updateDoc(doc(db, 'users', 'worker-a'), { phone: 'legacy-phone' });
    await updateDoc(doc(db, 'users', 'worker-c'), { status: 'pending' });
  });
  const firstProfileSnapshot = (db, uid) => new Promise((resolve, reject) => {
    const unsubscribe = onSnapshot(doc(db, 'users', uid), snapshot => {
      unsubscribe();
      resolve(snapshot);
    }, error => {
      unsubscribe();
      reject(error);
    });
  });
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  const lead = testEnv.authenticatedContext('lead-a').firestore();
  const worker = testEnv.authenticatedContext('worker-b').firestore();
  const outsider = testEnv.authenticatedContext('outsider').firestore();

  assert.equal((await assertSucceeds(firstProfileSnapshot(admin, 'worker-b'))).id, 'worker-b');
  assert.equal((await assertSucceeds(firstProfileSnapshot(lead, 'dispatcher-a'))).id, 'dispatcher-a');
  assert.equal((await assertSucceeds(firstProfileSnapshot(admin, 'orphan-a'))).exists(), false);
  assert.equal((await assertSucceeds(firstProfileSnapshot(lead, 'orphan-a'))).exists(), false);
  assert.equal((await assertSucceeds(firstProfileSnapshot(worker, 'orphan-a'))).exists(), false);
  await assertFails(firstProfileSnapshot(lead, 'orphan-b'));
  await assertFails(firstProfileSnapshot(admin, 'unrelated'));
  await assertFails(firstProfileSnapshot(outsider, 'orphan-a'));
  await assertFails(firstProfileSnapshot(admin, 'worker-a'));
  await assertFails(firstProfileSnapshot(lead, 'worker-a'));
  await assertFails(firstProfileSnapshot(worker, 'worker-c'));
});

test('multi-member chantier: legacy contact profiles are denied individually while clean members stay readable', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await updateDoc(doc(db, 'users', 'worker-a'), { email: 'legacy@example.com' });
    await updateDoc(doc(db, 'users', 'worker-b'), { phone: '0600000000' });
  });
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  const readUid = uid => getDoc(doc(admin, 'users', uid));

  await assertFails(readUid('worker-a'));
  await assertFails(readUid('worker-b'));
  await assertFails(readUid('unrelated'));
  assert.equal((await assertSucceeds(readUid('lead-a'))).id, 'lead-a');
  assert.equal((await assertSucceeds(readUid('dispatcher-a'))).id, 'dispatcher-a');
});

test('pending and rejected chantier members cannot read or write protected project data', async () => {
  for (const uid of ['pending-member', 'rejected-member']) {
    const db = testEnv.authenticatedContext(uid).firestore();
    const userIdNum = uid === 'pending-member' ? 406 : 407;

    await assertFails(getDoc(doc(db, 'plans', 'plan-a')));
    await assertFails(getDoc(doc(db, 'requests', 'request-a')));
    await assertFails(getDoc(doc(db, 'equipment', 'tool-a')));
    await assertFails(setDoc(doc(db, 'requests', `${uid}-request`), {
      projectCode,
      requesterUid: uid,
      requesterId: userIdNum,
      createdByUid: uid,
      teamId: 'team-a',
      scopeType: 'team',
      status: 'En attente',
    }));
  }
});

test('team leads cannot create or retarget plans outside their assigned team', async () => {
  const db = testEnv.authenticatedContext('lead-a').firestore();

  await assertFails(setDoc(doc(db, 'plans', 'plan-created-outside-team'), {
    projectCode,
    scopeType: 'team',
    teamId: 'team-b',
    createdByUid: 'lead-a',
    targetUserId: 'all',
  }));
  await assertFails(updateDoc(doc(db, 'plans', 'plan-a'), {
    targetUserId: 302,
    targetUserIds: [302],
  }));
});

test('project admins retain access to team records and legacy records', async () => {
  const db = testEnv.authenticatedContext('admin-a').firestore();
  const plans = await assertSucceeds(getDocs(query(
    collection(db, 'plans'),
    where('projectCode', '==', projectCode)
  )));
  const reclamations = await assertSucceeds(getDocs(query(
    collection(db, 'reclamations'),
    where('projectCode', '==', projectCode)
  )));
  const equipment = await assertSucceeds(getDocs(query(
    collection(db, 'equipment'),
    where('projectCode', '==', projectCode)
  )));

  assert.deepEqual(plans.docs.map(snapshot => snapshot.id).sort(), [
    'plan-a',
    'plan-a-targeted',
    'plan-b',
    'plan-global',
    'plan-legacy',
    'plan-user-all-invalid',
    'plan-user-legacy',
    'plan-user-targeted',
  ]);
  assert.deepEqual(reclamations.docs.map(snapshot => snapshot.id).sort(), [
    'reclamation-a',
    'reclamation-b',
    'reclamation-c',
    'reclamation-legacy',
    'reclamation-multi',
  ]);
  assert.deepEqual(equipment.docs.map(snapshot => snapshot.id).sort(), [
    'tool-a',
    'tool-assigned-legacy',
    'tool-b',
    'tool-legacy',
  ]);
  await assertSucceeds(getDoc(doc(db, 'requests', 'request-other-legacy')));
  await assertSucceeds(getDoc(doc(db, 'pointages', 'pointage-other-legacy')));
});

test('office and direction profiles read the whole project planning without write access', async () => {
  const officeDb = testEnv.authenticatedContext('direction-office').firestore();
  const plans = await assertSucceeds(getDocs(query(
    collection(officeDb, 'plans'),
    where('projectCode', '==', projectCode)
  )));
  assert.deepEqual(plans.docs.map(snapshot => snapshot.id).sort(), [
    'plan-a',
    'plan-a-targeted',
    'plan-b',
    'plan-global',
    'plan-legacy',
    'plan-user-all-invalid',
    'plan-user-legacy',
    'plan-user-targeted',
  ]);
  await assertSucceeds(getDoc(doc(officeDb, 'plans', 'plan-user-targeted')));
  await assertFails(updateDoc(doc(officeDb, 'plans', 'plan-a'), { targetName: 'Office edit' }));
  await assertFails(deleteDoc(doc(officeDb, 'plans', 'plan-a')));

  const workerDb = testEnv.authenticatedContext('worker-b').firestore();
  await assertFails(getDoc(doc(workerDb, 'plans', 'plan-user-targeted')));
});

test('office and direction dispatchers can target any active project team without allowedTeamIds', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'chantier_members', `direction-office_${projectCode}`), membership({
      uid: 'direction-office',
      userIdNum: 409,
      terrainRole: 'bureau_coordination',
      canDispatchReclamations: true,
      allowedTeamIds: [],
    }));
    await setDoc(doc(context.firestore(), 'chantier_members', `worker-c_${projectCode}`), membership({
      uid: 'worker-c',
      userIdNum: 306,
      teamId: 'team-c',
      canDispatchReclamations: true,
      allowedTeamIds: ['team-a'],
    }));
  });
  const officeDb = testEnv.authenticatedContext('direction-office').firestore();
  const payload = (teamId, targetTeamIds) => ({
    projectCode,
    teamId,
    targetTeamIds,
    scopeType: 'team',
    createdByUid: 'direction-office',
    createdBy: 'Bureau',
  });
  await assertSucceeds(setDoc(doc(officeDb, 'reclamations', 'office-dispatch'), payload('team-c', ['team-c', 'team-b'])));
  await assertFails(setDoc(doc(officeDb, 'reclamations', 'office-unknown-team'), payload('team-c', ['team-c', 'unknown-team'])));

  const workerDb = testEnv.authenticatedContext('worker-c').firestore();
  await assertFails(setDoc(doc(workerDb, 'reclamations', 'worker-outside-list'), {
    ...payload('team-c', ['team-c']),
    createdByUid: 'worker-c',
  }));
});

test('dispatchers can create and read only reclamations for authorized teams', async () => {
  const dispatcherDb = testEnv.authenticatedContext('dispatcher-a').firestore();
  await assertSucceeds(getDoc(doc(dispatcherDb, 'reclamations', 'reclamation-multi')));
  await assertFails(getDoc(doc(dispatcherDb, 'reclamations', 'reclamation-c')));
  await assertSucceeds(getDoc(doc(dispatcherDb, 'notifications', 'notification-reclamation-b')));

  await assertSucceeds(setDoc(doc(dispatcherDb, 'reclamations', 'reclamation-dispatched'), {
    projectCode,
    teamId: 'team-a',
    targetTeamIds: ['team-a', 'team-b'],
    scopeType: 'team',
    createdByUid: 'dispatcher-a',
    createdBy: 'Dispatcher A',
    observation: 'Intervention Ã  coordonner',
  }));
  await assertFails(setDoc(doc(dispatcherDb, 'reclamations', 'reclamation-unauthorized-team'), {
    projectCode,
    teamId: 'team-a',
    targetTeamIds: ['team-a', 'team-c'],
    scopeType: 'team',
    createdByUid: 'dispatcher-a',
    createdBy: 'Dispatcher A',
  }));
});

test('project memberships roster listeners handle approved members and legacy fields without crossing scopes', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const batch = writeBatch(db);
    for (let index = 0; index < 18; index += 1) {
      batch.set(doc(db, 'chantier_members', `extra-${index}_${projectCode}`), membership({
        uid: `extra-${index}`, userIdNum: 500 + index, teamId: index % 2 ? 'team-a' : 'team-b',
      }));
    }
    batch.set(doc(db, 'chantier_members', 'legacy-no-uid'), { projectCode, status: 'approved', teamId: 'team-a' });
    batch.update(doc(db, 'chantier_members', `company-admin_${projectCode}`), {
      chantierRole: deleteField(), terrainRole: 'chef_equipe',
    });
    batch.update(doc(db, 'chantier_members', `worker-a_${projectCode}`), { chantierRole: deleteField() });
    batch.update(doc(db, 'chantier_members', `lead-a_${projectCode}`), { chantierRole: deleteField() });
    batch.set(doc(db, 'chantier_members', 'foreign_SITE-2'), {
      ...membership({ uid: 'foreign', userIdNum: 999, teamId: 'team-a' }), projectCode: 'SITE-2',
    });
    await batch.commit();
  });

  const roster = (uid, ...constraints) => query(
    collection(testEnv.authenticatedContext(uid).firestore(), 'chantier_members'),
    where('projectCode', '==', projectCode), ...constraints
  );
  const approved = [where('status', '==', 'approved')];
  const cases = [
    ['admin-a', roster('admin-a')],
    ['company-admin', roster('company-admin')],
    ['conductor-a', roster('conductor-a')],
    ['worker-a', roster('worker-a', ...approved)],
    ['lead-a', roster('lead-a', ...approved, where('teamId', '==', 'team-a'))],
  ];
  const failures = [];
  for (const [uid, rosterQuery] of cases) {
    try {
      const result = await getDocs(rosterQuery);
      assert.ok(result.docs.every(snapshot => snapshot.data().projectCode === projectCode));
      const ids = result.docs.map(snapshot => snapshot.id);
      if (uid === 'lead-a') {
        assert.ok(result.docs.every(snapshot => snapshot.data().teamId === 'team-a'));
        assert.ok(ids.includes(`worker-a_${projectCode}`));
        assert.ok(!ids.includes(`worker-b_${projectCode}`));
      }
      if (uid === 'worker-a' || uid === 'lead-a') {
        assert.ok(result.docs.every(snapshot => snapshot.data().status === 'approved'));
      }
      if (uid === 'worker-a') assert.ok(ids.includes(`worker-b_${projectCode}`));
      if (['admin-a', 'company-admin', 'conductor-a'].includes(uid)) {
        assert.ok(ids.includes(`pending-member_${projectCode}`));
      }
    } catch (error) {
      failures.push(`${uid}: ${error.message}`);
    }
  }
  assert.deepEqual(failures, []);
  const liveRoster = await new Promise((resolve, reject) => {
    const unsubscribe = onSnapshot(
      roster('lead-a', ...approved, where('teamId', '==', 'team-a')),
      snapshot => { unsubscribe(); resolve(snapshot); },
      error => { unsubscribe(); reject(error); }
    );
  });
  assert.ok(liveRoster.docs.some(snapshot => snapshot.id === `worker-a_${projectCode}`));
  await assertFails(getDocs(roster('worker-a')));
  await assertFails(getDocs(roster('company-admin-other')));
  await assertSucceeds(getDocs(roster('lead-a', ...approved, where('teamId', '==', 'team-b'))));
  await assertFails(getDocs(query(
    collection(testEnv.authenticatedContext('worker-a').firestore(), 'chantier_members'),
    where('projectCode', '==', 'SITE-2'), ...approved
  )));
  await assertFails(getDocs(roster('pending-member', ...approved)));
  await assertFails(getDocs(query(
    collection(testEnv.unauthenticatedContext().firestore(), 'chantier_members'),
    where('projectCode', '==', projectCode), ...approved
  )));
  const ownPending = await assertSucceeds(getDocs(query(
    collection(testEnv.authenticatedContext('pending-member').firestore(), 'chantier_members'),
    where('userUid', '==', 'pending-member')
  )));
  assert.deepEqual(ownPending.docs.map(snapshot => snapshot.id), [`pending-member_${projectCode}`]);
  await testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantier_teams', 'team-a'), { status: 'inactive' });
  });
  await assertFails(getDocs(roster('lead-a', ...approved, where('teamId', '==', 'team-a'))));
});

test('team leads can see approved profiles and memberships across the site', async () => {
  const db = testEnv.authenticatedContext('lead-a').firestore();
  await assertSucceeds(getDoc(doc(db, 'users', 'worker-a')));
  await assertSucceeds(getDoc(doc(db, 'users', 'worker-b')));

  const teamMemberships = query(
    collection(db, 'chantier_members'),
    where('projectCode', '==', projectCode),
    where('status', '==', 'approved'),
    where('teamId', '==', 'team-a')
  );
  const result = await assertSucceeds(getDocs(teamMemberships));
  assert.deepEqual(result.docs.map(snapshot => snapshot.id).sort(), [
    `chat-member_${projectCode}`,
    `dispatcher-a_${projectCode}`,
    `equipment-manager_${projectCode}`,
    `lead-a_${projectCode}`,
    `worker-a_${projectCode}`,
  ]);
});

test('team leads can operate on their team but not another team', async () => {
  const db = testEnv.authenticatedContext('lead-a').firestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    const disabledDb = context.firestore();
    await updateDoc(doc(disabledDb, 'users', 'lead-a'), {
      canViewPlanning: false, canViewPointage: false, canViewRequests: false,
      canViewReclamations: false, canViewTools: false, canViewWorkers: false,
    });
    await setDoc(doc(disabledDb, 'userPrivateContacts', 'worker-a'), { phone: '0612345678' });
    await setDoc(doc(disabledDb, 'userPrivateContacts', 'worker-b'), { phone: '0699999999' });
  });
  await assertSucceeds(getDoc(doc(db, 'userPrivateContacts', 'worker-a')));
  await assertFails(getDoc(doc(db, 'userPrivateContacts', 'worker-b')));
  const otherLead = testEnv.authenticatedContext('lead-b').firestore();
  const multiTeamClaims = query(collection(otherLead, 'reclamations'),
    where('projectCode', '==', projectCode), where('targetTeamIds', 'array-contains', 'team-b'));
  assert.ok((await assertSucceeds(getDocs(multiTeamClaims))).docs
    .some(snapshot => snapshot.id === 'reclamation-multi'));
  const plan = {
    projectCode, teamId: 'team-a', scopeType: 'team', createdByUid: 'lead-a',
    targetUserId: 301, targetUserIds: [301], assignedUserIds: [301], targetUserUid: 'worker-a',
  };
  await assertSucceeds(setDoc(doc(db, 'plans', 'lead-plan'), plan));
  await assertFails(setDoc(doc(db, 'plans', 'lead-plan-other'), {
    ...plan, targetUserId: 302, targetUserIds: [302], assignedUserIds: [302], targetUserUid: 'worker-b',
  }));
  await assertSucceeds(setDoc(doc(db, 'equipment', 'lead-tool'), {
    projectCode, teamId: 'team-a', assignedUid: 'worker-a', id: 'tool-lead', createdByUid: 'lead-a',
  }));
  await assertFails(setDoc(doc(db, 'equipment', 'lead-tool-other'), {
    projectCode, teamId: 'team-b', assignedUid: 'worker-b', id: 'tool-other', createdByUid: 'lead-a',
  }));
  const pointage = { projectCode, teamId: 'team-a', scopeType: 'team', createdByUid: 'lead-a',
    userUid: 'worker-a', userId: 301, date: utcDate(-1), status: 'Présent', hours: 8, state: 'validated', isValidated: true, reviewedByUid: 'lead-a' };
  await assertSucceeds(setDoc(doc(db, 'pointages', `${projectCode}_301_${pointage.date}`), pointage));
  await assertFails(setDoc(doc(db, 'pointages', `${projectCode}_302_${pointage.date}`), {
    ...pointage, userUid: 'worker-b', userId: 302,
  }));
  const correction = { status: 'Présent', hours: 8, state: 'validated', isValidated: true, reviewedByUid: 'lead-a' };
  await assertSucceeds(updateDoc(doc(db, 'pointages', 'pointage-a'), correction));
  await assertFails(updateDoc(doc(db, 'pointages', 'pointage-b'), correction));
  const claim = { projectCode, teamId: 'team-a', targetTeamIds: ['team-a'], scopeType: 'team',
    createdByUid: 'lead-a', createdBy: 'Chef' };
  await assertSucceeds(setDoc(doc(db, 'reclamations', 'lead-claim'), claim));
  await assertFails(setDoc(doc(db, 'reclamations', 'lead-claim-other'), {
    ...claim, targetTeamIds: ['team-a', 'team-b'],
  }));
  await assertSucceeds(setDoc(doc(db, 'requests', 'lead-request'), {
    projectCode, teamId: 'team-a', scopeType: 'team', createdByUid: 'lead-a',
    requesterUid: 'lead-a', requesterId: 201, status: 'En attente', items: 'Ciment', quantity: 2,
  }));
  await assertSucceeds(updateDoc(doc(db, 'reclamations', 'reclamation-a'), { observation: 'Corrigé' }));
  await assertFails(updateDoc(doc(db, 'reclamations', 'reclamation-b'), { observation: 'Hors équipe' }));
  await assertFails(updateDoc(doc(db, 'reclamations', 'reclamation-legacy'), { status: 'Fait' }));
  await assertFails(updateDoc(doc(db, 'reclamations', 'reclamation-legacy'), { observation: 'Non autorisé' }));
  await assertSucceeds(getDoc(doc(db, 'requests', 'request-a')));
  await assertFails(getDoc(doc(db, 'requests', 'request-b')));
});

test('direction is a project administrator only for approved memberships', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await updateDoc(doc(db, 'chantier_members', `worker-a_${projectCode}`), { terrainRole: 'direction_chantier' });
  });
  const db = testEnv.authenticatedContext('worker-a').firestore();
  await assertSucceeds(getDoc(doc(db, 'requests', 'request-b')));
  await assertSucceeds(updateDoc(doc(db, 'chantier_members', `worker-b_${projectCode}`), {
    teamId: 'team-a',
  }));
  await assertFails(getDoc(doc(db, 'equipment', 'tool-site-2')));
});

// ---------- Phase 0 RBAC : non-régression F1 à F3 ----------

const seedPilot = () => testEnv.withSecurityRulesDisabled(async context => {
  const db = context.firestore();
  await updateDoc(doc(db, 'chantier_members', `worker-a_${projectCode}`), { terrainRole: 'direction_chantier' });
});
const memberDoc = (uid, target) => doc(testEnv.authenticatedContext(uid).firestore(), 'chantier_members', `${target}_${projectCode}`);
const revocation = by => ({ status: 'revoked', removedAt: '2026-12-23T10:00:00.000Z', removedBy: by });

test('F1: admins and pilot roles are never revoked from the browser; ordinary members still are', async () => {
  await seedPilot();
  await assertFails(updateDoc(memberDoc('worker-a', 'admin-a'), revocation('worker-a')));
  await assertFails(updateDoc(memberDoc('worker-a', 'admin-a'), { status: 'rejected' }));
  await assertFails(updateDoc(memberDoc('admin-a', 'admin-a'), revocation('admin-a')));
  await assertFails(updateDoc(memberDoc('admin-a', 'worker-a'), revocation('admin-a')));
  // Créateur du chantier, même avec une adhésion de simple membre.
  await testEnv.withSecurityRulesDisabled(context =>
    setDoc(doc(context.firestore(), 'chantiers', projectCode), { createdByUid: 'worker-c' }, { merge: true }));
  await assertFails(updateDoc(memberDoc('admin-a', 'worker-c'), revocation('admin-a')));
  await assertSucceeds(updateDoc(memberDoc('admin-a', 'worker-b'), revocation('admin-a')));
});

test('F2: only admins give or take away a pilot role', async () => {
  await seedPilot();
  await assertFails(updateDoc(memberDoc('worker-a', 'worker-b'), { terrainRole: 'direction_chantier' }));
  await assertSucceeds(updateDoc(memberDoc('worker-a', 'worker-b'), { terrainRole: 'intervenant' }));
  await assertSucceeds(updateDoc(memberDoc('admin-a', 'worker-b'), { terrainRole: 'direction_chantier' }));
  await assertFails(updateDoc(memberDoc('worker-a', 'worker-b'), { terrainRole: 'compagnon' }));
  // Contournement par la branche « statut inchangé + rôle remis à zéro ».
  await assertFails(updateDoc(memberDoc('worker-a', 'worker-b'), { terrainRole: 'compagnon', teamId: null, userName: 'X' }));
  await assertSucceeds(updateDoc(memberDoc('admin-a', 'worker-b'), { terrainRole: 'compagnon' }));
});

test('F3: account-wide rights are closed to every browser write, other profile fields stay editable', async () => {
  await seedPilot();
  for (const uid of ['worker-a', 'admin-a']) {
    const db = testEnv.authenticatedContext(uid).firestore();
    for (const target of ['admin-a', 'worker-b'].filter(item => item !== uid)) {
      await assertFails(updateDoc(doc(db, 'users', target), { canViewPlanning: false }));
      await assertFails(updateDoc(doc(db, 'users', target), { canAddReclamation: true }));
      await assertFails(updateDoc(doc(db, 'users', target), { role: 'Intervenant' }));
    }
  }
});

test('only project admins set a valid chantier work schedule, and nothing else on the chantier', async () => {
  const day = (start, end) => ({ start, end });
  const schedule = {
    days: {
      mon: day('07:30', '16:30'), tue: day('07:30', '16:30'), wed: day('07:30', '16:30'),
      thu: day('07:30', '16:30'), fri: day('07:30', '15:30'), sat: null, sun: null,
    },
    lunchStart: '12:00',
    breakMinutes: 60,
    quietHours: 'workingHours',
  };
  const write = (uid, workSchedule, extra = {}) => updateDoc(
    doc(testEnv.authenticatedContext(uid).firestore(), 'chantiers', projectCode),
    { workSchedule, workScheduleUpdatedAt: serverTimestamp(), workScheduleUpdatedBy: uid, ...extra },
  );

  // Administrateurs : admin du chantier, conducteur assigné, admin d'entreprise.
  await assertSucceeds(write('admin-a', schedule));
  await assertSucceeds(write('conductor-a', { ...schedule, quietHours: 'off' }));
  await assertSucceeds(write('company-admin', { ...schedule, breakMinutes: 0 }));
  // Retour à l'horaire par défaut.
  await assertSucceeds(write('admin-a', deleteField()));

  // Ni chef d'équipe, ni bureau, ni compagnon, ni membre en attente.
  for (const uid of ['lead-a', 'direction-office', 'worker-a', 'pending-member']) {
    await assertFails(write(uid, schedule));
  }

  // Horaires invalides.
  const invalid = [
    { ...schedule, days: { ...schedule.days, mon: day('17:00', '08:00') } },
    { ...schedule, days: { ...schedule.days, tue: day('08:00', '08:00') } },
    { ...schedule, days: { ...schedule.days, wed: day('8:00', '17:00') } },
    { ...schedule, days: { ...schedule.days, thu: day('08:00', '24:00') } },
    { ...schedule, days: { ...schedule.days, fri: { start: '08:00', end: '13:00', note: 'x' } } },
    { ...schedule, days: { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null } },
    { ...schedule, days: { ...schedule.days, holiday: null } },
    { ...schedule, days: { mon: schedule.days.mon } },
    { ...schedule, breakMinutes: 200 },
    { ...schedule, breakMinutes: -5 },
    { ...schedule, breakMinutes: 30.5 },
    { ...schedule, lunchStart: '12h00' },
    { ...schedule, quietHours: 'never' },
    { ...schedule, timeZone: 'Europe/Paris' },
    'lundi-vendredi',
  ];
  for (const value of invalid) await assertFails(write('admin-a', value));

  // Horodatage et auteur imposés, aucun autre champ du chantier.
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  await assertFails(updateDoc(doc(adminDb, 'chantiers', projectCode), {
    workSchedule: schedule, workScheduleUpdatedAt: Timestamp.fromMillis(0), workScheduleUpdatedBy: 'admin-a',
  }));
  await assertFails(updateDoc(doc(adminDb, 'chantiers', projectCode), {
    workSchedule: schedule, workScheduleUpdatedAt: serverTimestamp(), workScheduleUpdatedBy: 'conductor-a',
  }));
  await assertFails(updateDoc(doc(adminDb, 'chantiers', projectCode), { workSchedule: schedule }));
  await assertFails(write('admin-a', schedule, { name: 'Renamed' }));
  await assertFails(updateDoc(doc(adminDb, 'chantiers', projectCode), { name: 'Renamed' }));
  await assertFails(write('admin-a', schedule, { ownerId: 'admin-a' }));
  // Un administrateur d'un autre chantier n'y touche pas, et la suppression reste interdite.
  await assertFails(updateDoc(doc(adminDb, 'chantiers', 'SITE-2'), {
    workSchedule: schedule, workScheduleUpdatedAt: serverTimestamp(), workScheduleUpdatedBy: 'admin-a',
  }));
  await assertFails(deleteDoc(doc(adminDb, 'chantiers', projectCode)));
});

// Inscription d'un compte créateur : profil, chantier et adhésion admin dans le même lot (comme handleRegister).
function signupBatch(uid, code, chantierExtra = {}, userExtra = {}) {
  const db = testEnv.authenticatedContext(uid).firestore();
  const signupId = Date.now();
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    uid, firestoreId: uid, id: signupId, userIdNum: signupId, name: 'Créateur', firstName: 'Test', sharePhone: false,
    language: 'fr', createdProjectCode: code, role: 'Admin', team: 'Direction', status: 'approved',
    projectCode: code, activeChantierCode: code, canCreateChantiers: true, accountTier: 'creator',
    createdChantiersCount: 1, joinedAt: '2026-12-18', restModeEnabled: true,
    canViewPlanning: true, canViewRequests: true, canViewReclamations: true, canViewWorkers: true,
    canViewTools: true, canViewPointage: true, canAddReclamation: true, canAddRequest: true,
    notifTabs: { planning: true }, ...userExtra,
  });
  batch.set(doc(db, 'chantiers', code), {
    code, name: code, createdBy: uid, createdByUid: uid, createdAt: '2026-12-18T08:00:00.000Z', status: 'active', ...chantierExtra,
  });
  batch.set(doc(db, 'chantier_members', `${uid}_${code}`), {
    userUid: uid, projectCode: code, chantierRole: 'admin', terrainRole: 'chef_equipe', status: 'approved',
  });
  return batch.commit();
}

test('chantier plan: Essentiel at signup, then written only by the Stripe webhook (never by the browser)', async () => {
  await assertSucceeds(signupBatch('signup-e', 'CHT-PLANEE', { billingPlan: 'essentiel' }));
  // Pro passe par l'abonnement Stripe : ni choisi à l'inscription, ni rattaché à une entreprise payante.
  await assertFails(signupBatch('signup-p', 'CHT-PLANPP', { billingPlan: 'pro' }));
  await assertFails(signupBatch('signup-b', 'CHT-PLANBB', { billingPlan: 'essentiel', billingCompanyId: 'company-a' }));
  await assertFails(signupBatch('signup-c', 'CHT-PLANCC', { billingPlan: 'essentiel', companyId: 'company-a' }));
  await assertFails(signupBatch('signup-l', 'CHT-PLANLL', {}));
  await assertFails(signupBatch('signup-x', 'CHT-PLANXX', { billingPlan: 'gold' }));
  await assertFails(signupBatch('signup-a', 'CHT-PLANAA', { billingPlan: 'essentiel', status: 'archived' }));

  // Après l'inscription, un nouveau chantier passe par la Cloud Function createChantier (quota) :
  // ni le compte créateur ni un jeton canCreateChantiers ne peuvent l'écrire directement.
  for (const [uid, token] of [['signup-e', {}], ['admin-a', { canCreateChantiers: true }]]) {
    const db = testEnv.authenticatedContext(uid, token).firestore();
    await assertFails(setDoc(doc(db, 'chantiers', `DIRECT-${uid}`), {
      code: `DIRECT-${uid}`, name: 'Direct', createdBy: uid, createdByUid: uid,
      createdAt: '2026-12-18T08:00:00.000Z', status: 'active', billingPlan: 'pro',
    }));
  }

  const setPlan = async (billingPlan) => testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantiers', projectCode), { billingPlan: billingPlan ?? deleteField() });
  });
  const upgrade = (uid, billingPlan = 'pro', extra = {}) => updateDoc(
    doc(testEnv.authenticatedContext(uid).firestore(), 'chantiers', projectCode),
    { billingPlan, billingPlanUpdatedAt: serverTimestamp(), billingPlanUpdatedBy: uid, ...extra },
  );

  await setPlan('essentiel');
  // Plus de passage gratuit en Pro : même l'administrateur du chantier est refusé.
  for (const uid of ['admin-a', 'conductor-a', 'company-admin', 'lead-a', 'worker-a', 'pending-member']) {
    await assertFails(upgrade(uid));
  }
  await assertFails(updateDoc(doc(testEnv.authenticatedContext('admin-a').firestore(), 'chantiers', projectCode),
    { billingCompanyId: 'company-a' }));
  await setPlan('pro');
  await assertFails(upgrade('admin-a', 'essentiel'));
  await setPlan(null);
  await assertFails(upgrade('admin-a', 'pro'));
});

test('onboarding: only the initial pending state at signup, never written by the browser afterwards', async () => {
  const essentiel = { billingPlan: 'essentiel' };
  await assertSucceeds(signupBatch('onb-ok', 'CHT-ONBOKK', essentiel, { onboarding: { status: 'pending' } }));
  // Parcours déjà « terminé », champs en plus ou entreprise posée par le navigateur : refusés.
  await assertFails(signupBatch('onb-done', 'CHT-ONBDNE', essentiel, { onboarding: { status: 'completed' } }));
  await assertFails(signupBatch('onb-path', 'CHT-ONBPTH', essentiel, { onboarding: { status: 'pending', path: 'company' } }));
  await assertFails(signupBatch('onb-co', 'CHT-ONBCOO', essentiel, { onboarding: { status: 'pending' }, companyId: 'company-a' }));

  const db = testEnv.authenticatedContext('onb-ok').firestore();
  await assertFails(updateDoc(doc(db, 'users', 'onb-ok'), { onboarding: { status: 'completed' } }));
  await assertFails(updateDoc(doc(db, 'users', 'onb-ok'), { companyId: 'company-a', companyRole: 'company_admin' }));
  await assertSucceeds(updateDoc(doc(db, 'users', 'onb-ok'), { firstName: 'Nouveau' }));
});

test('companies are readable by their admin only; Stripe data and event log are never written by the browser', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'companies', 'company-a'), {
      name: 'Entreprise A', ownerUid: 'company-admin', plan: 'pro', subscriptionStatus: 'active', stripeCustomerId: 'cus_a',
    });
    await setDoc(doc(db, 'stripeEvents', 'evt_1'), { type: 'customer.subscription.updated' });
  });
  const as = uid => testEnv.authenticatedContext(uid).firestore();
  await assertSucceeds(getDoc(doc(as('company-admin'), 'companies', 'company-a')));
  // Conducteur de la même entreprise, administrateur d'une autre, membres et chantier : refusés.
  for (const uid of ['conductor-a', 'company-admin-other', 'admin-a', 'worker-a']) {
    await assertFails(getDoc(doc(as(uid), 'companies', 'company-a')));
  }
  await assertFails(getDocs(collection(as('company-admin'), 'companies')));
  await assertFails(updateDoc(doc(as('company-admin'), 'companies', 'company-a'), { plan: 'pro', subscriptionStatus: 'active' }));
  await assertFails(setDoc(doc(as('company-admin'), 'companies', 'company-new'), { name: 'Nouvelle', ownerUid: 'company-admin' }));
  await assertFails(getDoc(doc(as('company-admin'), 'stripeEvents', 'evt_1')));
  await assertFails(setDoc(doc(as('company-admin'), 'stripeEvents', 'evt_2'), { type: 'x' }));
  // Le profil ne peut pas s'attribuer une entreprise ni le rôle d'administrateur d'entreprise.
  await assertFails(updateDoc(doc(as('worker-a'), 'users', 'worker-a'), { companyId: 'company-a', companyRole: 'company_admin' }));
  await assertFails(updateDoc(doc(as('conductor-a'), 'users', 'conductor-a'), { companyRole: 'company_admin' }));
});

test('Essentiel chantier: Pro-only roles, team leads and direct team creation are refused to the browser', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantiers', projectCode), { billingPlan: 'essentiel' });
  });
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const member = doc(adminDb, 'chantier_members', `worker-c_${projectCode}`);
  await assertFails(updateDoc(member, { terrainRole: 'direction_chantier' }));
  await assertFails(updateDoc(member, { terrainRole: 'bureau_coordination' }));
  // Un 2e chef d'équipe se nomme par la Cloud Function updateMemberAssignment, qui compte les chefs.
  await assertFails(updateDoc(member, { terrainRole: 'chef_equipe', teamId: 'team-a' }));
  await assertSucceeds(updateDoc(member, { terrainRole: 'compagnon_interimaire', teamId: 'team-a' }));
  await assertSucceeds(updateDoc(member, { terrainRole: 'intervenant' }));
  await assertFails(setDoc(doc(adminDb, 'chantier_teams', 'team-essentiel'), {
    projectCode, name: 'Équipe 2', createdByUid: 'admin-a', status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  }));
  // Ni archivage ni changement de statut par le navigateur.
  await assertFails(updateDoc(doc(adminDb, 'chantiers', projectCode), { status: 'archived' }));
  await assertFails(updateDoc(doc(adminDb, 'chantier_teams', 'team-a'), { status: 'archived', updatedAt: 'x' }));
});

test('chantier without billingPlan is Essentiel: no Pro role, no second team, no tools (point 18)', async () => {
  await testEnv.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), 'chantiers', projectCode), { billingPlan: deleteField() }));
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const member = doc(adminDb, 'chantier_members', `worker-c_${projectCode}`);
  await assertFails(updateDoc(member, { terrainRole: 'bureau_coordination' }));
  await assertFails(updateDoc(member, { terrainRole: 'direction_chantier' }));
  await assertFails(setDoc(doc(adminDb, 'chantier_teams', 'team-legacy'), {
    projectCode, name: 'Équipe legacy', createdByUid: 'admin-a', status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  }));
});

for (const closedStatus of ['archived', 'readonly']) test(`${closedStatus} chantier stays readable by its members but refuses every client write`, async () => {
  const leadDb = testEnv.authenticatedContext('lead-a').firestore();
  const plan = {
    projectCode, teamId: 'team-a', scopeType: 'team', createdByUid: 'lead-a',
    targetUserId: 301, targetUserIds: [301], assignedUserIds: [301], targetUserUid: 'worker-a',
  };
  // Mêmes écritures acceptées avant l'archivage (contrôle des données de test).
  await assertSucceeds(setDoc(doc(leadDb, 'plans', 'before-archive'), plan));
  const correction = { status: 'Présent', hours: 8, state: 'validated', isValidated: true, reviewedByUid: 'lead-a' };
  await assertSucceeds(updateDoc(doc(leadDb, 'pointages', 'pointage-a'), correction));
  await assertSucceeds(updateDoc(doc(leadDb, 'reclamations', 'reclamation-a'), { observation: 'Avant' }));
  await testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantiers', projectCode), { status: closedStatus });
  });
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const workerDb = testEnv.authenticatedContext('worker-a').firestore();
  await assertSucceeds(getDoc(doc(workerDb, 'chantiers', projectCode)));
  await assertSucceeds(getDoc(doc(adminDb, 'chantier_teams', 'team-a')));
  await assertSucceeds(getDocs(query(collection(adminDb, 'chantier_members'), where('projectCode', '==', projectCode))));
  await assertFails(updateDoc(doc(adminDb, 'chantiers', projectCode), { status: 'active' }));
  await assertFails(updateDoc(doc(adminDb, 'chantier_members', `worker-c_${projectCode}`), { terrainRole: 'intervenant' }));
  await assertFails(updateDoc(doc(adminDb, 'chantier_teams', 'team-a'), { name: 'Renommée', updatedAt: 'x' }));
  await assertFails(setDoc(doc(adminDb, 'chantier_teams', 'team-archived'), {
    projectCode, name: 'Après archivage', createdByUid: 'admin-a', status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  }));
  await assertFails(updateDoc(doc(adminDb, 'chantiers', projectCode), {
    workSchedule: deleteField(), workScheduleUpdatedAt: serverTimestamp(), workScheduleUpdatedBy: 'admin-a',
  }));
  await assertSucceeds(getDoc(doc(leadDb, 'plans', 'before-archive')));
  await assertFails(setDoc(doc(leadDb, 'plans', 'after-archive'), plan));
  await assertFails(updateDoc(doc(leadDb, 'pointages', 'pointage-a'), { ...correction, hours: 7 }));
  await assertFails(updateDoc(doc(leadDb, 'reclamations', 'reclamation-a'), { observation: 'Après' }));
  await assertFails(setDoc(doc(leadDb, 'reclamations', 'after-archive'), {
    projectCode, teamId: 'team-a', targetTeamIds: ['team-a'], scopeType: 'team', createdByUid: 'lead-a', createdBy: 'Chef',
  }));
});

test('billing alerts and storage usage are server-only; a project admin cannot reopen a read-only chantier (points 14, 16, 17)', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'billingAlerts', 'x'), { status: 'open' });
    await setDoc(doc(db, 'storageUsage', 'company-a'), { bytes: 1 });
    await updateDoc(doc(db, 'chantiers', projectCode), { status: 'readonly' });
  });
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  for (const path of [['billingAlerts', 'x'], ['storageUsage', 'company-a']]) {
    await assertFails(getDoc(doc(adminDb, ...path)));
    await assertFails(setDoc(doc(adminDb, ...path), { bytes: 0 }));
  }
  await assertSucceeds(getDoc(doc(adminDb, 'chantiers', projectCode)));
  await assertFails(updateDoc(doc(adminDb, 'chantiers', projectCode), { status: 'active' }));
});

test('admin-only chantier details are hidden from team leads and workers and never written by the browser', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'chantier_private', projectCode), {
      projectCode, clientName: 'Client Démo', reference: 'AFF-001',
    });
  });
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  assert.equal((await assertSucceeds(getDoc(doc(adminDb, 'chantier_private', projectCode)))).data().reference, 'AFF-001');
  for (const uid of ['lead-a', 'worker-a', 'pending-member']) {
    await assertFails(getDoc(doc(testEnv.authenticatedContext(uid).firestore(), 'chantier_private', projectCode)));
  }
  await assertFails(getDocs(collection(adminDb, 'chantier_private')));
  await assertFails(updateDoc(doc(adminDb, 'chantier_private', projectCode), { reference: 'X' }));
  await assertFails(setDoc(doc(adminDb, 'chantier_private', 'SITE-2'), { projectCode: 'SITE-2', reference: 'X' }));
  // Les nouvelles informations publiques ne s'écrivent pas non plus directement sur le chantier.
  await assertFails(updateDoc(doc(adminDb, 'chantiers', projectCode), { city: 'Lyon' }));
});

test('nominating a team lead requires an active team on the same project', async () => {
  const db = testEnv.authenticatedContext('admin-a').firestore();
  const member = doc(db, 'chantier_members', `worker-c_${projectCode}`);
  await assertFails(updateDoc(member, { terrainRole: 'chef_equipe', teamId: null }));
  await assertFails(updateDoc(member, { terrainRole: 'chef_equipe', teamId: 'missing-team' }));
  await assertSucceeds(updateDoc(member, { terrainRole: 'chef_equipe', teamId: 'team-a' }));
  await assertFails(updateDoc(member, { teamId: null }));
});

test('only project admins can manage teams and assign team roles', async () => {
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const leadDb = testEnv.authenticatedContext('lead-a').firestore();
  const adminTeamRef = doc(adminDb, 'chantier_teams', 'team-created');
  await assertSucceeds(setDoc(adminTeamRef, {
    projectCode,
    name: 'Ã‰quipe C',
    specialty: 'Plomberie',
    zone: 'BÃ¢timent B',
    createdByUid: 'admin-a',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }));
  await assertFails(setDoc(doc(adminDb, 'chantier_teams', 'team-with-members'), {
    projectCode,
    name: 'Ã‰quipe dupliquÃ©e',
    members: ['worker-a'],
    createdByUid: 'admin-a',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }));
  await assertFails(setDoc(doc(leadDb, 'chantier_teams', 'team-d'), {
    projectCode,
    name: 'Ã‰quipe D',
    createdByUid: 'lead-a',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }));

  await assertSucceeds(updateDoc(
    doc(adminDb, 'chantier_members', `worker-a_${projectCode}`),
    { teamId: 'team-b', terrainRole: 'chef_equipe' }
  ));
  await assertFails(updateDoc(
    doc(leadDb, 'chantier_members', `lead-a_${projectCode}`),
    { terrainRole: 'compagnon' }
  ));
  await assertFails(updateDoc(
    doc(leadDb, 'chantier_members', `lead-a_${projectCode}`),
    { chantierRole: 'admin' }
  ));
  await assertSucceeds(updateDoc(
    doc(adminDb, 'chantier_members', `worker-a_${projectCode}`),
    {
      canManageEquipment: true,
      canDispatchReclamations: true,
      allowedTeamIds: ['team-a', 'team-b'],
    }
  ));
  await assertFails(updateDoc(
    doc(leadDb, 'chantier_members', `lead-a_${projectCode}`),
    { canDispatchReclamations: true, allowedTeamIds: ['team-a'] }
  ));
  await assertFails(setDoc(doc(leadDb, 'chantier_members', 'lead-a_SITE-2'), {
    userUid: 'lead-a',
    projectCode: 'SITE-2',
    status: 'pending',
    chantierRole: 'member',
    terrainRole: 'chef_equipe',
    teamId: 'team-a',
    canDispatchReclamations: true,
    allowedTeamIds: ['team-a'],
  }));
});

test('other terrain roles do not grant administrative or capability-based access', async () => {
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const workerDb = testEnv.authenticatedContext('worker-c').firestore();
  const newRoles = [
    'compagnon_interimaire',
    'bureau_coordination',
  ];

  for (const [index, terrainRole] of newRoles.entries()) {
    await assertSucceeds(updateDoc(
      doc(adminDb, 'chantier_members', `worker-c_${projectCode}`),
      { terrainRole }
    ));
    await assertFails(setDoc(doc(workerDb, 'chantier_teams', `unauthorized-${index}`), {
      projectCode,
      name: 'Ã‰quipe non autorisÃ©e',
      createdByUid: 'worker-c',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }));
    await assertFails(updateDoc(doc(workerDb, 'equipment', 'tool-legacy'), {
      status: 'En service',
    }));
  }
});

test('equipment managers can assign tools by approved team membership only', async () => {
  const managerDb = testEnv.authenticatedContext('equipment-manager').firestore();
  await assertSucceeds(updateDoc(doc(managerDb, 'equipment', 'tool-a'), {
    teamId: 'team-a',
    assignedUid: 'worker-a',
    assignedTo: 'Worker A',
  }));
  await assertFails(updateDoc(doc(managerDb, 'equipment', 'tool-a'), {
    teamId: 'team-a',
    assignedUid: 'worker-b',
    assignedTo: 'Worker B',
  }));
  await assertFails(updateDoc(doc(managerDb, 'equipment', 'tool-a'), {
    status: 'En service',
  }));
  const teams = await assertSucceeds(getDocs(query(
    collection(managerDb, 'chantier_teams'),
    where('projectCode', '==', projectCode)
  )));
  assert.deepEqual(teams.docs.map(snapshot => snapshot.id).sort(), ['team-a', 'team-b', 'team-c']);
});

test('employee (compagnon) dashboard listeners are all readable within the rules budget', async () => {
  const db = testEnv.authenticatedContext('worker-a').firestore();
  const project = (name, ...constraints) => query(
    collection(db, name), where('projectCode', '==', projectCode), ...constraints
  );
  const notification = (tabName, scopeType, recipients, ...extra) => project(
    'notifications',
    where('tabName', '==', tabName),
    where('scopeType', '==', scopeType),
    ...(scopeType === 'user' ? [where('teamId', '==', null)] : []),
    ...extra,
    where('targetUserId', 'in', recipients)
  );
  const queries = {
    plans: project('plans', where('scopeType', '==', 'team'), where('teamId', '==', 'team-a'), where('targetUserId', 'in', [301, 'all'])),
    plansUser: project('plans', where('scopeType', '==', 'user'), where('targetUserId', 'in', [301])),
    plansGlobal: project('plans', where('scopeType', '==', 'project'), where('isGlobalAdminBroadcast', '==', true), where('teamId', '==', null), where('targetUserId', 'in', ['all'])),
    plansLegacy: project('plans', where('scopeType', '==', null), where('targetUserId', 'in', [301])),
    pointages: project('pointages', where('userId', '==', 301)),
    requests: project('requests', where('requesterId', '==', 301)),
    reclamationsTeam: project('reclamations', where('teamId', '==', 'team-a')),
    reclamationsOwn: project('reclamations', where('createdByUid', '==', 'worker-a')),
    phoneRequestsFrom: project('phoneRequests', where('requesterUid', '==', 'worker-a')),
    phoneRequestsTo: project('phoneRequests', where('targetUid', '==', 'worker-a')),
  };
  ['planning', 'requests', 'reclamations', 'workers', 'tools', 'security', 'pointage'].forEach(tab => {
    queries[`${tab}/user`] = notification(tab, 'user', [301]);
    queries[`${tab}/project`] = notification(tab, 'project', ['all'], where('isGlobalAdminBroadcast', '==', true), where('teamId', '==', null));
    queries[`${tab}/team`] = notification(tab, 'team', [301, 'all'], where('teamId', '==', 'team-a'));
    queries[`${tab}/legacy`] = notification(tab, null, [301, 'all']);
  });
  const denied = [];
  for (const [name, firestoreQuery] of Object.entries(queries)) {
    try { await getDocs(firestoreQuery); } catch (error) { denied.push(`${name}: ${error.message.slice(0, 80)}`); }
  }
  assert.deepEqual(denied, []);
});

test('project team list query is readable by admins and coordination roles', async () => {
  const listTeams = async uid => (await assertSucceeds(getDocs(query(
    collection(testEnv.authenticatedContext(uid).firestore(), 'chantier_teams'),
    where('projectCode', '==', projectCode)
  )))).docs.map(snapshot => snapshot.id).sort();

  assert.deepEqual(await listTeams('admin-a'), ['team-a', 'team-b', 'team-c']);
  assert.deepEqual(await listTeams('direction-office'), ['team-a', 'team-b', 'team-c']);
});

test('company admins and assigned conductors receive project-admin permissions only in scope', async () => {
  const companyAdminDb = testEnv.authenticatedContext('company-admin').firestore();
  const otherCompanyAdminDb = testEnv.authenticatedContext('company-admin-other').firestore();
  const assignedConductorDb = testEnv.authenticatedContext('conductor-a').firestore();
  const unassignedConductorDb = testEnv.authenticatedContext('conductor-b').firestore();

  await assertSucceeds(setDoc(doc(companyAdminDb, 'chantier_teams', 'company-team'), {
    projectCode,
    name: 'Ã‰quipe entreprise',
    createdByUid: 'company-admin',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }));
  await assertSucceeds(updateDoc(doc(assignedConductorDb, 'equipment', 'tool-legacy'), {
    status: 'En service',
  }));
  await assertFails(setDoc(doc(otherCompanyAdminDb, 'chantier_teams', 'other-company-team'), {
    projectCode,
    name: 'Ã‰quipe hors entreprise',
    createdByUid: 'company-admin-other',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }));
  await assertFails(updateDoc(doc(unassignedConductorDb, 'equipment', 'tool-legacy'), {
    status: 'En service',
  }));
  await assertFails(setDoc(doc(unassignedConductorDb, 'chantier_teams', 'unassigned-team'), {
    projectCode,
    name: 'Ã‰quipe non assignÃ©e',
    createdByUid: 'conductor-b',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }));
});

test('company admins and conductors without an approved assignment cannot access another chantier', async () => {
  for (const uid of ['company-admin-other', 'conductor-b']) {
    const db = testEnv.authenticatedContext(uid).firestore();

    await assertFails(getDoc(doc(db, 'plans', 'plan-site-2')));
    await assertFails(getDoc(doc(db, 'equipment', 'tool-site-2')));
    await assertFails(getDoc(doc(db, 'chantier_teams', 'team-site-2')));
    await assertFails(setDoc(doc(db, 'chantier_teams', `${uid}-site-2-team`), {
      projectCode: 'SITE-2',
      name: 'Ã‰quipe non autorisÃ©e',
      createdByUid: uid,
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }));
    await assertFails(updateDoc(doc(db, 'equipment', 'tool-site-2'), {
      status: 'En service',
    }));
  }
});

test('reclamation updates require admin, same-team authority, creator ownership, or scoped permission', async () => {
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const leadDb = testEnv.authenticatedContext('lead-a').firestore();
  const workerDb = testEnv.authenticatedContext('worker-a').firestore();
  const dispatcherDb = testEnv.authenticatedContext('dispatcher-a').firestore();
  const otherWorkerDb = testEnv.authenticatedContext('worker-b').firestore();

  await assertSucceeds(updateDoc(doc(leadDb, 'reclamations', 'reclamation-a'), {
    status: 'Fait',
  }));
  await assertFails(updateDoc(doc(leadDb, 'reclamations', 'reclamation-b'), {
    status: 'Fait',
  }));
  await assertSucceeds(updateDoc(doc(workerDb, 'reclamations', 'reclamation-a'), {
    observation: 'Mise Ã  jour par le crÃ©ateur',
  }));
  await assertFails(updateDoc(doc(workerDb, 'reclamations', 'reclamation-b'), {
    observation: 'Tentative hors pÃ©rimÃ¨tre',
  }));
  await assertSucceeds(updateDoc(doc(dispatcherDb, 'reclamations', 'reclamation-a'), {
    observation: 'Mise Ã  jour autorisÃ©e dans son Ã©quipe',
  }));
  await assertFails(updateDoc(doc(dispatcherDb, 'reclamations', 'reclamation-b'), {
    observation: 'Tentative sur une autre Ã©quipe',
  }));
  await assertFails(updateDoc(doc(otherWorkerDb, 'reclamations', 'reclamation-a'), {
    status: 'Fait',
  }));
  await assertSucceeds(updateDoc(doc(workerDb, 'reclamations', 'reclamation-legacy'), {
    status: 'Fait',
  }));
  await assertSucceeds(updateDoc(doc(adminDb, 'reclamations', 'reclamation-legacy'), {
    status: 'Fait',
  }));
});

test('reclamation transfers preserve scope, other teams and history', async () => {
  const leadA = testEnv.authenticatedContext('lead-a').firestore();
  const leadB = testEnv.authenticatedContext('lead-b').firestore();
  const workerA = testEnv.authenticatedContext('worker-a').firestore();
  const dispatcher = testEnv.authenticatedContext('dispatcher-a').firestore();
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await updateDoc(doc(db, 'reclamations', 'reclamation-a'), {
      createdByUid: 'lead-a', status: 'Fait', passages: [{ status: 'Fait' }],
    });
    await setDoc(doc(db, 'chantier_teams', 'inactive'), { projectCode, status: 'inactive' });
    await setDoc(doc(db, 'chantier_teams', 'foreign'), { projectCode: 'SITE-2', status: 'active' });
  });
  const transfer = { teamId: 'team-b', targetTeamIds: ['team-b'], scopeType: 'team' };
  await assertFails(updateDoc(doc(workerA, 'reclamations', 'reclamation-a'), transfer));
  await assertFails(updateDoc(doc(leadA, 'reclamations', 'reclamation-a'), {
    ...transfer, status: 'À faire',
  }));
  await assertFails(updateDoc(doc(leadA, 'reclamations', 'reclamation-a'), {
    teamId: 'inactive', targetTeamIds: ['inactive'], scopeType: 'team',
  }));
  await assertFails(updateDoc(doc(admin, 'reclamations', 'reclamation-a'), {
    teamId: 'foreign', targetTeamIds: ['foreign'], scopeType: 'team',
  }));
  await assertFails(updateDoc(doc(leadA, 'reclamations', 'reclamation-multi'), {
    teamId: 'team-c', targetTeamIds: ['team-c'], scopeType: 'team',
  }));
  await assertFails(updateDoc(doc(dispatcher, 'reclamations', 'reclamation-a'), {
    teamId: 'team-c', targetTeamIds: ['team-c'], scopeType: 'team',
  }));
  await assertSucceeds(updateDoc(doc(leadA, 'reclamations', 'reclamation-a'), transfer));
  await assertFails(getDoc(doc(leadA, 'reclamations', 'reclamation-a')));
  await assertFails(updateDoc(doc(leadA, 'reclamations', 'reclamation-a'), { observation: 'interdit' }));
  const result = await assertSucceeds(getDoc(doc(leadB, 'reclamations', 'reclamation-a')));
  assert.equal(result.data().status, 'Fait');
  assert.deepEqual(result.data().passages, [{ status: 'Fait' }]);
  await assertSucceeds(updateDoc(doc(leadB, 'reclamations', 'reclamation-a'), { status: 'À faire' }));
  await assertSucceeds(updateDoc(doc(leadA, 'reclamations', 'reclamation-multi'), {
    teamId: 'team-b', targetTeamIds: ['team-b', 'team-c'], scopeType: 'team',
  }));
  const workerC = testEnv.authenticatedContext('worker-c').firestore();
  const secondary = query(collection(workerC, 'reclamations'),
    where('projectCode', '==', projectCode), where('targetTeamIds', 'array-contains', 'team-c'));
  assert.ok((await assertSucceeds(getDocs(secondary))).docs.some(snapshot => snapshot.id === 'reclamation-multi'));
  const dispatcherSecondary = query(collection(dispatcher, 'reclamations'),
    where('projectCode', '==', projectCode), where('targetTeamIds', 'array-contains', 'team-b'));
  assert.ok((await assertSucceeds(getDocs(dispatcherSecondary))).docs.some(snapshot => snapshot.id === 'reclamation-multi'));
  await assertSucceeds(updateDoc(doc(dispatcher, 'reclamations', 'reclamation-a'), {
    teamId: 'team-a', targetTeamIds: ['team-a'], scopeType: 'team',
  }));
  await assertSucceeds(updateDoc(doc(admin, 'reclamations', 'reclamation-a'), {
    teamId: 'team-c', targetTeamIds: ['team-c'], scopeType: 'team',
  }));
});

test('project-wide dispatchers can transfer to five active teams but not six', async () => {
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  const office = testEnv.authenticatedContext('direction-office').firestore();
  const dispatcher = testEnv.authenticatedContext('dispatcher-a').firestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const id of ['team-d', 'team-e', 'team-f']) {
      await setDoc(doc(db, 'chantier_teams', id), { projectCode, status: 'active' });
    }
    await updateDoc(doc(db, 'chantier_members', `direction-office_${projectCode}`), {
      canDispatchReclamations: true,
    });
    await updateDoc(doc(db, 'chantier_members', `dispatcher-a_${projectCode}`), {
      allowedTeamIds: ['team-a', 'team-b', 'team-c', 'team-d', 'team-e'],
    });
  });
  const five = ['team-a', 'team-b', 'team-c', 'team-d', 'team-e'];
  await assertSucceeds(updateDoc(doc(dispatcher, 'reclamations', 'reclamation-b'), {
    teamId: five[0], targetTeamIds: five, scopeType: 'team',
  }));
  await assertSucceeds(updateDoc(doc(admin, 'reclamations', 'reclamation-a'), {
    teamId: five[0], targetTeamIds: five, scopeType: 'team',
  }));
  await assertSucceeds(getDoc(doc(office, 'reclamations', 'reclamation-a')));
  const officeQuery = query(collection(office, 'reclamations'),
    where('projectCode', '==', projectCode), where('targetTeamIds', 'array-contains', 'team-e'));
  assert.ok((await assertSucceeds(getDocs(officeQuery))).docs.some(snapshot => snapshot.id === 'reclamation-a'));
  await assertFails(updateDoc(doc(office, 'reclamations', 'reclamation-a'), {
    targetTeamIds: [...five, 'team-f'],
  }));
  const lead = testEnv.authenticatedContext('lead-a').firestore();
  await assertSucceeds(updateDoc(doc(lead, 'reclamations', 'reclamation-a'), {
    teamId: 'team-b', targetTeamIds: ['team-b', 'team-c', 'team-d', 'team-e', 'team-f'],
  }));
  await assertSucceeds(updateDoc(doc(office, 'reclamations', 'reclamation-a'), {
    teamId: 'team-f', targetTeamIds: ['team-f'], scopeType: 'team',
  }));
});

test('legacy unassigned reclamations are queryable and only status updates are shared within the project', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'reclamations', 'legacy-normalized'), {
      projectCode, teamId: null, targetTeamIds: [], scopeType: null, createdBy: 'Ancien',
    });
    await setDoc(doc(db, 'reclamations', 'private-unassigned'), {
      projectCode, teamId: null, targetTeamIds: [], scopeType: 'user', createdByUid: 'admin-a',
    });
    await setDoc(doc(db, 'reclamations', 'targeted-no-primary'), {
      projectCode, teamId: null, targetTeamIds: ['team-b'], scopeType: null,
    });
    await setDoc(doc(db, 'reclamations', 'legacy-other-site'), {
      projectCode: 'SITE-2', teamId: null, targetTeamIds: [], scopeType: null,
    });
    await updateDoc(doc(db, 'users', 'worker-c'), { canViewReclamations: false });
  });
  const worker = testEnv.authenticatedContext('worker-a').firestore();
  const lead = testEnv.authenticatedContext('lead-b').firestore();
  const noPermission = testEnv.authenticatedContext('worker-c').firestore();
  const pending = testEnv.authenticatedContext('pending-member').firestore();
  const legacyQuery = query(collection(worker, 'reclamations'),
    where('projectCode', '==', projectCode), where('teamId', '==', null),
    where('targetTeamIds', '==', []), where('scopeType', '==', null));
  assert.deepEqual((await assertSucceeds(getDocs(legacyQuery))).docs.map(snapshot => snapshot.id), ['legacy-normalized']);
  await assertSucceeds(updateDoc(doc(worker, 'reclamations', 'legacy-normalized'), {
    status: 'Fait', passages: [{ status: 'Fait' }],
  }));
  await assertFails(updateDoc(doc(lead, 'reclamations', 'reclamation-legacy'), { status: 'À faire' }));
  await assertFails(updateDoc(doc(worker, 'reclamations', 'legacy-normalized'), { observation: 'non autorisé' }));
  await assertFails(updateDoc(doc(worker, 'reclamations', 'legacy-normalized'), { teamId: 'team-a' }));
  await assertFails(getDoc(doc(worker, 'reclamations', 'private-unassigned')));
  await assertFails(getDoc(doc(worker, 'reclamations', 'targeted-no-primary')));
  await assertFails(getDoc(doc(worker, 'reclamations', 'legacy-other-site')));
  await assertFails(getDoc(doc(noPermission, 'reclamations', 'legacy-normalized')));
  await assertFails(updateDoc(doc(noPermission, 'reclamations', 'legacy-normalized'), { status: 'Fait' }));
  await assertFails(getDoc(doc(pending, 'reclamations', 'legacy-normalized')));
  await assertFails(getDocs(query(collection(worker, 'reclamations'), where('projectCode', '==', projectCode))));
});

test('legacy migration is dry-run by default, scoped to the chantier and idempotent', async () => {
  const migration = fileURLToPath(new URL('../functions/migrateLegacyReclamations.js', import.meta.url));
  const run = promisify(execFile);
  const args = [migration, '--project', projectId, '--chantier', projectCode];
  const readResult = async extra => JSON.parse((await run(process.execPath, [...args, ...extra])).stdout);
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'reclamations', 'legacy-empty-team'), {
      projectCode, teamId: '', createdBy: 'Ancien',
    });
    await setDoc(doc(db, 'reclamations', 'legacy-another-site'), {
      projectCode: 'SITE-2', createdBy: 'Ancien',
    });
    const snapshot = await getDoc(doc(db, 'reclamations', 'reclamation-legacy'));
    assert.equal('teamId' in snapshot.data(), false);
  });
  const worker = testEnv.authenticatedContext('worker-a').firestore();
  const lead = testEnv.authenticatedContext('lead-b').firestore();
  const legacyQuery = db => query(collection(db, 'reclamations'),
    where('projectCode', '==', projectCode), where('teamId', '==', null),
    where('targetTeamIds', '==', []), where('scopeType', '==', null));
  assert.equal((await assertSucceeds(getDocs(legacyQuery(worker)))).size, 0);
  assert.equal((await readResult([])).eligible, 2);
  assert.equal((await readResult(['--apply'])).updated, 2);
  assert.equal((await readResult(['--apply'])).updated, 0);
  const expected = ['legacy-empty-team', 'reclamation-legacy'];
  for (const db of [worker]) {
    const result = await assertSucceeds(getDocs(legacyQuery(db)));
    assert.deepEqual(result.docs.map(snapshot => snapshot.id).sort(), expected);
    await assertFails(getDoc(doc(db, 'reclamations', 'reclamation-c')));
    await assertFails(getDoc(doc(db, 'reclamations', 'legacy-another-site')));
  }
  await assertFails(getDocs(legacyQuery(lead)));
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const otherSite = await getDoc(doc(db, 'reclamations', 'legacy-another-site'));
    const otherTeam = await getDoc(doc(db, 'reclamations', 'reclamation-c'));
    assert.equal('teamId' in otherSite.data(), false);
    assert.equal(otherTeam.data().teamId, 'team-c');
  });
});

test('only project managers can modify equipment, including legacy unscoped tools', async () => {
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const leadDb = testEnv.authenticatedContext('lead-a').firestore();
  const workerDb = testEnv.authenticatedContext('worker-a').firestore();
  const companyAdminDb = testEnv.authenticatedContext('company-admin').firestore();

  await assertSucceeds(updateDoc(doc(adminDb, 'equipment', 'tool-legacy'), {
    assignedTo: 'Worker A',
  }));
  await assertSucceeds(updateDoc(doc(companyAdminDb, 'equipment', 'tool-a'), {
    status: 'En service',
  }));
  await assertFails(updateDoc(doc(leadDb, 'equipment', 'tool-a'), {
    status: 'En service',
  }));
  await assertFails(updateDoc(doc(workerDb, 'equipment', 'tool-a'), {
    assignedTo: 'Worker B',
  }));
});

test('equipment: leads use their team and the depot, managers see everything, workers report issues with an append-only history', async () => {
  const legacyNote = { id: 1730000000000, author: 'Admin', date: '2024-10-27', text: 'Création de la machine' };
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const base = { projectCode, brand: 'BOSCH', name: 'Batterie', status: 'Disponible' };
    await setDoc(doc(db, 'equipment', 'eq-depot'), { ...base, id: 'EQ-DEPOT', teamId: null, assignedUid: null, assignedTo: 'Dépôt Central', notes: [legacyNote] });
    await setDoc(doc(db, 'equipment', 'eq-team-a'), { ...base, id: 'EQ-A', teamId: 'team-a', assignedUid: 'worker-a', assignedTo: 'Worker A', status: 'Attribué', notes: [] });
    await setDoc(doc(db, 'equipment', 'eq-team-b'), { ...base, id: 'EQ-B', teamId: 'team-b', assignedUid: null, assignedTo: 'Team B', notes: [] });
  });
  const leadDb = testEnv.authenticatedContext('lead-a').firestore();
  const workerDb = testEnv.authenticatedContext('worker-a').firestore();
  const workerBDb = testEnv.authenticatedContext('worker-b').firestore();
  const managerDb = testEnv.authenticatedContext('equipment-manager').firestore();
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  let sequence = 0;
  const event = (uid, type, extra = {}) => ({
    id: `evt-${uid}-${sequence += 1}`, type, at: '2026-12-17T09:00:00.000Z', date: '2026-12-17',
    author: uid, byUid: uid, text: `${type} ${sequence}`, ...extra,
  });
  const at = '2026-12-17T09:00:00.000Z';

  // Lecture
  const depot = await assertSucceeds(getDocs(query(collection(leadDb, 'equipment'),
    where('projectCode', '==', projectCode), where('teamId', '==', null), where('assignedUid', '==', null))));
  assert.deepEqual(depot.docs.map(snapshot => snapshot.id), ['eq-depot']);
  const managed = await assertSucceeds(getDocs(query(collection(managerDb, 'equipment'), where('projectCode', '==', projectCode))));
  assert.ok(managed.docs.some(snapshot => snapshot.id === 'eq-team-b'));
  await assertFails(getDocs(query(collection(workerBDb, 'equipment'), where('projectCode', '==', projectCode))));
  await assertFails(getDocs(query(collection(workerBDb, 'equipment'),
    where('projectCode', '==', projectCode), where('teamId', '==', null), where('assignedUid', '==', null))));

  // Chef d'équipe : prend au dépôt pour son équipe, jamais sans entrée d'historique à son nom
  const takeFromDepot = { teamId: 'team-a', assignedUid: 'worker-a', assignedTo: 'Worker A', status: 'Attribué', updatedAt: at };
  await assertFails(updateDoc(doc(leadDb, 'equipment', 'eq-depot'), takeFromDepot));
  await assertFails(updateDoc(doc(leadDb, 'equipment', 'eq-depot'), { ...takeFromDepot, notes: arrayUnion(event('worker-a', 'assigned')) }));
  await assertFails(updateDoc(doc(leadDb, 'equipment', 'eq-depot'), { ...takeFromDepot, teamId: 'team-b', assignedUid: 'worker-b', notes: arrayUnion(event('lead-a', 'assigned')) }));
  await assertSucceeds(updateDoc(doc(leadDb, 'equipment', 'eq-depot'), { ...takeFromDepot, notes: arrayUnion(event('lead-a', 'assigned')) }));
  await assertFails(updateDoc(doc(leadDb, 'equipment', 'eq-team-b'), {
    teamId: 'team-a', assignedTo: 'Team A', updatedAt: at, notes: arrayUnion(event('lead-a', 'assigned')),
  }));
  await assertSucceeds(updateDoc(doc(leadDb, 'equipment', 'eq-team-a'), {
    teamId: null, assignedUid: null, assignedTo: 'Dépôt Central', status: 'Disponible', updatedAt: at, notes: arrayUnion(event('lead-a', 'returned')),
  }));
  await assertFails(updateDoc(doc(leadDb, 'equipment', 'eq-team-a'), {
    archivedAt: at, notes: arrayUnion(event('lead-a', 'note')),
  }));

  // Compagnon : signale un problème sur son outil, sans réaffecter ni réécrire l'historique
  await assertSucceeds(updateDoc(doc(workerDb, 'equipment', 'eq-depot'), {
    condition: 'broken', status: 'En révision', updatedAt: at, notes: arrayUnion(event('worker-a', 'condition', { condition: 'broken', note: 'Ne charge plus' })),
  }));
  await assertFails(updateDoc(doc(workerDb, 'equipment', 'eq-depot'), {
    condition: 'exploded', updatedAt: at, notes: arrayUnion(event('worker-a', 'condition')),
  }));
  await assertFails(updateDoc(doc(workerDb, 'equipment', 'eq-depot'), {
    assignedUid: null, teamId: null, assignedTo: 'Dépôt Central', notes: arrayUnion(event('worker-a', 'returned')),
  }));
  await assertFails(updateDoc(doc(workerDb, 'equipment', 'eq-depot'), { notes: [event('worker-a', 'note')] }));
  let history = [];
  await testEnv.withSecurityRulesDisabled(async context => {
    history = (await getDoc(doc(context.firestore(), 'equipment', 'eq-depot'))).data().notes;
  });
  assert.deepEqual(history.map(entry => entry.type || 'legacy'), ['legacy', 'assigned', 'condition']);
  await assertFails(updateDoc(doc(workerBDb, 'equipment', 'eq-team-a'), {
    condition: 'missing', status: 'En révision', updatedAt: at, notes: arrayUnion(event('worker-b', 'condition')),
  }));

  // Gestionnaire matériel : mouvement tracé partout sur le chantier
  await assertSucceeds(updateDoc(doc(managerDb, 'equipment', 'eq-team-b'), {
    teamId: 'team-b', assignedUid: 'worker-b', assignedTo: 'Worker B', status: 'Attribué', updatedAt: at,
    notes: arrayUnion(event('equipment-manager', 'assigned')),
  }));
  await assertFails(updateDoc(doc(managerDb, 'equipment', 'eq-team-b'), {
    name: 'Renamed', notes: arrayUnion(event('equipment-manager', 'note')),
  }));

  // Administrateur : retrait du parc et restauration, sans suppression
  await assertSucceeds(updateDoc(doc(adminDb, 'equipment', 'eq-team-b'), {
    archivedAt: at, archivedBy: 'admin-a', updatedAt: at, notes: arrayUnion(event('admin-a', 'archived')),
  }));
  await assertSucceeds(updateDoc(doc(adminDb, 'equipment', 'eq-team-b'), {
    archivedAt: null, archivedBy: null, category: 'Électroportatif', condition: 'repair', updatedAt: at,
    notes: arrayUnion(event('admin-a', 'restored')),
  }));

  // Modification de fiche (unitaire ou groupée) : administrateur uniquement, tracée dans l'historique
  const sheetEdit = (uid, fields) => ({
    ...fields, updatedAt: at,
    notes: arrayUnion(event(uid, 'edited', { changes: [{ field: 'category', from: 'Électroportatif', to: 'Batteries' }] })),
  });
  for (const id of ['eq-team-a', 'eq-team-b']) {
    await assertSucceeds(updateDoc(doc(adminDb, 'equipment', id), sheetEdit('admin-a', {
      brand: 'Bosch', name: 'Batterie 18V', id: `${id.toUpperCase()}-2`, category: 'Batteries', imageURL: 'data:image/jpeg;base64,AAAA',
    })));
  }
  await assertFails(updateDoc(doc(managerDb, 'equipment', 'eq-team-b'), sheetEdit('equipment-manager', { category: 'Autre' })));
  await assertFails(updateDoc(doc(managerDb, 'equipment', 'eq-team-b'), sheetEdit('equipment-manager', { brand: 'Makita' })));
  await assertFails(updateDoc(doc(leadDb, 'equipment', 'eq-depot'), sheetEdit('lead-a', { brand: 'Makita', name: 'Perceuse' })));
  await assertFails(updateDoc(doc(workerDb, 'equipment', 'eq-depot'), sheetEdit('worker-a', { category: 'Autre' })));
  await assertFails(updateDoc(doc(workerDb, 'equipment', 'eq-depot'), {
    updatedAt: at, notes: arrayUnion(event('worker-a', 'note', { changes: [{ field: 'brand', from: 'BOSCH', to: 'X' }] })),
  }));
  let edited = null;
  await testEnv.withSecurityRulesDisabled(async context => {
    edited = (await getDoc(doc(context.firestore(), 'equipment', 'eq-team-b'))).data();
  });
  assert.equal(edited.category, 'Batteries');
  assert.equal(edited.id, 'EQ-TEAM-B-2');
  assert.deepEqual(edited.notes.at(-1).changes, [{ field: 'category', from: 'Électroportatif', to: 'Batteries' }]);
});

test('equipment models: the group photo is readable by tool viewers and set only by the project admin', async () => {
  const modelId = `${projectCode}~abc12`;
  const model = uid => ({
    projectCode, key: 'bosch__batterie', brand: 'BOSCH', name: 'Batterie',
    imageURL: 'data:image/jpeg;base64,AAAA', updatedAt: '2026-12-17T09:00:00.000Z', updatedBy: uid,
  });
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const managerDb = testEnv.authenticatedContext('equipment-manager').firestore();
  const leadDb = testEnv.authenticatedContext('lead-a').firestore();
  const workerDb = testEnv.authenticatedContext('worker-a').firestore();
  const noToolsDb = testEnv.authenticatedContext('chat-member').firestore();
  const modelsQuery = db => query(collection(db, 'equipment_models'), where('projectCode', '==', projectCode));

  await assertFails(setDoc(doc(managerDb, 'equipment_models', modelId), model('equipment-manager')));
  await assertFails(setDoc(doc(leadDb, 'equipment_models', modelId), model('lead-a')));
  await assertFails(setDoc(doc(workerDb, 'equipment_models', modelId), model('worker-a')));
  await assertFails(setDoc(doc(adminDb, 'equipment_models', 'OTHER-SITE~abc12'), model('admin-a')));
  await assertFails(setDoc(doc(adminDb, 'equipment_models', modelId), model('someone-else')));
  await assertFails(setDoc(doc(adminDb, 'equipment_models', modelId), { ...model('admin-a'), imageURL: 'javascript:alert(1)' }));
  await assertFails(setDoc(doc(adminDb, 'equipment_models', modelId), { ...model('admin-a'), extra: true }));
  await assertSucceeds(setDoc(doc(adminDb, 'equipment_models', modelId), model('admin-a')));

  const seen = await assertSucceeds(getDocs(modelsQuery(workerDb)));
  assert.deepEqual(seen.docs.map(snapshot => snapshot.data().imageURL), ['data:image/jpeg;base64,AAAA']);
  await assertSucceeds(getDocs(modelsQuery(leadDb)));
  await assertFails(getDocs(modelsQuery(noToolsDb)));

  await assertSucceeds(setDoc(doc(adminDb, 'equipment_models', modelId), { ...model('admin-a'), imageURL: '' }));
  await assertFails(setDoc(doc(adminDb, 'equipment_models', modelId), { ...model('admin-a'), key: 'hilti__perfo' }));
  await assertFails(updateDoc(doc(managerDb, 'equipment_models', modelId), { imageURL: '', updatedBy: 'equipment-manager' }));
});

test('chat messages are realtime-readable and writable only within approved channel scope', async () => {
  const channelRef = (db, channelId) =>
    doc(db, 'chantiers', projectCode, 'chatChannels', channelId);
  const messagesRef = (db, channelId) =>
    collection(db, 'chantiers', projectCode, 'chatChannels', channelId, 'messages');
  const messageData = (authorUid, text = 'Message envoyÃ©') => ({
    text,
    authorUid,
    authorName: authorUid,
    createdAt: serverTimestamp(),
  });

  const workerADb = testEnv.authenticatedContext('worker-a').firestore();
  const workerBDb = testEnv.authenticatedContext('worker-b').firestore();
  const teamLeadDb = testEnv.authenticatedContext('lead-a').firestore();
  const chatMemberDb = testEnv.authenticatedContext('chat-member').firestore();
  const directionDb = testEnv.authenticatedContext('direction-office').firestore();
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();

  await assertSucceeds(getDoc(channelRef(workerADb, 'general')));
  const generalHistory = await assertSucceeds(getDocs(query(
    messagesRef(workerADb, 'general'),
    orderBy('createdAt', 'desc'),
    limit(100)
  )));
  assert.deepEqual(generalHistory.docs.map(snapshot => snapshot.id), ['general-message']);
  await assertSucceeds(addDoc(messagesRef(workerADb, 'general'), messageData('worker-a')));
  await assertSucceeds(addDoc(messagesRef(workerADb, 'general'), {
    ...messageData('worker-a'),
    authorName: 'Worker A',
  }));
  await assertFails(addDoc(messagesRef(workerADb, 'general'), messageData('worker-b')));
  await assertFails(addDoc(messagesRef(workerADb, 'general'), {
    ...messageData('worker-a'),
    authorName: 'Admin',
  }));

  await assertSucceeds(getDoc(channelRef(workerBDb, 'team-b')));
  await assertFails(getDoc(channelRef(workerBDb, 'team-a')));
  await assertFails(getDocs(messagesRef(workerBDb, 'team-a')));
  await assertFails(addDoc(messagesRef(workerBDb, 'team-a'), messageData('worker-b')));

  await assertSucceeds(getDoc(channelRef(teamLeadDb, 'team-a')));
  await assertSucceeds(getDocs(messagesRef(teamLeadDb, 'team-a')));
  await assertFails(getDoc(channelRef(teamLeadDb, 'team-b')));
  await assertFails(getDocs(messagesRef(teamLeadDb, 'team-b')));
  await assertFails(addDoc(messagesRef(teamLeadDb, 'team-b'), messageData('lead-a')));

  await assertSucceeds(getDoc(channelRef(chatMemberDb, 'team-a')));
  await assertSucceeds(getDoc(doc(chatMemberDb, 'chantier_teams', 'team-a')));
  await assertSucceeds(addDoc(messagesRef(chatMemberDb, 'team-a'), messageData('chat-member')));
  await assertFails(getDoc(channelRef(chatMemberDb, 'team-b')));
  await assertFails(getDoc(doc(chatMemberDb, 'chantier_teams', 'team-b')));
  await assertFails(addDoc(messagesRef(chatMemberDb, 'team-b'), messageData('chat-member')));

  await assertSucceeds(getDoc(channelRef(directionDb, 'team-b')));
  await assertSucceeds(getDocs(messagesRef(directionDb, 'team-b')));
  await assertSucceeds(getDoc(channelRef(adminDb, 'team-c')));
  await assertSucceeds(addDoc(messagesRef(adminDb, 'team-c'), messageData('admin-a')));

  for (const uid of ['pending-member', 'rejected-member']) {
    const unapprovedDb = testEnv.authenticatedContext(uid).firestore();
    await assertFails(getDoc(channelRef(unapprovedDb, 'general')));
    await assertFails(getDocs(messagesRef(unapprovedDb, 'general')));
    await assertFails(addDoc(messagesRef(unapprovedDb, 'general'), messageData(uid)));
  }

  await assertFails(addDoc(messagesRef(workerADb, 'general'), {
    ...messageData('worker-a'),
    text: 'x'.repeat(2001),
  }));
  await assertFails(updateDoc(doc(messagesRef(workerADb, 'general'), 'general-message'), {
    text: 'Message modifiÃ©',
  }));
  await assertFails(deleteDoc(doc(messagesRef(workerADb, 'general'), 'general-message')));
  await assertFails(setDoc(channelRef(workerADb, 'general'), {
    projectCode,
    channelId: 'general',
    channelType: 'team',
    teamId: 'team-a',
  }));

  await testEnv.withSecurityRulesDisabled(async context => {
    await deleteDoc(doc(context.firestore(), 'chantiers', projectCode, 'chatChannels', 'team-a'));
  });
  assert.equal((await assertSucceeds(getDoc(channelRef(chatMemberDb, 'team-a')))).exists(), false);
  await assertFails(getDoc(channelRef(workerBDb, 'team-a')));
  await assertSucceeds(setDoc(channelRef(chatMemberDb, 'team-a'), {
    projectCode,
    channelId: 'team-a',
    channelType: 'team',
    teamId: 'team-a',
  }));
});

test('security admin and team lead can create talks and read signatures in scope', async () => {
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  const lead = testEnv.authenticatedContext('lead-a').firestore();
  const workerB = testEnv.authenticatedContext('worker-b').firestore();
  const companyAdmin = testEnv.authenticatedContext('company-admin').firestore();
  const conductor = testEnv.authenticatedContext('conductor-a').firestore();
  const direction = testEnv.authenticatedContext('direction-office').firestore();
  const talk = (db, id) => doc(db, 'chantiers', projectCode, 'securityTalks', id);
  const signatures = (db, id) => collection(db, 'chantiers', projectCode, 'securityTalks', id, 'signatures');
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await updateDoc(doc(db, 'users', 'admin-a'), { firstName: 'Admin', name: 'A' });
    await updateDoc(doc(db, 'users', 'lead-a'), { firstName: 'Lead', name: 'A' });
    await setDoc(doc(signatures(db, 'security-team-b'), 'worker-b'), { signerUid: 'worker-b' });
    await setDoc(doc(signatures(db, 'security-team-a'), 'worker-a'), { signerUid: 'worker-a' });
  });
  const payload = (uid, name, shareScope, teamId) => ({
    projectCode, title: 'EPI', meetingDate: '2026-02-02', summary: 'Contrôle EPI',
    attendees: [{ uid, name }], shareScope, teamId, authorUid: uid, authorName: name,
    createdAt: serverTimestamp(),
  });
  const cases = [
    ['admin global create', () => setDoc(talk(admin, 'admin-global'), payload('admin-a', 'Admin A', 'all', null))],
    ['admin other team create', () => setDoc(talk(admin, 'admin-team'), payload('admin-a', 'Admin A', 'team', 'team-b'))],
    ['lead team create', () => setDoc(talk(lead, 'lead-team'), payload('lead-a', 'Lead A', 'team', 'team-a'))],
    ['company admin team create', () => setDoc(talk(companyAdmin, 'company-team'), payload('company-admin', 'company-admin', 'team', 'team-b'))],
    ['conductor team create', () => setDoc(talk(conductor, 'conductor-team'), payload('conductor-a', 'conductor-a', 'team', 'team-b'))],
    ['direction team create', () => setDoc(talk(direction, 'direction-team'), payload('direction-office', 'direction-office', 'team', 'team-b'))],
    ['admin other team signatures', () => getDocs(signatures(admin, 'security-team-b'))],
    ['company admin other team signatures', () => getDocs(signatures(companyAdmin, 'security-team-b'))],
    ['conductor other team signatures', () => getDocs(signatures(conductor, 'security-team-b'))],
    ['direction other team signatures', () => getDocs(signatures(direction, 'security-team-b'))],
    ['lead own team signatures', () => getDocs(signatures(lead, 'security-team-a'))],
    ['admin global signatures', () => getDocs(signatures(admin, 'security-all'))],
  ];
  const failures = [];
  for (const [label, run] of cases) {
    try { await run(); } catch (error) { failures.push(`${label}: ${error.message}`); }
  }
  assert.deepEqual(failures, []);
  await assertFails(getDocs(signatures(lead, 'security-team-b')));
  await assertFails(getDocs(signatures(workerB, 'security-team-a')));
  await assertFails(setDoc(talk(lead, 'lead-other-team'), payload('lead-a', 'Lead A', 'team', 'team-b')));
  await assertFails(setDoc(talk(admin, 'spoofed-author'), payload('admin-a', 'Someone Else', 'all', null)));
  await assertFails(setDoc(talk(admin, 'too-many-attendees'), {
    ...payload('admin-a', 'Admin A', 'all', null),
    attendees: Array.from({ length: 101 }, (_, index) => ({ uid: `user-${index}`, name: 'Worker' })),
  }));
  await assertFails(updateDoc(talk(admin, 'admin-global'), { title: 'Changed' }));
});

test('security writes use exact available profile names for incomplete or untrimmed profiles', async () => {
  const db = testEnv.authenticatedContext('admin-a').firestore();
  for (const [index, profile] of [
    { firstName: 'Alice', name: '' },
    { firstName: '', name: 'Martin' },
    { firstName: ' Alice ', name: ' Martin ' },
    { firstName: '', name: '' },
  ].entries()) {
    await testEnv.withSecurityRulesDisabled(async context => {
      await updateDoc(doc(context.firestore(), 'users', 'admin-a'), profile);
    });
    const authorName = securityAuthorName(profile, 'admin-a');
    const ref = doc(db, 'chantiers', projectCode, 'securityTalks', `name-${index}`);
    await assertSucceeds(setDoc(ref, {
      projectCode, title: 'EPI', meetingDate: '2026-02-02', summary: 'EPI',
      attendees: [{ uid: 'admin-a', name: authorName }], shareScope: 'all', teamId: null,
      authorUid: 'admin-a', authorName, createdAt: serverTimestamp(),
    }));
    await assertSucceeds(setDoc(doc(ref, 'signatures', 'admin-a'), {
      signerUid: 'admin-a', signerName: authorName, signatureData: 'data:image/png;base64,AAAA',
      signedAt: serverTimestamp(),
    }));
  }
});

test('security company managers can access team signatures with legacy membership fields', async () => {
  const db = testEnv.authenticatedContext('company-admin').firestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantier_members', `company-admin_${projectCode}`), {
      chantierRole: deleteField(),
      terrainRole: deleteField(),
    });
  });
  const ref = collection(db, 'chantiers', projectCode, 'securityTalks', 'security-team-b', 'signatures');
  await assertSucceeds(getDocs(ref));
});

test('security signature badge can read its own missing or existing document without widening team access', async () => {
  const workerDb = testEnv.authenticatedContext('worker-a').firestore();
  const signature = (db, talkId) => doc(db, 'chantiers', projectCode, 'securityTalks', talkId, 'signatures', 'worker-a');
  const missing = await assertSucceeds(getDoc(signature(workerDb, 'security-all')));
  assert.equal(missing.exists(), false);
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(signature(context.firestore(), 'security-all'), { signerUid: 'worker-a', signerName: 'Worker A' });
  });
  const existing = await assertSucceeds(getDoc(signature(workerDb, 'security-all')));
  assert.equal(existing.data().signerUid, 'worker-a');
  await assertFails(getDoc(signature(workerDb, 'security-team-b')));
});

test('security talks enforce approved project and team visibility and immutable creation records', async () => {
  const talksRef = db => collection(db, 'chantiers', projectCode, 'securityTalks');
  const talkRef = (db, id) => doc(db, 'chantiers', projectCode, 'securityTalks', id);
  const signatureRef = (db, talkId, uid) => doc(
    db,
    'chantiers',
    projectCode,
    'securityTalks',
    talkId,
    'signatures',
    uid
  );
  const talkData = (authorUid, shareScope = 'all', teamId = null) => ({
    projectCode,
    title: 'Port des Ã©quipements de protection',
    meetingDate: '2026-02-02',
    summary: 'ContrÃ´le des EPI avant la prise de poste.',
    attendees: [{ uid: authorUid, name: 'Membre prÃ©sent' }],
    shareScope,
    teamId,
    authorUid,
    authorName: authorUid,
    createdAt: serverTimestamp(),
  });
  const signatureData = (uid, signerName = uid) => ({
    signerUid: uid,
    signerName,
    signatureData: 'data:image/png;base64,AAAA',
    signedAt: serverTimestamp(),
  });
  const securityNotification = (
    talkId,
    scopeType,
    teamId,
    targetUserUid = 'worker-a',
    targetUserId = 301
  ) => ({
    projectCode,
    targetUserId,
    targetUserUid,
    tabName: 'security',
    title: 'Nouvelle causerie sÃ©curitÃ©',
    message: 'Nouvelle causerie Ã  consulter.',
    teamId,
    scopeType,
    isGlobalAdminBroadcast: false,
    securityTalkId: talkId,
    createdByUid: 'worker-a',
    createdAt: new Date().toISOString(),
    read: false,
  });
  const siteWideQuery = db => query(
    talksRef(db),
    where('projectCode', '==', projectCode),
    where('shareScope', '==', 'all'),
    where('teamId', '==', null)
  );
  const teamQuery = (db, teamId) => query(
    talksRef(db),
    where('projectCode', '==', projectCode),
    where('shareScope', '==', 'team'),
    where('teamId', '==', teamId)
  );

  const workerADb = testEnv.authenticatedContext('worker-a').firestore();
  const workerBDb = testEnv.authenticatedContext('worker-b').firestore();
  const teamLeadDb = testEnv.authenticatedContext('lead-a').firestore();
  const directionDb = testEnv.authenticatedContext('direction-office').firestore();
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();

  assert.deepEqual(
    (await assertSucceeds(getDocs(siteWideQuery(workerBDb)))).docs.map(snapshot => snapshot.id),
    ['security-all']
  );
  assert.deepEqual(
    (await assertSucceeds(getDocs(siteWideQuery(teamLeadDb)))).docs.map(snapshot => snapshot.id),
    ['security-all']
  );
  assert.deepEqual(
    (await assertSucceeds(getDocs(siteWideQuery(adminDb)))).docs.map(snapshot => snapshot.id),
    ['security-all']
  );
  assert.deepEqual(
    (await assertSucceeds(getDocs(teamQuery(workerADb, 'team-a')))).docs.map(snapshot => snapshot.id),
    ['security-team-a']
  );
  assert.deepEqual(
    (await assertSucceeds(getDocs(teamQuery(adminDb, 'team-b')))).docs.map(snapshot => snapshot.id),
    ['security-team-b']
  );
  await assertFails(getDocs(teamQuery(workerADb, 'team-b')));
  await assertFails(getDocs(query(
    talksRef(workerADb),
    where('projectCode', '==', projectCode),
    where('shareScope', '==', 'team')
  )));
  await assertFails(getDoc(talkRef(workerBDb, 'security-team-a')));
  await assertSucceeds(getDoc(talkRef(teamLeadDb, 'security-team-a')));
  await assertFails(getDoc(talkRef(teamLeadDb, 'security-team-b')));
  await assertSucceeds(getDoc(talkRef(directionDb, 'security-team-b')));
  await assertSucceeds(getDoc(talkRef(adminDb, 'security-team-b')));

  for (const uid of ['pending-member', 'rejected-member']) {
    const unapprovedDb = testEnv.authenticatedContext(uid).firestore();
    await assertFails(getDocs(siteWideQuery(unapprovedDb)));
    await assertFails(getDoc(talkRef(unapprovedDb, 'security-all')));
    await assertFails(setDoc(
      talkRef(unapprovedDb, `security-${uid}`),
      talkData(uid)
    ));
  }
  await assertFails(getDoc(doc(
    workerADb,
    'chantiers',
    'SITE-2',
    'securityTalks',
    'security-all'
  )));

  await assertSucceeds(setDoc(
    signatureRef(workerADb, 'security-all', 'worker-a'),
    signatureData('worker-a')
  ));
  await assertSucceeds(setDoc(
    signatureRef(workerADb, 'security-team-a', 'worker-a'),
    signatureData('worker-a')
  ));
  await assertFails(setDoc(
    talkRef(workerADb, 'security-author-spoof'),
    { ...talkData('worker-a'), authorName: 'Admin' }
  ));
  await assertSucceeds(setDoc(
    talkRef(workerADb, 'security-author-valid'),
    { ...talkData('worker-a', 'team', 'team-a'), authorName: 'Worker A' }
  ));
  await assertFails(setDoc(
    signatureRef(workerBDb, 'security-team-a', 'worker-b'),
    signatureData('worker-b')
  ));
  await assertFails(setDoc(
    signatureRef(workerADb, 'security-all', 'worker-b'),
    signatureData('worker-b')
  ));
  await assertFails(updateDoc(
    signatureRef(workerADb, 'security-all', 'worker-a'),
    { signerName: 'Another member' }
  ));
  await assertFails(deleteDoc(signatureRef(workerADb, 'security-all', 'worker-a')));
  assert.equal((await assertSucceeds(getDocs(collection(
    workerBDb,
    'chantiers',
    projectCode,
    'securityTalks',
    'security-all',
    'signatures'
  )))).size, 1);
  await assertFails(getDocs(collection(
    workerBDb,
    'chantiers',
    projectCode,
    'securityTalks',
    'security-team-a',
    'signatures'
  )));
  await assertSucceeds(getDocs(collection(
    teamLeadDb,
    'chantiers',
    projectCode,
    'securityTalks',
    'security-team-a',
    'signatures'
  )));

  await testEnv.withSecurityRulesDisabled(async context => {
    const adminDb = context.firestore();
    await setDoc(
      doc(adminDb, 'notifications', 'security-security-all-worker-a'),
      securityNotification('security-all', 'user', null)
    );
    await setDoc(
      doc(adminDb, 'notifications', 'security-security-all-worker-b'),
      securityNotification('security-all', 'user', null, 'worker-b', 302)
    );
    await setDoc(
      doc(adminDb, 'notifications', 'security-security-team-a-worker-a'),
      securityNotification('security-team-a', 'team', 'team-a')
    );
    await setDoc(
      doc(adminDb, 'notifications', 'security-security-team-b-worker-b'),
      securityNotification('security-team-b', 'team', 'team-b', 'worker-b', 302)
    );
  });
  await assertFails(setDoc(
    doc(workerADb, 'notifications', 'security-client-forged-worker-a'),
    securityNotification('security-all', 'user', null)
  ));
  await assertFails(setDoc(
    doc(workerADb, 'notifications', 'security-client-forged-team-worker-a'),
    securityNotification('security-team-a', 'team', 'team-a')
  ));
  const globalSecurityNotifications = query(
    collection(workerADb, 'notifications'),
    where('projectCode', '==', projectCode),
    where('tabName', '==', 'security'),
    where('scopeType', '==', 'user'),
    where('teamId', '==', null),
    where('targetUserId', '==', 301)
  );
  assert.deepEqual(
    (await assertSucceeds(getDocs(globalSecurityNotifications))).docs.map(snapshot => snapshot.id),
    ['security-security-all-worker-a']
  );
  const workerBGlobalNotifications = await assertSucceeds(getDocs(query(
    collection(workerBDb, 'notifications'),
    where('projectCode', '==', projectCode),
    where('tabName', '==', 'security'),
    where('scopeType', '==', 'user'),
    where('teamId', '==', null),
    where('targetUserId', '==', 302)
  )));
  assert.deepEqual(workerBGlobalNotifications.docs.map(snapshot => snapshot.id), [
    'security-security-all-worker-b',
  ]);
  await assertFails(updateDoc(
    doc(workerADb, 'notifications', 'security-security-all-worker-a'),
    { read: true }
  ));
  await assertSucceeds(updateDoc(
    doc(workerADb, 'notifications', 'security-security-all-worker-a'),
    { readBy: arrayUnion('worker-a') }
  ));
  assert.equal((await getDoc(
    doc(workerBDb, 'notifications', 'security-security-all-worker-b')
  )).data().readBy, undefined);
  const teamSecurityNotifications = query(
    collection(workerADb, 'notifications'),
    where('projectCode', '==', projectCode),
    where('tabName', '==', 'security'),
    where('scopeType', '==', 'team'),
    where('teamId', '==', 'team-a'),
    where('targetUserId', '==', 301)
  );
  assert.deepEqual(
    (await assertSucceeds(getDocs(teamSecurityNotifications))).docs.map(snapshot => snapshot.id),
    ['security-security-team-a-worker-a']
  );
  await assertFails(getDocs(query(
    collection(workerBDb, 'notifications'),
    where('projectCode', '==', projectCode),
    where('tabName', '==', 'security'),
    where('scopeType', '==', 'team'),
    where('teamId', '==', 'team-a'),
    where('targetUserId', '==', 301)
  )));
  await assertFails(getDocs(query(
    collection(workerBDb, 'notifications'),
    where('projectCode', '==', projectCode),
    where('tabName', '==', 'security'),
    where('scopeType', '==', 'user'),
    where('teamId', '==', null),
    where('targetUserId', '==', 301)
  )));

  // Diffusion à tout le chantier : administrateurs, bureau/coordination et chefs d'équipe, pas les compagnons.
  await assertFails(setDoc(talkRef(workerADb, 'security-new-all'), talkData('worker-a')));
  await assertSucceeds(setDoc(talkRef(teamLeadDb, 'security-lead-all'), talkData('lead-a')));
  await assertSucceeds(setDoc(talkRef(directionDb, 'security-office-all'), talkData('direction-office')));
  await assertSucceeds(setDoc(talkRef(adminDb, 'security-admin-all'), talkData('admin-a')));
  await assertSucceeds(setDoc(
    talkRef(workerADb, 'security-new-team-a'),
    talkData('worker-a', 'team', 'team-a')
  ));
  await assertFails(setDoc(
    talkRef(workerADb, 'security-new-team-b'),
    talkData('worker-a', 'team', 'team-b')
  ));
  await assertFails(setDoc(
    talkRef(workerADb, 'security-invalid-all-team'),
    talkData('worker-a', 'all', 'team-a')
  ));
  await assertFails(setDoc(
    talkRef(workerADb, 'security-invalid-team'),
    talkData('worker-a', 'team', 'unknown-team')
  ));
  await assertFails(setDoc(
    talkRef(workerADb, 'security-impersonated-author'),
    talkData('worker-b')
  ));
  await assertSucceeds(setDoc(
    talkRef(directionDb, 'security-direction-team-b'),
    talkData('direction-office', 'team', 'team-b')
  ));
  await assertFails(updateDoc(talkRef(workerADb, 'security-all'), {
    summary: 'RÃ©sumÃ© modifiÃ©',
  }));
  await assertFails(deleteDoc(talkRef(workerADb, 'security-all')));
});

test('account approval: browser batches can no longer approve a request (approveMember function only)', async () => {
  const code = 'CHANTIER-1433';
  const pendingProfile = uid => ({
    uid,
    status: 'pending',
    role: 'Employe',
    userIdNum: 900,
    projectCode: code,
    activeChantierCode: code,
    canAddRequest: false,
    canAddReclamation: false,
    canViewPlanning: false,
    canViewRequests: false,
    canViewReclamations: false,
    canViewWorkers: false,
    canViewTools: false,
    canViewPointage: false,
  });
  const pendingMember = uid => ({
    userUid: uid,
    projectCode: code,
    status: 'pending',
    chantierRole: 'member',
    approvedAt: null,
  });
  const approver = (uid, chantierRole, projectCodeValue = code) => ([
    { uid, status: 'approved', role: chantierRole === 'admin' ? 'admin' : 'Employe', accountTier: 'creator',
      projectCode: projectCodeValue, activeChantierCode: projectCodeValue, userIdNum: 1 },
    { userUid: uid, projectCode: projectCodeValue, status: 'approved', chantierRole },
  ]);

  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'chantiers', code), { code, createdByUid: 'boss' });
    for (const [uid, chantierRole, approverCode] of [
      ['boss', 'admin', code],
      ['plain-member', 'member', code],
      ['other-admin', 'admin', 'CHANTIER-9999'],
    ]) {
      const [profile, member] = approver(uid, chantierRole, approverCode);
      await setDoc(doc(db, 'users', uid), profile);
      await setDoc(doc(db, 'chantier_members', `${uid}_${approverCode}`), member);
    }
    const [directorProfile, directorMember] = approver('director', 'member');
    await setDoc(doc(db, 'users', 'director'), directorProfile);
    await setDoc(doc(db, 'chantier_members', `director_${code}`), {
      ...directorMember, terrainRole: 'direction_chantier',
    });
    for (const uid of ['marina', 'marina-2', 'marina-3', 'marina-4', 'legacy-missing',
      'legacy-invalid', 'legacy-true', 'legacy-false', 'legacy-string-true', 'invalid-status',
      'role-companion', 'role-interim', 'role-lead', 'role-intervenant', 'role-direction', 'role-office']) {
      const profile = pendingProfile(uid);
      if (uid === 'legacy-missing') delete profile.canAddRequest;
      if (uid === 'legacy-invalid') profile.canAddRequest = 'invalid';
      if (uid === 'legacy-true') profile.canAddRequest = true;
      if (uid === 'legacy-string-true') profile.canAddRequest = 'true';
      if (uid === 'invalid-status') profile.status = 'rejected';
      await setDoc(doc(db, 'users', uid), profile);
      await setDoc(doc(db, 'chantier_members', `${uid}_${code}`), pendingMember(uid));
    }
  });

  const approve = (authUid, uid, { memberOverrides = {}, userOverrides = {} } = {}) => {
    const db = testEnv.authenticatedContext(authUid).firestore();
    const batch = writeBatch(db);
    batch.update(doc(db, 'chantier_members', `${uid}_${code}`), {
      status: 'approved',
      chantierRole: 'member',
      teamId: null,
      terrainRole: 'compagnon',
      canManageEquipment: false,
      canDispatchReclamations: false,
      allowedTeamIds: [],
      approvedAt: '2026-12-10T10:00:00.000Z',
      approvedBy: authUid,
      ...memberOverrides,
    });
    batch.update(doc(db, 'users', uid), {
      status: 'approved',
      role: 'Employe',
      canViewPlanning: true,
      canViewRequests: false,
      canViewReclamations: true,
      canViewWorkers: false,
      canViewTools: false,
      canViewPointage: true,
      canAddReclamation: false,
      notifTabs: { planning: true, reclamations: true },
      projectCode: code,
      activeChantierCode: code,
      canAddRequest: false,
      ...userOverrides,
    });
    return batch.commit();
  };

  // La validation d'une demande passe uniquement par la Cloud Function approveMember (qui compte les
  // places de la formule) : aucun lot écrit depuis le navigateur ne peut passer une adhésion à « approved »,
  // même pour un administrateur ou la direction de chantier.
  await assertFails(approve('boss', 'marina'));
  await assertFails(approve('director', 'marina-3'));
  await assertFails(approve('plain-member', 'marina-2'));
  await assertFails(approve('other-admin', 'marina-2'));
  await assertFails(approve('boss', 'legacy-true', { userOverrides: { canAddRequest: true } }));
  for (const uid of ['role-companion', 'role-interim', 'role-lead', 'role-intervenant', 'role-direction', 'role-office']) {
    await assertFails(approve('boss', uid));
  }
  const bossMemberDb = testEnv.authenticatedContext('boss').firestore();
  await assertFails(updateDoc(doc(bossMemberDb, 'chantier_members', `marina-4_${code}`), {
    status: 'approved', approvedAt: '2026-12-10T10:00:00.000Z', approvedBy: 'boss',
  }));
  // Refuser une demande reste possible depuis le navigateur.
  await assertSucceeds(updateDoc(doc(bossMemberDb, 'chantier_members', `marina-4_${code}`), {
    status: 'rejected', rejectedAt: '2026-12-10T10:00:00.000Z', rejectedBy: 'boss',
  }));

  // Profil validé (par la fonction) : l'administrateur peut ensuite ajuster son rôle, sans « admin ».
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await updateDoc(doc(db, 'users', 'role-office'), { status: 'approved', role: 'Bureau / Coordination' });
    await updateDoc(doc(db, 'chantier_members', `role-office_${code}`), { status: 'approved' });
  });

  const bossDb = testEnv.authenticatedContext('boss').firestore();
  await assertFails(updateDoc(doc(bossDb, 'users', 'role-office'), { role: ' ADMIN ' }));
  // Rôle affiché et droits : uniquement par la Cloud Function updateMemberPermissions.
  await assertFails(updateDoc(doc(bossDb, 'users', 'role-office'), { role: 'Bureau' }));
  // Identité d'un autre membre : par la Cloud Function updateMemberProfile.
  await assertFails(updateDoc(doc(bossDb, 'users', 'role-office'), { firstName: 'Corrigé' }));
  await assertFails(updateDoc(doc(bossDb, 'users', 'role-office'), { canAddRequest: true }));
  const memberDb = testEnv.authenticatedContext('plain-member').firestore();
  await assertFails(updateDoc(doc(memberDb, 'users', 'role-office'), { role: 'Bureau / Coordination' }));
});

const utcDate = offsetDays => new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000)
  .toISOString()
  .slice(0, 10);

const workerPointage = (date, overrides = {}) => ({
  userId: 301,
  userName: 'A',
  projectCode,
  date,
  status: 'Présent',
  hours: 8,
  absenceReason: '',
  startTime: '08:00',
  endTime: '17:00',
  state: 'submitted',
  isValidated: false,
  submittedAt: '2026-12-17T08:00:00.000Z',
  updatedAt: '2026-12-17T08:00:00.000Z',
  reviewedByUid: null,
  reviewedAt: null,
  rejectReason: null,
  changeRequest: null,
  userUid: 'worker-a',
  teamId: 'team-a',
  scopeType: 'team',
  createdByUid: 'worker-a',
  ...overrides,
});

test('pointage: a worker submits only valid days in the last 7 days and never validates', async () => {
  const db = testEnv.authenticatedContext('worker-a').firestore();
  const today = utcDate(0);
  await assertSucceeds(setDoc(doc(db, 'pointages', `${projectCode}_301_${today}`), workerPointage(today)));
  await assertSucceeds(setDoc(doc(db, 'pointages', `${projectCode}_301_${utcDate(-6)}`), workerPointage(utcDate(-6), {
    status: 'Absence', hours: 0, absenceReason: '', startTime: '', endTime: '',
  })));
  await assertFails(setDoc(doc(db, 'pointages', `${projectCode}_301_${utcDate(2)}`), workerPointage(utcDate(2))));
  await assertFails(setDoc(doc(db, 'pointages', `${projectCode}_301_${utcDate(-10)}`), workerPointage(utcDate(-10))));
  await assertFails(setDoc(doc(db, 'pointages', `${projectCode}_301_${utcDate(-1)}`), workerPointage(utcDate(-1), {
    state: 'validated', isValidated: true,
  })));
  await assertFails(setDoc(doc(db, 'pointages', `${projectCode}_301_${utcDate(-2)}`), workerPointage(utcDate(-2), {
    status: 'Maladie', hours: 0,
  })));
  await assertFails(setDoc(doc(db, 'pointages', `${projectCode}_301_${utcDate(-3)}`), workerPointage(utcDate(-3), {
    hours: 0,
  })));
  await assertFails(setDoc(doc(db, 'pointages', `${projectCode}_301_${utcDate(-4)}`), workerPointage(utcDate(-4), {
    status: 'Absence', hours: 8,
  })));
  await assertSucceeds(updateDoc(doc(db, 'pointages', `${projectCode}_301_${today}`), {
    hours: 7.5, updatedAt: '2026-12-17T09:00:00.000Z',
  }));
});

test('pointage: a validated day is locked for the worker except for a correction request', async () => {
  const today = utcDate(0);
  const id = `${projectCode}_301_${today}`;
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'pointages', id), workerPointage(today, {
      state: 'validated', isValidated: true, reviewedByUid: 'lead-a', reviewedAt: '2026-12-17T10:00:00.000Z',
    }));
    const { state: _state, ...legacyValidated } = workerPointage(today);
    await setDoc(doc(context.firestore(), 'pointages', 'legacy-validated'), {
      ...legacyValidated, isValidated: true,
    });
  });
  const db = testEnv.authenticatedContext('worker-a').firestore();
  await assertFails(updateDoc(doc(db, 'pointages', id), {
    hours: 10, state: 'submitted', isValidated: false, reviewedByUid: null, reviewedAt: null,
  }));
  await assertFails(updateDoc(doc(db, 'pointages', id), { hours: 10 }));
  const changeRequest = {
    status: 'Présent', hours: 9, startTime: '08:00', endTime: '18:00', absenceReason: '',
    reason: 'Oubli d’une heure', requestedAt: '2026-12-17T11:00:00.000Z',
  };
  await assertSucceeds(updateDoc(doc(db, 'pointages', id), { changeRequest, updatedAt: '2026-12-17T11:00:00.000Z' }));
  await assertFails(updateDoc(doc(db, 'pointages', id), { changeRequest: { ...changeRequest, reason: '' } }));
  await assertFails(updateDoc(doc(db, 'pointages', id), { changeRequest: { ...changeRequest, hours: 30 } }));
  await assertSucceeds(updateDoc(doc(db, 'pointages', id), { changeRequest: null }));
  await assertFails(updateDoc(doc(db, 'pointages', 'legacy-validated'), { status: 'DemandeModification', isValidated: false }));
});

test('pointage: team leads and admins validate, reject and correct within their scope', async () => {
  const today = utcDate(0);
  const id = `${projectCode}_301_${today}`;
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'pointages', id), workerPointage(today));
    await setDoc(doc(context.firestore(), 'pointages', 'worker-b-day'), workerPointage(today, {
      userId: 302, userUid: 'worker-b', teamId: 'team-b', createdByUid: 'worker-b',
    }));
  });
  const leadDb = testEnv.authenticatedContext('lead-a').firestore();
  const validation = {
    state: 'validated', isValidated: true, reviewedByUid: 'lead-a', reviewedAt: '2026-12-17T12:00:00.000Z',
    rejectReason: null, updatedAt: '2026-12-17T12:00:00.000Z',
  };
  await assertFails(updateDoc(doc(leadDb, 'pointages', id), { state: 'validated', isValidated: false }));
  await assertSucceeds(updateDoc(doc(leadDb, 'pointages', id), validation));
  await assertFails(updateDoc(doc(leadDb, 'pointages', 'worker-b-day'), validation));
  await assertSucceeds(updateDoc(doc(leadDb, 'pointages', id), {
    state: 'rejected', isValidated: false, rejectReason: 'Heures à revoir',
  }));

  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  await assertSucceeds(updateDoc(doc(adminDb, 'pointages', 'worker-b-day'), {
    ...validation, reviewedByUid: 'admin-a', hours: 7.5,
  }));
  await assertFails(updateDoc(doc(adminDb, 'pointages', 'worker-b-day'), { userId: 999 }));

  const workerDb = testEnv.authenticatedContext('worker-a').firestore();
  await assertSucceeds(setDoc(doc(workerDb, 'pointages', id), {
    status: 'Présent', hours: 8, absenceReason: '', startTime: '08:00', endTime: '17:00',
    state: 'submitted', isValidated: false, submittedAt: '2026-12-17T13:00:00.000Z',
    updatedAt: '2026-12-17T13:00:00.000Z', reviewedByUid: null, reviewedAt: null,
    rejectReason: null, changeRequest: null, userId: 301, userName: 'A', projectCode, date: today,
  }, { merge: true }));
});

test('pointage: a worker without team submits a user-scoped day and an admin fills a missing day', async () => {
  const today = utcDate(0);
  const soloDb = testEnv.authenticatedContext('conductor-b').firestore();
  await assertSucceeds(setDoc(doc(soloDb, 'pointages', `${projectCode}_403_${today}`), workerPointage(today, {
    userId: 403, userUid: 'conductor-b', createdByUid: 'conductor-b', teamId: null, scopeType: 'user',
  })));
  await assertFails(setDoc(doc(soloDb, 'pointages', `${projectCode}_403_${utcDate(-1)}`), workerPointage(utcDate(-1), {
    userId: 403, userUid: 'conductor-b', createdByUid: 'conductor-b', teamId: null, scopeType: 'team',
  })));
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  await assertSucceeds(setDoc(doc(adminDb, 'pointages', `${projectCode}_302_${utcDate(-20)}`), workerPointage(utcDate(-20), {
    userId: 302, userUid: 'worker-b', teamId: 'team-b', createdByUid: 'admin-a',
    state: 'validated', isValidated: true, reviewedByUid: 'admin-a', reviewedAt: '2026-12-17T12:00:00.000Z',
  })));
  await assertFails(setDoc(doc(adminDb, 'pointages', `${projectCode}_302_${utcDate(-21)}`), workerPointage(utcDate(-21), {
    userId: 302, userUid: 'worker-b', teamId: 'team-b', createdByUid: 'admin-a',
    state: 'validated', isValidated: false,
  })));
});

test('pointage: a lead or an admin records a missed day or an upcoming leave, only inside their scope', async () => {
  const review = uid => ({ createdByUid: uid, submittedAt: null, state: 'validated', isValidated: true, reviewedByUid: uid, reviewedAt: '2026-12-17T12:00:00.000Z' });
  const leave = { status: 'Congés', hours: 0, startTime: '', endTime: '' };
  const teamB = { userId: 302, userUid: 'worker-b', teamId: 'team-b' };
  const save = (uid, date, extra) => {
    const data = workerPointage(utcDate(date), { ...review(uid), ...extra });
    return setDoc(doc(testEnv.authenticatedContext(uid).firestore(), 'pointages', `${projectCode}_${data.userId}_${data.date}`), data);
  };
  await assertSucceeds(save('lead-a', -1));
  await assertSucceeds(save('lead-a', 2, leave));
  await assertFails(save('lead-a', 2, { ...leave, ...teamB }));
  await assertSucceeds(save('admin-a', 2, { ...leave, ...teamB }));
  await assertFails(save('worker-a', 3, leave));
});

test('notifications: created by Cloud Functions only, personal documents read by their recipient, read state per user', async () => {
  const leadDb = testEnv.authenticatedContext('lead-a').firestore();
  const workerADb = testEnv.authenticatedContext('worker-a').firestore();
  const workerBDb = testEnv.authenticatedContext('worker-b').firestore();
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const strangerDb = testEnv.authenticatedContext('stranger-notification').firestore();
  const inDays = days => Timestamp.fromDate(new Date(Date.now() + days * 86400000));
  const teamNotification = (extra = {}) => ({
    projectCode, targetUserId: 'all', tabName: 'planning', title: 'Nouvelle feuille de route',
    message: 'Planning mis à jour', teamId: 'team-a', scopeType: 'team', isGlobalAdminBroadcast: false,
    createdByUid: 'lead-a', createdAt: new Date().toISOString(), read: false, readBy: [], expireAt: inDays(7),
    ...extra,
  });
  const personalNotification = (uid, extra = {}) => ({
    projectCode, targetUserUid: uid, scopeType: 'user', teamId: null, isGlobalAdminBroadcast: false,
    tabName: 'tools', title: '2 outils attribués', message: 'Perfo (P-1), Visseuse (V-2)', language: 'fr',
    textKey: 'tools.assigned', textParams: { count: 2 }, createdByUid: 'lead-a',
    createdAt: new Date().toISOString(), read: false, readBy: [], expireAt: inDays(7),
    ...extra,
  });
  const create = (db, id, data) => setDoc(doc(db, 'notifications', id), data);

  // Création : aucune notification écrite par un client, quel que soit son rôle ou la forme du document
  await assertFails(create(leadDb, 'n-lead-team', teamNotification()));
  await assertFails(create(workerBDb, 'n-worker-team', teamNotification({ createdByUid: 'worker-b', teamId: 'team-b', tabName: 'requests' })));
  await assertFails(create(adminDb, 'n-admin-project', teamNotification({
    createdByUid: 'admin-a', teamId: null, scopeType: 'project', isGlobalAdminBroadcast: true,
  })));
  await assertFails(create(adminDb, 'n-admin-user', teamNotification({
    createdByUid: 'admin-a', teamId: null, scopeType: 'user', targetUserId: 301,
  })));
  await assertFails(create(adminDb, 'n-admin-personal', personalNotification('worker-a', { createdByUid: 'admin-a' })));
  await assertFails(create(workerADb, 'n-self-personal', personalNotification('worker-a', { createdByUid: 'worker-a' })));
  await assertFails(addDoc(collection(leadDb, 'notifications'), personalNotification('worker-b')));

  await testEnv.withSecurityRulesDisabled(async context => {
    const serverDb = context.firestore();
    await setDoc(doc(serverDb, 'notifications', 'n-team-a'), teamNotification());
    await setDoc(doc(serverDb, 'notifications', 'p-worker-a'), personalNotification('worker-a'));
    await setDoc(doc(serverDb, 'notifications', 'p-worker-b'), personalNotification('worker-b', { tabName: 'requests' }));
    await setDoc(doc(serverDb, 'notifications', 'p-stranger'), personalNotification('stranger-notification'));
  });

  // Notification personnelle : visible de son seul destinataire, membre du chantier, par lecture ou requête UID
  await assertSucceeds(getDoc(doc(workerADb, 'notifications', 'p-worker-a')));
  await assertFails(getDoc(doc(workerBDb, 'notifications', 'p-worker-a')));
  await assertFails(getDoc(doc(leadDb, 'notifications', 'p-worker-a')));
  await assertFails(getDoc(doc(adminDb, 'notifications', 'p-worker-a')));
  await assertFails(getDoc(doc(strangerDb, 'notifications', 'p-stranger')));
  const personalQuery = (db, uid) => query(
    collection(db, 'notifications'),
    where('projectCode', '==', projectCode),
    where('targetUserUid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  const own = await assertSucceeds(getDocs(personalQuery(workerADb, 'worker-a')));
  assert.deepEqual(own.docs.map(document => document.id), ['p-worker-a']);
  await assertSucceeds(getDocs(personalQuery(workerBDb, 'worker-b')));
  await assertFails(getDocs(personalQuery(workerBDb, 'worker-a')));
  await assertFails(getDocs(personalQuery(adminDb, 'worker-a')));
  await assertFails(getDocs(personalQuery(strangerDb, 'stranger-notification')));
  await assertSucceeds(updateDoc(doc(workerADb, 'notifications', 'p-worker-a'), { readBy: arrayUnion('worker-a') }));
  await assertFails(updateDoc(doc(workerBDb, 'notifications', 'p-worker-a'), { readBy: arrayUnion('worker-b') }));
  await assertFails(updateDoc(doc(workerADb, 'notifications', 'p-worker-a'), { title: 'Modifié' }));
  await assertFails(deleteDoc(doc(workerADb, 'notifications', 'p-worker-a')));

  // Lecture : chacun ne s'ajoute que lui-même, sans changer l'état des autres
  const ref = db => doc(db, 'notifications', 'n-team-a');
  await assertFails(updateDoc(ref(workerADb), { read: true }));
  await assertFails(updateDoc(ref(workerADb), { readBy: arrayUnion('lead-a') }));
  await assertFails(updateDoc(ref(workerADb), { readBy: ['worker-a', 'lead-a'] }));
  await assertSucceeds(updateDoc(ref(workerADb), { readBy: arrayUnion('worker-a') }));
  await assertFails(updateDoc(ref(workerADb), { readBy: arrayUnion('worker-a') }));
  await assertFails(updateDoc(ref(leadDb), { readBy: [] }));
  await assertSucceeds(updateDoc(ref(leadDb), { readBy: arrayUnion('lead-a') }));
  await assertFails(updateDoc(ref(leadDb), { readBy: arrayUnion('lead-a'), title: 'Modifié' }));
  await assertFails(deleteDoc(ref(leadDb)));

  let stored = null;
  await testEnv.withSecurityRulesDisabled(async context => {
    stored = (await getDoc(doc(context.firestore(), 'notifications', 'n-team-a'))).data();
  });
  assert.deepEqual(stored.readBy, ['worker-a', 'lead-a']);
  assert.equal(stored.read, false);
  assert.ok(stored.expireAt instanceof Object);
});

test('team leads edit and delete only the team plans they created, administrators keep every plan', async () => {
  const leadADb = testEnv.authenticatedContext('lead-a').firestore();
  const leadBDb = testEnv.authenticatedContext('lead-b').firestore();
  const workerADb = testEnv.authenticatedContext('worker-a').firestore();
  const adminDb = testEnv.authenticatedContext('admin-a').firestore();
  const teamPlan = (createdByUid, teamId) => ({
    projectCode, teamId, scopeType: 'team', createdByUid, isGlobalAdminBroadcast: false,
    targetUserId: 'all', targetUserIds: ['all'], date: '2026-03-02', formattedDate: '02/03/2026',
    tasksList: [{ title: 'Pose', timeLabel: '08h00 - 17h00' }], files: [],
  });
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'plans', 'plan-lead-own'), teamPlan('lead-a', 'team-a'));
    await setDoc(doc(db, 'plans', 'plan-lead-own-2'), teamPlan('lead-a', 'team-a'));
    await setDoc(doc(db, 'plans', 'plan-lead-old-team'), teamPlan('lead-a', 'team-b'));
    await setDoc(doc(db, 'plans', 'plan-admin-team-a'), teamPlan('admin-a', 'team-a'));
    await setDoc(doc(db, 'plans', 'plan-admin-team-b'), teamPlan('admin-a', 'team-b'));
  });

  await assertSucceeds(updateDoc(doc(leadADb, 'plans', 'plan-lead-own'), { date: '2026-03-03', formattedDate: '03/03/2026' }));
  await assertFails(updateDoc(doc(leadADb, 'plans', 'plan-lead-own'), { targetUserId: 302, targetUserIds: [302] }));
  await assertFails(updateDoc(doc(leadADb, 'plans', 'plan-lead-own'), { teamId: 'team-b' }));
  await assertFails(updateDoc(doc(leadADb, 'plans', 'plan-admin-team-a'), { date: '2026-03-03' }));
  await assertFails(deleteDoc(doc(leadADb, 'plans', 'plan-admin-team-a')));
  await assertFails(deleteDoc(doc(leadADb, 'plans', 'plan-lead-old-team')));
  await assertFails(deleteDoc(doc(leadBDb, 'plans', 'plan-lead-own')));
  await assertFails(deleteDoc(doc(workerADb, 'plans', 'plan-lead-own')));
  await assertSucceeds(deleteDoc(doc(leadADb, 'plans', 'plan-lead-own')));
  // Modification par remplacement (suppression puis recréation), comme dans l'application.
  const replace = writeBatch(leadADb);
  replace.delete(doc(leadADb, 'plans', 'plan-lead-own-2'));
  replace.set(doc(leadADb, 'plans', 'plan-lead-own-2-new'), teamPlan('lead-a', 'team-a'));
  await assertSucceeds(replace.commit());
  await assertSucceeds(updateDoc(doc(adminDb, 'plans', 'plan-admin-team-b'), { targetName: 'Équipe B' }));
  await assertSucceeds(deleteDoc(doc(adminDb, 'plans', 'plan-lead-old-team')));
});

test('a material request needs only the requester UID, and a legacy id when given must be his own', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'users', 'uid-only'), {
      uid: 'uid-only', status: 'approved', activeChantierCode: projectCode,
      canViewPlanning: true, canViewRequests: true, canViewReclamations: true,
      canViewWorkers: true, canViewTools: true, canViewPointage: true,
    });
    const { userIdNum: _legacyId, ...uidOnlyMembership } = membership({ uid: 'uid-only', teamId: 'team-a' });
    await setDoc(doc(db, 'chantier_members', `uid-only_${projectCode}`), uidOnlyMembership);
  });
  const uidOnlyDb = testEnv.authenticatedContext('uid-only').firestore();
  const workerADb = testEnv.authenticatedContext('worker-a').firestore();
  const request = (requesterUid, requesterId) => ({
    projectCode, items: 'Vis 6x60', quantity: 3, urgency: 'Normal', description: '',
    teamId: 'team-a', scopeType: 'team', createdByUid: requesterUid, requesterUid,
    requester: requesterUid, requesterId, status: 'En attente', createdAt: '2026-12-18', receivedDate: null,
  });
  await assertSucceeds(setDoc(doc(uidOnlyDb, 'requests', 'request-uid-only'), request('uid-only', null)));
  await assertFails(setDoc(doc(uidOnlyDb, 'requests', 'request-uid-only-spoof'), request('uid-only', 301)));
  await assertSucceeds(setDoc(doc(workerADb, 'requests', 'request-legacy-own'), request('worker-a', 301)));
  await assertSucceeds(setDoc(doc(workerADb, 'requests', 'request-legacy-null'), request('worker-a', null)));
  await assertFails(setDoc(doc(workerADb, 'requests', 'request-legacy-spoof'), request('worker-a', 302)));
  await assertFails(setDoc(doc(workerADb, 'requests', 'request-other-uid'), request('uid-only', null)));
  const own = await assertSucceeds(getDocs(query(
    collection(uidOnlyDb, 'requests'),
    where('projectCode', '==', projectCode),
    where('requesterUid', '==', 'uid-only')
  )));
  assert.deepEqual(own.docs.map(document => document.id), ['request-uid-only']);
});

test('team leads cannot create teams, archive the chantier or change its work schedule; site direction can', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'users', 'direction-site'), { uid: 'direction-site', status: 'approved', userIdNum: 410 });
    await setDoc(doc(db, 'chantier_members', `direction-site_${projectCode}`), membership({
      uid: 'direction-site', userIdNum: 410, terrainRole: 'direction_chantier',
    }));
  });
  const schedule = {
    days: {
      mon: { start: '07:30', end: '16:30' }, tue: { start: '07:30', end: '16:30' }, wed: { start: '07:30', end: '16:30' },
      thu: { start: '07:30', end: '16:30' }, fri: { start: '07:30', end: '15:30' }, sat: null, sun: null,
    },
    lunchStart: '12:00',
    breakMinutes: 60,
    quietHours: 'workingHours',
  };
  const team = uid => ({
    projectCode, name: 'Nouvelle équipe', createdByUid: uid, status: 'active',
    createdAt: '2026-12-18T08:00:00.000Z', updatedAt: '2026-12-18T08:00:00.000Z',
  });
  const scheduleUpdate = uid => ({ workSchedule: schedule, workScheduleUpdatedAt: serverTimestamp(), workScheduleUpdatedBy: uid });

  for (const uid of ['lead-a', 'worker-a', 'direction-office']) {
    const db = testEnv.authenticatedContext(uid).firestore();
    await assertFails(setDoc(doc(db, 'chantier_teams', `team-by-${uid}`), team(uid)));
    await assertFails(updateDoc(doc(db, 'chantier_teams', 'team-a'), { name: 'Renommée', updatedAt: '2026-12-18T09:00:00.000Z' }));
    await assertFails(updateDoc(doc(db, 'chantiers', projectCode), scheduleUpdate(uid)));
    await assertFails(updateDoc(doc(db, 'chantiers', projectCode), {
      workSchedule: deleteField(), workScheduleUpdatedAt: serverTimestamp(), workScheduleUpdatedBy: uid,
    }));
    await assertFails(updateDoc(doc(db, 'chantiers', projectCode), { status: 'archived' }));
    await assertFails(updateDoc(doc(db, 'chantiers', projectCode), { status: 'archived', archivedAt: serverTimestamp(), archivedBy: uid }));
  }

  for (const uid of ['direction-site', 'admin-a']) {
    const db = testEnv.authenticatedContext(uid).firestore();
    await assertSucceeds(setDoc(doc(db, 'chantier_teams', `team-by-${uid}`), team(uid)));
    await assertSucceeds(updateDoc(doc(db, 'chantiers', projectCode), scheduleUpdate(uid)));
    // L'archivage reste réservé à la Cloud Function setChantierArchived, même pour l'administrateur.
    await assertFails(updateDoc(doc(db, 'chantiers', projectCode), { status: 'archived' }));
  }
});

test('outillage cloisonné : en attente bloqué, compagnon limité à ses outils, chef à son équipe, gestionnaires et dépôt entreprise', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const base = { projectCode, brand: 'MARQUE', name: 'Outil', status: 'Attribué', notes: [] };
    await setDoc(doc(db, 'equipment', 'own-worker-a'), { ...base, id: 'OWN-A', teamId: 'team-a', assignedUid: 'worker-a' });
    await setDoc(doc(db, 'equipment', 'mate-lead-a'), { ...base, id: 'MATE-A', teamId: 'team-a', assignedUid: 'dispatcher-a' });
    await setDoc(doc(db, 'equipment', 'other-team-b'), { ...base, id: 'OTHER-B', teamId: 'team-b', assignedUid: 'worker-b' });
    await setDoc(doc(db, 'equipment', 'site-free'), { ...base, id: 'FREE', teamId: null, assignedUid: null, assignedTo: 'Dépôt Central', status: 'Disponible' });
    await setDoc(doc(db, 'equipment', 'site-2-tool'), { ...base, projectCode: 'SITE-2', id: 'S2', teamId: null, assignedUid: null, companyId: 'company-a' });
    await setDoc(doc(db, 'equipment', 'depot-a'), {
      ...base, projectCode: 'DEPOT-company-a', locationType: 'depot', companyId: 'company-a', id: 'DEPOT-1', teamId: null, assignedUid: null,
    });
    // Conducteur de l'entreprise rattaché aux deux chantiers.
    await setDoc(doc(db, 'chantier_members', 'conductor-a_SITE-2'), { ...membership({ uid: 'conductor-a', userIdNum: 402 }), projectCode: 'SITE-2' });
  });
  const ctx = uid => testEnv.authenticatedContext(uid).firestore();
  const ids = snapshot => snapshot.docs.map(item => item.id).sort();
  const equipment = (db, ...constraints) => getDocs(query(collection(db, 'equipment'), ...constraints));

  // Compte en attente : ni outillage, ni matériel, ni réclamations, ni planning.
  const pending = ctx('pending-member');
  for (const name of ['equipment', 'requests', 'reclamations', 'plans', 'pointages']) {
    await assertFails(getDocs(query(collection(pending, name), where('projectCode', '==', projectCode))));
  }
  await assertFails(getDoc(doc(pending, 'equipment', 'site-free')));

  // Compagnon : uniquement ses outils, jamais ceux d'un collègue, même de son équipe.
  const worker = ctx('worker-a');
  assert.deepEqual(ids(await assertSucceeds(equipment(worker, where('projectCode', '==', projectCode), where('assignedUid', '==', 'worker-a')))), ['own-worker-a']);
  await assertFails(equipment(worker, where('projectCode', '==', projectCode), where('teamId', '==', 'team-a')));
  await assertFails(equipment(worker, where('projectCode', '==', projectCode)));
  await assertFails(getDoc(doc(worker, 'equipment', 'mate-lead-a')));
  await assertFails(getDoc(doc(worker, 'equipment', 'site-free')));

  // Chef d'équipe : son équipe (outils de ses membres compris) et le chantier sans affectation ;
  // jamais l'outil d'un membre d'une autre équipe ni le dépôt de l'entreprise.
  const lead = ctx('lead-a');
  assert.deepEqual(ids(await assertSucceeds(equipment(lead, where('projectCode', '==', projectCode), where('teamId', '==', 'team-a')))).filter(id => id !== 'tool-a'),
    ['mate-lead-a', 'own-worker-a']);
  await assertSucceeds(getDoc(doc(lead, 'equipment', 'site-free')));
  await assertFails(getDoc(doc(lead, 'equipment', 'other-team-b')));
  await assertFails(equipment(lead, where('projectCode', '==', projectCode), where('teamId', '==', 'team-b')));
  await assertFails(getDoc(doc(lead, 'equipment', 'depot-a')));

  // Conducteur de l'entreprise : chacun des chantiers de son périmètre en entier (vue « Tous mes chantiers »).
  const conductor = ctx('conductor-a');
  await assertSucceeds(equipment(conductor, where('projectCode', '==', projectCode)));
  assert.deepEqual(ids(await assertSucceeds(equipment(conductor, where('projectCode', '==', 'SITE-2')))), ['site-2-tool', 'tool-site-2']);
  await assertFails(equipment(conductor, where('companyId', '==', 'company-a'), where('locationType', '==', 'depot')));

  // Gestionnaire outillage désigné et administrateur : tout le parc du chantier, anciens outils compris.
  assert.ok(ids(await assertSucceeds(equipment(ctx('equipment-manager'), where('projectCode', '==', projectCode)))).includes('other-team-b'));
  const admin = ctx('admin-a');
  assert.ok(ids(await assertSucceeds(equipment(admin, where('projectCode', '==', projectCode)))).includes('tool-legacy'));

  // Dépôt : administrateur de son entreprise seulement.
  assert.deepEqual(ids(await assertSucceeds(equipment(ctx('company-admin'), where('companyId', '==', 'company-a'), where('locationType', '==', 'depot')))), ['depot-a']);
  await assertSucceeds(getDoc(doc(ctx('company-admin'), 'equipment', 'depot-a')));
  await assertFails(equipment(ctx('company-admin-other'), where('companyId', '==', 'company-a'), where('locationType', '==', 'depot')));
  await assertFails(getDoc(doc(ctx('company-admin-other'), 'equipment', 'depot-a')));

  // Entreprise, emplacement et dépôt : jamais écrits par le navigateur.
  const created = { projectCode, id: 'NEW-1', name: 'Neuf', createdByUid: 'admin-a', teamId: null, assignedUid: null, status: 'Disponible' };
  await assertFails(setDoc(doc(admin, 'equipment', 'new-with-company'), { ...created, companyId: 'company-a' }));
  await assertFails(setDoc(doc(admin, 'equipment', 'new-at-depot'), { ...created, locationType: 'depot' }));
  await assertSucceeds(setDoc(doc(admin, 'equipment', 'new-plain'), created));
  await assertFails(updateDoc(doc(admin, 'equipment', 'site-free'), { companyId: 'company-b' }));
  await assertFails(updateDoc(doc(admin, 'equipment', 'site-free'), { projectCode: 'SITE-2' }));
  await assertFails(updateDoc(doc(ctx('company-admin'), 'equipment', 'depot-a'), { name: 'Renommé' }));
  await assertFails(deleteDoc(doc(ctx('company-admin'), 'equipment', 'depot-a')));
});

test('outillage en prêt : lecture par l\'emprunteur et l\'administration du chantier emprunteur, aucune écriture du navigateur', async () => {
  const loan = { active: true, fromProjectCode: projectCode, fromUid: 'worker-a', toUid: 'worker-c', toProjectCode: 'SITE-2', dueAt: '2026-12-31', loanedBy: 'admin-a' };
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const base = { projectCode, companyId: 'company-a', brand: 'MARQUE', name: 'Outil', status: 'Attribué', condition: 'ok', notes: [] };
    await setDoc(doc(db, 'equipment', 'loaned'), { ...base, id: 'LOAN-1', teamId: 'team-a', assignedUid: 'worker-a', loan });
    await setDoc(doc(db, 'equipment', 'returned'), { ...base, id: 'LOAN-2', teamId: null, assignedUid: null, assignedTo: 'Dépôt Central', status: 'Disponible', loan: { ...loan, active: false } });
    // Chantier emprunteur : un administrateur (sans accès à SITE-1) et un compagnon.
    await setDoc(doc(db, 'users', 'site2-admin'), { uid: 'site2-admin', status: 'approved', userIdNum: 500, canViewTools: true });
    await setDoc(doc(db, 'chantier_members', 'site2-admin_SITE-2'), { ...membership({ uid: 'site2-admin', userIdNum: 500, role: 'admin' }), projectCode: 'SITE-2' });
    await setDoc(doc(db, 'chantier_members', 'worker-b_SITE-2'), { ...membership({ uid: 'worker-b', userIdNum: 302 }), projectCode: 'SITE-2' });
  });
  const ctx = uid => testEnv.authenticatedContext(uid).firestore();
  const ids = snapshot => snapshot.docs.map(item => item.id).sort();
  const equipment = (db, ...constraints) => getDocs(query(collection(db, 'equipment'), ...constraints));
  const active = where('loan.active', '==', true);

  // Emprunteur : ses prêts en cours seulement (requête bornée par loan.active), même sans accès au chantier d'origine.
  const borrower = ctx('worker-c');
  assert.deepEqual(ids(await assertSucceeds(equipment(borrower, where('loan.toUid', '==', 'worker-c'), active))), ['loaned']);
  await assertSucceeds(getDoc(doc(borrower, 'equipment', 'loaned')));
  await assertFails(getDoc(doc(borrower, 'equipment', 'returned')));
  await assertFails(equipment(borrower, where('loan.toUid', '==', 'worker-c')));
  await assertFails(equipment(ctx('worker-b'), where('loan.toUid', '==', 'worker-c'), active));

  // Administration du chantier emprunteur : les outils prêtés à SITE-2, jamais le reste du parc d'origine.
  const site2 = ctx('site2-admin');
  assert.deepEqual(ids(await assertSucceeds(equipment(site2, where('loan.toProjectCode', '==', 'SITE-2'), active))), ['loaned']);
  await assertSucceeds(getDoc(doc(site2, 'equipment', 'loaned')));
  await assertFails(getDoc(doc(site2, 'equipment', 'returned')));
  await assertFails(equipment(site2, where('projectCode', '==', projectCode)));
  await assertFails(equipment(site2, where('loan.toProjectCode', '==', 'SITE-2')));
  // Compagnon du chantier emprunteur, autre entreprise : rien.
  await assertFails(equipment(ctx('worker-b'), where('loan.toProjectCode', '==', 'SITE-2'), active));
  await assertFails(getDoc(doc(ctx('company-admin-other'), 'equipment', 'loaned')));

  // Chantier d'origine : toujours visible (le prêt ne change pas la propriété)…
  await assertSucceeds(getDoc(doc(ctx('admin-a'), 'equipment', 'loaned')));
  await assertSucceeds(getDoc(doc(ctx('worker-a'), 'equipment', 'loaned')));
  // … mais verrouillé : ni affectation, ni état, ni fiche, ni suppression, ni retour par le navigateur.
  const event = (uid, type) => ({ id: `${uid}-${type}`, type, at: '2026-12-20T10:00:00.000Z', author: uid, byUid: uid, text: type });
  await assertFails(updateDoc(doc(ctx('admin-a'), 'equipment', 'loaned'), { teamId: null, assignedUid: null, assignedTo: 'Dépôt Central', status: 'Disponible', notes: arrayUnion(event('admin-a', 'returned')) }));
  await assertFails(updateDoc(doc(ctx('equipment-manager'), 'equipment', 'loaned'), { condition: 'broken', notes: arrayUnion(event('equipment-manager', 'condition')) }));
  await assertFails(updateDoc(doc(ctx('worker-a'), 'equipment', 'loaned'), { condition: 'broken', notes: arrayUnion(event('worker-a', 'condition')) }));
  await assertFails(updateDoc(doc(ctx('admin-a'), 'equipment', 'loaned'), { name: 'Renommé' }));
  await assertFails(updateDoc(doc(ctx('admin-a'), 'equipment', 'loaned'), { 'loan.active': false }));
  await assertFails(deleteDoc(doc(ctx('admin-a'), 'equipment', 'loaned')));
  // Après le retour (loan.active false) : écritures habituelles, mais jamais sur le prêt lui-même.
  await assertSucceeds(updateDoc(doc(ctx('admin-a'), 'equipment', 'returned'), { name: 'Renommé' }));
  await assertFails(updateDoc(doc(ctx('admin-a'), 'equipment', 'returned'), { 'loan.active': true }));
  // Un prêt ne se crée jamais depuis le navigateur.
  const created = { projectCode, id: 'NEW-LOAN', name: 'Neuf', createdByUid: 'admin-a', teamId: null, assignedUid: null, status: 'Disponible' };
  await assertFails(setDoc(doc(ctx('admin-a'), 'equipment', 'new-loan'), { ...created, loan }));
  await assertSucceeds(setDoc(doc(ctx('admin-a'), 'equipment', 'new-plain'), created));
});

test('outillage par personne (mode assignee) : administrateur et gestionnaire du parc, chef d\'équipe, détenteur, mode par chantier inchangé', async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'companies', 'co-z'), { equipmentMode: 'assignee', equipmentManagerUids: ['equipment-manager'] });
    await setDoc(doc(db, 'companies', 'co-p'), { equipmentMode: 'project', equipmentManagerUids: ['equipment-manager'] });
    await setDoc(doc(db, 'users', 'z-admin'), { uid: 'z-admin', status: 'approved', companyId: 'co-z', companyRole: 'company_admin' });
    await setDoc(doc(db, 'users', 'ex-interim'), { uid: 'ex-interim', status: 'approved' });
    const base = { companyId: 'co-z', brand: 'MARQUE', name: 'Outil', status: 'Attribué', notes: [] };
    await setDoc(doc(db, 'equipment', 'z-held-a'), { ...base, projectCode, id: 'Z-A', assignedUid: 'worker-a', teamId: 'team-a', teamProjectCode: projectCode });
    await setDoc(doc(db, 'equipment', 'z-held-b'), { ...base, projectCode, id: 'Z-B', assignedUid: 'worker-b', teamId: 'team-b', teamProjectCode: projectCode });
    await setDoc(doc(db, 'equipment', 'z-depot'), { ...base, projectCode: 'DEPOT-co-z', locationType: 'depot', id: 'Z-D', assignedUid: null, teamId: null, status: 'Disponible' });
    // Intérimaire en fin de mission : plus aucune adhésion, l'outil reste à récupérer.
    await setDoc(doc(db, 'equipment', 'z-ex'), { ...base, projectCode: 'SITE-9', id: 'Z-X', assignedUid: 'ex-interim', teamId: null });
    // Entreprise restée en mode par chantier : aucune branche « par personne ».
    await setDoc(doc(db, 'equipment', 'p-held'), { ...base, companyId: 'co-p', projectCode: 'SITE-2', id: 'P-1', assignedUid: 'worker-a', teamId: null });
    // Prêt vers SITE-1 à un membre de l'équipe A (lecture par son chef d'équipe).
    await setDoc(doc(db, 'equipment', 'loan-team-a'), {
      ...base, companyId: 'company-a', projectCode: 'SITE-2', id: 'L-A', assignedUid: null, teamId: null,
      loan: { active: true, toProjectCode: projectCode, toTeamId: 'team-a', toUid: 'worker-a' },
    });
  });
  const ctx = uid => testEnv.authenticatedContext(uid).firestore();
  const ids = snapshot => snapshot.docs.map(item => item.id).sort();
  const equipment = (db, ...constraints) => getDocs(query(collection(db, 'equipment'), ...constraints));
  const company = id => where('companyId', '==', id);

  // Administrateur de l'entreprise et gestionnaire du parc désigné : tout le parc de l'entreprise.
  assert.deepEqual(ids(await assertSucceeds(equipment(ctx('z-admin'), company('co-z')))), ['z-depot', 'z-ex', 'z-held-a', 'z-held-b']);
  assert.deepEqual(ids(await assertSucceeds(equipment(ctx('equipment-manager'), company('co-z')))), ['z-depot', 'z-ex', 'z-held-a', 'z-held-b']);
  await assertFails(equipment(ctx('worker-c'), company('co-z')));
  await assertFails(equipment(ctx('company-admin'), company('co-z')));
  await assertFails(equipment(ctx('z-admin'), where('assignedUid', '==', 'worker-a')));
  // Mode par chantier : la liste de gestionnaires n'ouvre rien, le parc reste lu chantier par chantier.
  await assertFails(equipment(ctx('equipment-manager'), company('co-p')));

  // Chef d'équipe : les outils détenus par son équipe (teamProjectCode + teamId), jamais une autre équipe.
  const lead = ctx('lead-a');
  assert.deepEqual(ids(await assertSucceeds(equipment(lead, company('co-z'), where('teamProjectCode', '==', projectCode), where('teamId', '==', 'team-a')))), ['z-held-a']);
  await assertFails(equipment(lead, company('co-z'), where('teamProjectCode', '==', projectCode), where('teamId', '==', 'team-b')));
  await assertFails(equipment(lead, company('co-z')));

  // Détenteur : ses outils seulement ; l'intérimaire sans adhésion garde les siens jusqu'à la restitution.
  assert.deepEqual(ids(await assertSucceeds(equipment(ctx('worker-a'), company('co-z'), where('assignedUid', '==', 'worker-a')))), ['z-held-a']);
  await assertFails(equipment(ctx('worker-a'), company('co-z'), where('assignedUid', '==', 'worker-b')));
  await assertFails(getDoc(doc(ctx('worker-a'), 'equipment', 'z-depot')));
  await assertFails(equipment(ctx('worker-a'), company('co-p'), where('assignedUid', '==', 'worker-a')));
  const exInterim = ctx('ex-interim');
  assert.deepEqual(ids(await assertSucceeds(equipment(exInterim, company('co-z'), where('assignedUid', '==', 'ex-interim')))), ['z-ex']);
  await testEnv.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), 'equipment', 'z-ex'), {
    assignedUid: null, projectCode: 'DEPOT-co-z', locationType: 'depot',
  }));
  await assertFails(getDoc(doc(exInterim, 'equipment', 'z-ex')));

  // Prêt : le chef d'équipe de l'emprunteur le voit sur le chantier emprunteur, pas l'autre chef d'équipe.
  const loanTo = (team) => [where('loan.toProjectCode', '==', projectCode), where('loan.toTeamId', '==', team), where('loan.active', '==', true)];
  assert.deepEqual(ids(await assertSucceeds(equipment(lead, ...loanTo('team-a')))), ['loan-team-a']);
  await assertFails(equipment(ctx('lead-b'), ...loanTo('team-a')));
  await assertFails(equipment(ctx('worker-b'), ...loanTo('team-a')));

  // Écritures : inchangées (aucune nouvelle branche) ; le détenteur ne se réattribue rien.
  await assertFails(updateDoc(doc(ctx('worker-a'), 'equipment', 'z-held-a'), { assignedUid: 'worker-b' }));
});

test('outillage par personne : verrou d\'affectation côté navigateur, autres écritures et mode par chantier inchangés', async () => {
  const base = { brand: 'MARQUE', name: 'Outil', status: 'Attribué', projectCode, notes: [], assignedUid: 'worker-a', teamId: 'team-a', assignedTo: 'Équipe A' };
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'companies', 'co-z'), { equipmentMode: 'assignee' });
    await setDoc(doc(db, 'companies', 'co-p'), { equipmentMode: 'project' });
    await setDoc(doc(db, 'equipment', 'z-held'), { ...base, companyId: 'co-z', id: 'Z-1', teamProjectCode: projectCode });
    await setDoc(doc(db, 'equipment', 'p-held'), { ...base, companyId: 'co-p', id: 'P-1' });
    await setDoc(doc(db, 'equipment', 'nodoc-held'), { ...base, companyId: 'co-sans-document', id: 'N-1' });
    await setDoc(doc(db, 'equipment', 'legacy-held'), { ...base, id: 'L-1' });
  });
  const admin = testEnv.authenticatedContext('admin-a').firestore();
  const reassign = { assignedUid: 'worker-b', teamId: 'team-b', assignedTo: 'Équipe B' };

  // Mode assignee : l'affectation (personne, équipe, chantier d'équipe) ne se change que côté serveur.
  await assertFails(updateDoc(doc(admin, 'equipment', 'z-held'), reassign));
  await assertFails(updateDoc(doc(admin, 'equipment', 'z-held'), { teamId: 'team-b' }));
  await assertFails(updateDoc(doc(admin, 'equipment', 'z-held'), { teamProjectCode: 'SITE-2' }));
  await assertFails(updateDoc(doc(admin, 'equipment', 'z-held'), { assignedUserId: 'worker-b' }));
  // Les autres modifications restent ouvertes au gestionnaire du chantier.
  await assertSucceeds(updateDoc(doc(admin, 'equipment', 'z-held'), { name: 'Renommé', condition: 'Bon' }));

  // Mode par chantier (document d'entreprise présent, absent, ou outil sans entreprise) : comportement inchangé.
  await assertSucceeds(updateDoc(doc(admin, 'equipment', 'p-held'), reassign));
  await assertSucceeds(updateDoc(doc(admin, 'equipment', 'nodoc-held'), reassign));
  await assertSucceeds(updateDoc(doc(admin, 'equipment', 'legacy-held'), reassign));
});

// ---------- Étape 1 de l'audit : numéro de compte, feuilles d'équipe, externes ----------

test('signup: the numeric id must date from the signup itself, so a colleague number cannot be taken', async () => {
  const essentiel = { billingPlan: 'essentiel' };
  const signup = (name, number, extra = {}) => signupBatch(`num-${name}`, `NUM-${name.toUpperCase()}`, essentiel,
    { id: number, userIdNum: number, ...extra });
  await assertFails(signup('stolen', 301));
  await assertFails(signup('old', Date.now() - 10 * 60000));
  await assertFails(signup('future', Date.now() + 10 * 60000));
  await assertFails(signup('text', String(Date.now())));
  await assertFails(signup('split', Date.now(), { id: 301 }));
  await assertSucceeds(signup('ok', Date.now()));

  const db = testEnv.authenticatedContext('num-ok').firestore();
  await assertFails(updateDoc(doc(db, 'users', 'num-ok'), { userIdNum: 301 }));
  await assertFails(updateDoc(doc(db, 'users', 'num-ok'), { id: 301 }));

  // Même contrôle pour un compagnon qui rejoint un chantier (compte en attente).
  const join = async (uid, number) => {
    const memberDb = testEnv.authenticatedContext(uid).firestore();
    const batch = writeBatch(memberDb);
    batch.set(doc(memberDb, 'users', uid), {
      uid, firestoreId: uid, id: number, userIdNum: number, name: 'M', firstName: 'N', sharePhone: true, role: 'Employé',
      team: 'Ouvriers', status: 'pending', projectCode, activeChantierCode: projectCode, canCreateChantiers: false,
      accountTier: 'member', createdChantiersCount: 0, joinedAt: '2026-03-01', restModeEnabled: true,
      canViewPlanning: false, canViewRequests: false, canViewReclamations: false, canViewWorkers: false,
      canViewTools: false, canViewPointage: false, canAddReclamation: false, canAddRequest: false,
      notifTabs: { planning: false }, language: 'fr',
    });
    batch.set(doc(memberDb, 'chantier_members', `${uid}_${projectCode}`), {
      userUid: uid, projectCode, status: 'pending', chantierRole: 'member',
    });
    return batch.commit();
  };
  await assertFails(join('join-stolen', 301));
  await assertSucceeds(join('join-ok', Date.now()));
});

test('team plans sent to everyone stay inside their team; personal plans follow their recipient', async () => {
  const plan = (teamId, targetUserId, extra = {}) => ({
    projectCode, teamId, scopeType: 'team', isGlobalAdminBroadcast: false, createdByUid: 'admin-a',
    date: '2026-03-01', tasksList: [], targetUserId, targetUserIds: [targetUserId], ...extra,
  });
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'plans', 'all-a'), plan('team-a', 'all'));
    await setDoc(doc(db, 'plans', 'all-b'), plan('team-b', 'all'));
    await setDoc(doc(db, 'plans', 'named-b'), plan('team-b', 301));
    await setDoc(doc(db, 'plans', 'all-no-team'), plan(null, 'all'));
    await setDoc(doc(db, 'plans', 'site'), plan(null, 'all', { scopeType: 'project', isGlobalAdminBroadcast: true }));
    await setDoc(doc(db, 'users', 'no-team'), { uid: 'no-team', status: 'approved', userIdNum: 777, canViewPlanning: true });
    await setDoc(doc(db, 'chantier_members', `no-team_${projectCode}`), membership({ uid: 'no-team', userIdNum: 777 }));
  });
  const read = (uid, id) => getDoc(doc(testEnv.authenticatedContext(uid).firestore(), 'plans', id));
  await assertSucceeds(read('worker-a', 'all-a'));
  await assertFails(read('worker-a', 'all-b'));
  await assertSucceeds(read('worker-b', 'all-b'));
  // Personne changée d'équipe : sa feuille nominative lui reste ouverte.
  await assertSucceeds(read('worker-a', 'named-b'));
  await assertFails(read('worker-b', 'named-b'));
  for (const id of ['all-a', 'all-b', 'all-no-team']) await assertFails(read('no-team', id));
  for (const uid of ['worker-a', 'worker-b', 'no-team']) await assertSucceeds(read(uid, 'site'));
  for (const uid of ['admin-a', 'direction-office']) await assertSucceeds(read(uid, 'all-b'));

  const teamQuery = teamId => getDocs(query(collection(testEnv.authenticatedContext('worker-a').firestore(), 'plans'),
    where('projectCode', '==', projectCode), where('scopeType', '==', 'team'), where('teamId', '==', teamId),
    where('targetUserId', 'in', [301, 'all'])));
  assert.ok((await assertSucceeds(teamQuery('team-a'))).docs.some(snapshot => snapshot.id === 'all-a'));
  await assertFails(teamQuery('team-b'));
});

test('interim and external members lose access after their end date, without waiting for the nightly closure', async () => {
  const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  const seed = (assignment) => testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantier_members', `worker-a_${projectCode}`), {
      assignmentType: deleteField(), endAt: deleteField(), ...assignment,
    });
  });
  const db = testEnv.authenticatedContext('worker-a').firestore();
  const inProject = (name, ...constraints) => getDocs(query(collection(db, name), where('projectCode', '==', projectCode), ...constraints));
  const reads = [
    () => getDoc(doc(db, 'chantiers', projectCode)),
    () => inProject('plans', where('scopeType', '==', 'team'), where('teamId', '==', 'team-a'), where('targetUserId', 'in', [301, 'all'])),
    () => inProject('pointages', where('userId', '==', 301)),
    () => inProject('requests', where('requesterUid', '==', 'worker-a')),
    () => inProject('reclamations', where('teamId', '==', 'team-a')),
    () => getDocs(query(collection(db, 'chantiers', projectCode, 'documents'),
      where('shareMode', '==', 'chantier'), where('archived', '==', false))),
    () => getDoc(doc(db, 'users', 'worker-b')),
  ];
  const request = () => addDoc(collection(db, 'requests'), {
    projectCode, teamId: 'team-a', scopeType: 'team', requesterUid: 'worker-a', createdByUid: 'worker-a',
    status: 'En attente', items: 'Vis', quantity: 1,
  });

  for (const open of [
    { assignmentType: 'external', endAt: day(5) },
    { assignmentType: 'external', endAt: day(1) },
    { assignmentType: 'external', endAt: null },
    { assignmentType: 'interim', endAt: day(1) },
    // Intérimaire accepté d'office : pas de date de fin, accès conservé.
    { assignmentType: 'interim', endAt: null },
    { assignmentType: 'permanent', endAt: null },
    {},
  ]) {
    await seed(open);
    for (const read of reads) await assertSucceeds(read());
    await assertSucceeds(request());
  }
  for (const [assignmentType, endAt] of [
    ['external', day(-2)], ['external', '2001-01-31'], ['external', 'illisible'], ['interim', day(-2)], ['interim', 'illisible'],
  ]) {
    await seed({ assignmentType, endAt });
    for (const read of reads) await assertFails(read());
    await assertFails(request());
  }
  // Ancienne mission devenue administrateur du chantier : jamais coupée, comme à la clôture nocturne.
  await seed({ assignmentType: 'interim', endAt: day(-2), chantierRole: 'admin' });
  for (const read of reads) await assertSucceeds(read());
  await seed({ assignmentType: 'interim', endAt: day(-2), chantierRole: 'member' });
  // Sa propre adhésion reste lisible : l'application sait qu'il est membre et peut afficher la suite.
  await assertSucceeds(getDoc(doc(db, 'chantier_members', `worker-a_${projectCode}`)));
});

test('Équipe keeps the Essentiel role and team limits; Entreprise opens them like Pro', async () => {
  const setPlan = billingPlan => testEnv.withSecurityRulesDisabled(context => (
    updateDoc(doc(context.firestore(), 'chantiers', projectCode), { billingPlan })
  ));
  const member = doc(testEnv.authenticatedContext('admin-a').firestore(), 'chantier_members', `worker-a_${projectCode}`);
  await setPlan('equipe');
  await assertFails(updateDoc(member, { terrainRole: 'direction_chantier' }));
  await assertFails(updateDoc(member, { terrainRole: 'chef_equipe' }));
  await setPlan('entreprise');
  await assertSucceeds(updateDoc(member, { terrainRole: 'direction_chantier' }));
});

test('equipment: closed on an Essentiel chantier for every role, open again from Équipe with the same rights', async () => {
  const setPlan = billingPlan => testEnv.withSecurityRulesDisabled(context =>
    updateDoc(doc(context.firestore(), 'chantiers', projectCode), { billingPlan }));
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'companies', 'company-a'), { name: 'A', effectivePlan: 'essentiel' });
    await setDoc(doc(db, 'equipment', 'tool-depot-plan'), { id: 'D', name: 'D', projectCode: 'DEPOT-company-a', companyId: 'company-a', locationType: 'depot' });
  });
  const as = uid => testEnv.authenticatedContext(uid).firestore();
  const list = uid => getDocs(query(collection(as(uid), 'equipment'), where('projectCode', '==', projectCode)));
  const model = uid => setDoc(doc(as(uid), 'equipment_models', `${projectCode}~plan`), { projectCode, key: 'plan', imageURL: '', updatedBy: uid });
  const create = (uid, id) => setDoc(doc(as(uid), 'equipment', id), { id, name: 'N', projectCode, teamId: null, assignedUid: null, createdByUid: uid });
  await setPlan('essentiel');
  for (const uid of ['admin-a', 'equipment-manager']) {
    await assertFails(list(uid));
    await assertFails(getDoc(doc(as(uid), 'equipment', 'tool-a')));
    await assertFails(updateDoc(doc(as(uid), 'equipment', 'tool-a'), { assignedTo: 'X' }));
  }
  await assertFails(create('admin-a', 'plan-1'));
  await assertFails(model('admin-a'));
  await assertFails(deleteDoc(doc(as('admin-a'), 'equipment', 'tool-b')));
  await assertFails(getDoc(doc(as('company-admin'), 'equipment', 'tool-depot-plan')));
  await setPlan('equipe');
  for (const uid of ['admin-a', 'equipment-manager']) await assertSucceeds(list(uid));
  await assertSucceeds(create('admin-a', 'plan-1'));
  await assertFails(create('worker-a', 'plan-2'));
  await assertSucceeds(model('admin-a'));
  await testEnv.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), 'companies', 'company-a'), { effectivePlan: 'equipe' }));
  await assertSucceeds(getDoc(doc(as('company-admin'), 'equipment', 'tool-depot-plan')));
});

// ---------- Étape 1 de l'audit : numéro de compte, feuilles d'équipe, externes ----------

test('signup: the numeric id must date from the signup itself, so a colleague number cannot be taken', async () => {
  const essentiel = { billingPlan: 'essentiel' };
  const signup = (name, number, extra = {}) => signupBatch(`num-${name}`, `CHT-${name.toUpperCase().padEnd(6, 'X')}`, essentiel,
    { id: number, userIdNum: number, ...extra });
  await assertFails(signup('stolen', 301));
  await assertFails(signup('old', Date.now() - 10 * 60000));
  await assertFails(signup('future', Date.now() + 10 * 60000));
  await assertFails(signup('text', String(Date.now())));
  await assertFails(signup('split', Date.now(), { id: 301 }));
  await assertSucceeds(signup('ok', Date.now()));

  const db = testEnv.authenticatedContext('num-ok').firestore();
  await assertFails(updateDoc(doc(db, 'users', 'num-ok'), { userIdNum: 301 }));
  await assertFails(updateDoc(doc(db, 'users', 'num-ok'), { id: 301 }));

  // Même contrôle pour un compagnon qui rejoint un chantier (compte en attente).
  const join = async (uid, number) => {
    const memberDb = testEnv.authenticatedContext(uid).firestore();
    const batch = writeBatch(memberDb);
    batch.set(doc(memberDb, 'users', uid), {
      uid, firestoreId: uid, id: number, userIdNum: number, name: 'M', firstName: 'N', sharePhone: true, role: 'Employé',
      team: 'Ouvriers', status: 'pending', projectCode, activeChantierCode: projectCode, canCreateChantiers: false,
      accountTier: 'member', createdChantiersCount: 0, joinedAt: '2026-03-01', restModeEnabled: true,
      canViewPlanning: false, canViewRequests: false, canViewReclamations: false, canViewWorkers: false,
      canViewTools: false, canViewPointage: false, canAddReclamation: false, canAddRequest: false,
      notifTabs: { planning: false }, language: 'fr',
    });
    batch.set(doc(memberDb, 'chantier_members', `${uid}_${projectCode}`), {
      userUid: uid, projectCode, status: 'pending', chantierRole: 'member',
    });
    return batch.commit();
  };
  await assertFails(join('join-stolen', 301));
  await assertSucceeds(join('join-ok', Date.now()));
});

test('team plans sent to everyone stay inside their team; personal plans follow their recipient', async () => {
  const plan = (teamId, targetUserId, extra = {}) => ({
    projectCode, teamId, scopeType: 'team', isGlobalAdminBroadcast: false, createdByUid: 'admin-a',
    date: '2026-03-01', tasksList: [], targetUserId, targetUserIds: [targetUserId], ...extra,
  });
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'plans', 'all-a'), plan('team-a', 'all'));
    await setDoc(doc(db, 'plans', 'all-b'), plan('team-b', 'all'));
    await setDoc(doc(db, 'plans', 'named-b'), plan('team-b', 301));
    await setDoc(doc(db, 'plans', 'all-no-team'), plan(null, 'all'));
    await setDoc(doc(db, 'plans', 'site'), plan(null, 'all', { scopeType: 'project', isGlobalAdminBroadcast: true }));
    await setDoc(doc(db, 'users', 'no-team'), { uid: 'no-team', status: 'approved', userIdNum: 777, canViewPlanning: true });
    await setDoc(doc(db, 'chantier_members', `no-team_${projectCode}`), membership({ uid: 'no-team', userIdNum: 777 }));
  });
  const read = (uid, id) => getDoc(doc(testEnv.authenticatedContext(uid).firestore(), 'plans', id));
  await assertSucceeds(read('worker-a', 'all-a'));
  await assertFails(read('worker-a', 'all-b'));
  await assertSucceeds(read('worker-b', 'all-b'));
  // Personne changée d'équipe : sa feuille nominative lui reste ouverte.
  await assertSucceeds(read('worker-a', 'named-b'));
  await assertFails(read('worker-b', 'named-b'));
  for (const id of ['all-a', 'all-b', 'all-no-team']) await assertFails(read('no-team', id));
  for (const uid of ['worker-a', 'worker-b', 'no-team']) await assertSucceeds(read(uid, 'site'));
  for (const uid of ['admin-a', 'direction-office']) await assertSucceeds(read(uid, 'all-b'));

  const teamQuery = teamId => getDocs(query(collection(testEnv.authenticatedContext('worker-a').firestore(), 'plans'),
    where('projectCode', '==', projectCode), where('scopeType', '==', 'team'), where('teamId', '==', teamId),
    where('targetUserId', 'in', [301, 'all'])));
  assert.ok((await assertSucceeds(teamQuery('team-a'))).docs.some(snapshot => snapshot.id === 'all-a'));
  await assertFails(teamQuery('team-b'));
});

test('interim and external members lose access after their end date, without waiting for the nightly closure', async () => {
  const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  const seed = (assignment) => testEnv.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'chantier_members', `worker-a_${projectCode}`), {
      assignmentType: deleteField(), endAt: deleteField(), ...assignment,
    });
  });
  const db = testEnv.authenticatedContext('worker-a').firestore();
  const inProject = (name, ...constraints) => getDocs(query(collection(db, name), where('projectCode', '==', projectCode), ...constraints));
  const reads = [
    () => getDoc(doc(db, 'chantiers', projectCode)),
    () => inProject('plans', where('scopeType', '==', 'team'), where('teamId', '==', 'team-a'), where('targetUserId', 'in', [301, 'all'])),
    () => inProject('pointages', where('userId', '==', 301)),
    () => inProject('requests', where('requesterUid', '==', 'worker-a')),
    () => inProject('reclamations', where('teamId', '==', 'team-a')),
    () => getDocs(query(collection(db, 'chantiers', projectCode, 'documents'),
      where('shareMode', '==', 'chantier'), where('archived', '==', false))),
    () => getDoc(doc(db, 'users', 'worker-b')),
  ];
  const request = () => addDoc(collection(db, 'requests'), {
    projectCode, teamId: 'team-a', scopeType: 'team', requesterUid: 'worker-a', createdByUid: 'worker-a',
    status: 'En attente', items: 'Vis', quantity: 1,
  });

  for (const open of [
    { assignmentType: 'external', endAt: day(5) },
    { assignmentType: 'external', endAt: day(1) },
    { assignmentType: 'external', endAt: null },
    { assignmentType: 'interim', endAt: day(1) },
    // Intérimaire accepté d'office : pas de date de fin, accès conservé.
    { assignmentType: 'interim', endAt: null },
    { assignmentType: 'permanent', endAt: null },
    {},
  ]) {
    await seed(open);
    for (const read of reads) await assertSucceeds(read());
    await assertSucceeds(request());
  }
  for (const [assignmentType, endAt] of [
    ['external', day(-2)], ['external', '2001-01-31'], ['external', 'illisible'], ['interim', day(-2)], ['interim', 'illisible'],
  ]) {
    await seed({ assignmentType, endAt });
    for (const read of reads) await assertFails(read());
    await assertFails(request());
  }
  // Ancienne mission devenue administrateur du chantier : jamais coupée, comme à la clôture nocturne.
  await seed({ assignmentType: 'interim', endAt: day(-2), chantierRole: 'admin' });
  for (const read of reads) await assertSucceeds(read());
  await seed({ assignmentType: 'interim', endAt: day(-2), chantierRole: 'member' });
  // Sa propre adhésion reste lisible : l'application sait qu'il est membre et peut afficher la suite.
  await assertSucceeds(getDoc(doc(db, 'chantier_members', `worker-a_${projectCode}`)));
});
