const assert = require('node:assert/strict');
const test = require('node:test');
const { legacyReclamationUpdates } = require('./migrateLegacyReclamations');

test('normalizes only unscoped legacy reclamations and is idempotent', () => {
  const normalized = { teamId: null, targetTeamIds: [], scopeType: null };
  for (const data of [{}, { teamId: null }, { teamId: '', targetTeamIds: null }, { targetTeamIds: [] }]) {
    assert.deepEqual(legacyReclamationUpdates(data), normalized);
  }
  for (const data of [
    normalized,
    { teamId: 'team-a' },
    { targetTeamIds: ['team-a'] },
    { targetTeamIds: 'invalid' },
    { scopeType: 'user' },
    { scopeType: 'project' },
    { scopeType: 'team' },
  ]) {
    assert.equal(legacyReclamationUpdates(data), null);
  }
});
