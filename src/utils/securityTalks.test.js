import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSecurityTalkQueryScopes,
  canPublishSecurityTalkToProject,
  canSignSecurityTalk,
  countPendingSecurityTalkSignatures,
  filterSecurityTalks,
  effectiveSecurityTalkScope,
  securityAuthorName,
} from './securityTalks.js';

test('security names match stored profile values even with incomplete or untrimmed names', () => {
  assert.equal(securityAuthorName({ firstName: ' Alice ', name: ' Martin ' }, 'uid'), ' Alice   Martin ');
  assert.equal(securityAuthorName({ firstName: 'Alice' }, 'uid'), 'Alice');
  assert.equal(securityAuthorName({ name: 'Martin' }, 'uid'), 'Martin');
  assert.equal(securityAuthorName({ firstName: ' ' }, 'uid'), 'uid');
});

const talks = [
  { id: 'all', shareScope: 'all', teamId: null },
  { id: 'team-a', shareScope: 'team', teamId: 'team-a' },
  { id: 'team-b', shareScope: 'team', teamId: 'team-b' },
];

test('security talk query scopes constrain global records to a null team and deduplicate team ids', () => {
  assert.deepEqual(buildSecurityTalkQueryScopes('SITE-1', ['team-a', 'team-a', ' team-b ']), [
    { projectCode: 'SITE-1', shareScope: 'all', teamId: null },
    { projectCode: 'SITE-1', shareScope: 'team', teamId: 'team-a' },
    { projectCode: 'SITE-1', shareScope: 'team', teamId: 'team-b' },
  ]);
  assert.deepEqual(buildSecurityTalkQueryScopes('  ', ['team-a']), []);
});

test('security talk filters select all, site-wide, and team-specific records', () => {
  assert.deepEqual(filterSecurityTalks(talks).map(talk => talk.id), ['all', 'team-a', 'team-b']);
  assert.deepEqual(filterSecurityTalks(talks, 'everyone').map(talk => talk.id), ['all']);
  assert.deepEqual(filterSecurityTalks(talks, 'team').map(talk => talk.id), ['team-a', 'team-b']);
  assert.deepEqual(filterSecurityTalks(talks, 'team', 'team-b').map(talk => talk.id), ['team-b']);
});

test('security talk filters return an empty list for invalid input', () => {
  assert.deepEqual(filterSecurityTalks(null), []);
  assert.deepEqual(filterSecurityTalks(talks, 'invalid'), []);
});

test('security talk signatures are limited to the project, share scope, and current team', () => {
  const context = {
    projectCode: 'SITE-1',
    hasProjectAccess: true,
    teamId: 'team-a',
  };

  assert.equal(canSignSecurityTalk(
    { projectCode: 'SITE-1', shareScope: 'all', teamId: null },
    context
  ), true);
  assert.equal(canSignSecurityTalk(
    { projectCode: 'SITE-1', shareScope: 'team', teamId: 'team-a' },
    context
  ), true);
  assert.equal(canSignSecurityTalk(
    { projectCode: 'SITE-1', shareScope: 'team', teamId: 'team-b' },
    context
  ), false);
  assert.equal(canSignSecurityTalk(
    { projectCode: 'SITE-2', shareScope: 'all', teamId: null },
    context
  ), false);
  assert.equal(canSignSecurityTalk(
    { projectCode: 'SITE-1', shareScope: 'all', teamId: null },
    { ...context, hasProjectAccess: false }
  ), false);
  assert.equal(canSignSecurityTalk(
    { projectCode: 'SITE-1', shareScope: 'team', teamId: 'team-b' },
    { ...context, isAdmin: true }
  ), true);
});

test('pending security signature count excludes inaccessible and already signed talks', () => {
  const projectTalks = [
    { firestoreId: 'global', projectCode: 'SITE-1', shareScope: 'all', teamId: null },
    { firestoreId: 'team-a', projectCode: 'SITE-1', shareScope: 'team', teamId: 'team-a' },
    { firestoreId: 'team-b', projectCode: 'SITE-1', shareScope: 'team', teamId: 'team-b' },
  ];

  assert.equal(countPendingSecurityTalkSignatures(
    projectTalks,
    { global: [{ signerUid: 'worker-a' }] },
    {
      uid: 'worker-a',
      projectCode: 'SITE-1',
      hasProjectAccess: true,
      teamId: 'team-a',
    }
  ), 1);
  assert.equal(countPendingSecurityTalkSignatures(
    projectTalks,
    {},
    {
      uid: 'manager',
      projectCode: 'SITE-1',
      hasProjectAccess: true,
      isAdmin: true,
    }
  ), 3);
});

test('only administrators, office roles and team leads broadcast a talk to the whole site', () => {
  assert.equal(canPublishSecurityTalkToProject({ isAdmin: true }), true);
  assert.equal(canPublishSecurityTalkToProject({ isTeamLead: true }), true);
  assert.equal(canPublishSecurityTalkToProject({ canManageAllChatTeams: true }), true);
  assert.equal(canPublishSecurityTalkToProject({}), false);
  const teams = [{ firestoreId: 'team-a' }];
  assert.deepEqual(effectiveSecurityTalkScope({ shareScope: 'all', teamId: '' }, { canPublishToProject: true, teamOptions: teams }),
    { shareScope: 'all', teamId: '' });
  assert.deepEqual(effectiveSecurityTalkScope({ shareScope: 'all', teamId: '' }, { canPublishToProject: false, teamOptions: teams }),
    { shareScope: 'team', teamId: 'team-a' });
  assert.deepEqual(effectiveSecurityTalkScope({ shareScope: 'team', teamId: 'team-z' }, { canPublishToProject: false, teamOptions: teams }),
    { shareScope: 'team', teamId: 'team-a' });
  assert.deepEqual(effectiveSecurityTalkScope({ shareScope: 'all' }, { canPublishToProject: false, teamOptions: [] }),
    { shareScope: 'team', teamId: '' });
});
