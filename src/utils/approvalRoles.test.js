import assert from 'node:assert/strict';
import test from 'node:test';
import { APPROVAL_ROLES, approvalAccessPreset, isAllowedProfileRole } from './approvalRoles.js';

test('approval presets distinguish workforce access without granting claim creation', () => {
  for (const { value } of APPROVAL_ROLES) {
    const preset = approvalAccessPreset(value);
    assert.equal(preset.canAddReclamation, false);
    assert.equal('notifTabs' in preset, false);
  }
  assert.equal(approvalAccessPreset('Compagnon').canViewWorkers, false);
  assert.equal(approvalAccessPreset('Chef d’équipe').canViewWorkers, true);
  assert.equal(approvalAccessPreset('Bureau / Coordination').canViewPointage, false);
  assert.equal(approvalAccessPreset('Intervenant').canViewReclamations, false);
});

test('profile role rejects blank and admin variants', () => {
  for (const role of ['', '  ', 'Admin', ' ADMIN ', null]) {
    assert.equal(isAllowedProfileRole(role), false);
  }
  assert.equal(isAllowedProfileRole('Chef d’équipe'), true);
  assert.equal(isAllowedProfileRole('Administration'), true);
});
