import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSecurityTalkQueryScopes,
  filterSecurityTalks,
} from './securityTalks.js';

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
