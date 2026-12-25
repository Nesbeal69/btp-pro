import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { ACCESS_FIELDS, memberAccess } from './memberAccess.js';
import { APPROVAL_ROLES, approvalAccessPreset } from './approvalRoles.js';

const server = createRequire(import.meta.url)('../../functions/memberAccess.js');

test('l’adhésion l’emporte sur le compte, champ par champ', () => {
  const access = memberAccess({ canViewPlanning: false, canViewTools: true }, { canViewPlanning: true, canViewWorkers: true });
  assert.equal(access.canViewPlanning, false);
  assert.equal(access.canViewTools, true);
  assert.equal(access.canViewWorkers, true);
  assert.equal(access.canViewPointage, false);
  assert.equal(memberAccess({ canViewRequests: true }, {}).canAddRequest, true);
  assert.equal(memberAccess({ canViewRequests: true, canAddRequest: false }, {}).canAddRequest, false);
});

test('l’écran et le serveur calculent les mêmes droits', () => {
  assert.deepEqual([...ACCESS_FIELDS], [...server.ACCESS_FIELDS]);
  for (const member of [null, {}, { canViewRequests: true }, { canAddRequest: false }]) {
    for (const user of [null, {}, { canViewRequests: true, canAddRequest: false }]) {
      assert.deepEqual(memberAccess(member, user), server.effectiveAccess(member, user));
    }
  }
  for (const role of APPROVAL_ROLES) assert.deepEqual(approvalAccessPreset(role.value), server.accessPreset(role.terrainRole), role.value);
});
