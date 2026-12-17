const assert = require('node:assert/strict');
const test = require('node:test');
const { buildLookups, legacyEquipmentUpdates } = require('./migrateLegacyEquipment');

const lookups = buildLookups({
  memberships: [
    { userUid: 'reda', firstName: 'Reda', name: 'Amrani', teamId: 'team-a' },
    { userUid: 'lina', userName: 'Lina Petit' },
    { userUid: 'twin-1', firstName: 'Ali', name: 'Ben' },
    { userUid: 'twin-2', firstName: 'Ali', name: 'Ben' },
  ],
  profiles: new Map([['reda', { firstName: 'Réda', name: 'AMRANI' }]]),
  teams: [{ id: 'team-b', name: 'Électricité' }],
});

test('free-text assignments are linked to the approved member, keeping their team', () => {
  assert.deepEqual(legacyEquipmentUpdates({ assignedTo: 'reda amrani' }, lookups), { assignedUid: 'reda', teamId: 'team-a' });
  assert.deepEqual(legacyEquipmentUpdates({ assignedTo: ' Lina  Petit ' }, lookups), { assignedUid: 'lina', teamId: null });
  assert.deepEqual(legacyEquipmentUpdates({ assignedTo: 'Electricite' }, lookups), { teamId: 'team-b', assignedUid: null });
});

test('depot tools get explicit empty fields once, so team leads can list the depot', () => {
  assert.deepEqual(legacyEquipmentUpdates({ assignedTo: 'Dépôt Central' }, lookups), { teamId: null, assignedUid: null });
  assert.deepEqual(legacyEquipmentUpdates({ assignedTo: '' }, lookups), { teamId: null, assignedUid: null });
  assert.equal(legacyEquipmentUpdates({ assignedTo: 'Dépôt Central', teamId: null, assignedUid: null }, lookups), null);
});

test('structured, unknown or ambiguous assignments are left untouched', () => {
  assert.equal(legacyEquipmentUpdates({ assignedTo: 'Reda Amrani', assignedUid: 'reda' }, lookups), null);
  assert.equal(legacyEquipmentUpdates({ assignedTo: 'Team', teamId: 'team-a' }, lookups), null);
  assert.equal(legacyEquipmentUpdates({ assignedTo: 'Chantier Air Bel' }, lookups), null);
  assert.equal(legacyEquipmentUpdates({ assignedTo: 'Ali Ben' }, lookups), null);
});
