import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getEffectiveMembership,
  isActiveProjectMember,
  membershipsToRevoke,
} from './projectMembers.js';

const CODE = 'CHANTIER-1433';
const membership = (uid, status, extra = {}) => ({
  firestoreId: `${uid}_${CODE}`,
  userUid: uid,
  projectCode: CODE,
  status,
  ...extra,
});
const profile = (uid, extra = {}) => ({ uid, firestoreId: uid, status: 'approved', projectCode: CODE, ...extra });

test('a profile pointing at the site is not enough without a membership', () => {
  assert.equal(isActiveProjectMember(profile('samir'), [], CODE), false);
  assert.equal(isActiveProjectMember(profile('samir', { activeChantierCode: CODE }), [], CODE), false);
});

test('revoked and rejected memberships hide the member even if the profile still points at the site', () => {
  const memberships = [
    membership('samir', 'revoked', { removedAt: '2026-12-10T10:00:00.000Z' }),
    membership('bissiry', 'rejected', { rejectedAt: '2026-12-10T10:00:00.000Z' }),
  ];
  assert.equal(isActiveProjectMember(profile('samir'), memberships, CODE), false);
  assert.equal(isActiveProjectMember(profile('bissiry'), memberships, CODE), false);
});

test('approved canonical membership keeps the member; pending only when allowed', () => {
  const memberships = [membership('ana', 'approved'), membership('paul', 'pending')];
  assert.equal(isActiveProjectMember(profile('ana'), memberships, CODE), true);
  assert.equal(isActiveProjectMember(profile('ana'), memberships, 'chantier-1433'), true);
  assert.equal(isActiveProjectMember(profile('paul'), memberships, CODE), false);
  assert.equal(isActiveProjectMember(profile('paul'), memberships, CODE, { statuses: ['approved', 'pending'] }), true);
  assert.equal(isActiveProjectMember(profile('ana'), memberships, 'CHANTIER-9999'), false);
});

test('a non-canonical approved membership does not grant a place in the roster', () => {
  const memberships = [{ ...membership('ana', 'approved'), firestoreId: 'random-id' }];
  assert.equal(isActiveProjectMember(profile('ana'), memberships, CODE), false);
});

test('the latest event wins between a duplicate approval and a revocation', () => {
  const revoked = membership('ana', 'revoked', { removedAt: '2026-12-10T10:00:00.000Z' });
  const oldApproval = { ...membership('ana', 'approved', { approvedAt: '2026-11-01T10:00:00.000Z' }), firestoreId: 'legacy-doc' };
  assert.equal(getEffectiveMembership([revoked, oldApproval]), revoked);
  assert.equal(isActiveProjectMember(profile('ana'), [revoked, oldApproval], CODE), false);

  const reapproved = membership('ana', 'approved', { approvedAt: '2026-12-12T10:00:00.000Z', removedAt: '2026-12-10T10:00:00.000Z' });
  assert.equal(isActiveProjectMember(profile('ana'), [reapproved], CODE), true);
});

test('membershipsToRevoke targets every active document of the member, canonical first', () => {
  const memberships = [
    { ...membership('ana', 'approved'), firestoreId: 'legacy-doc' },
    membership('ana', 'approved'),
    { ...membership('ana', 'revoked'), firestoreId: 'old-revoked' },
    membership('paul', 'approved'),
    { ...membership('ana', 'approved'), projectCode: 'OTHER', firestoreId: 'ana_OTHER' },
  ];
  assert.deepEqual(membershipsToRevoke({ uid: 'ana' }, memberships, CODE).map(m => m.firestoreId), [`ana_${CODE}`, 'legacy-doc']);
  assert.deepEqual(membershipsToRevoke({ uid: 'ghost' }, memberships, CODE), []);
});
