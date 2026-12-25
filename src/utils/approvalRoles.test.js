import assert from 'node:assert/strict';
import test from 'node:test';
import { APPROVAL_ROLES, approvalAccessPreset, approvalRoleOptions, approvalTerrainRole, isAllowedProfileRole } from './approvalRoles.js';
import { TERRAIN_ROLES } from './projectScope.js';

test('each approval role maps to a real terrain role', () => {
  assert.deepEqual(APPROVAL_ROLES.map(role => role.terrainRole).sort(), [...TERRAIN_ROLES].sort());
  assert.equal(approvalTerrainRole('Chef d’équipe'), 'chef_equipe');
});

test('pilot roles are offered to full admins only; Pro roles and leads without a team are disabled', () => {
  const find = (options, role) => approvalRoleOptions(options).find(item => item.terrainRole === role);
  assert.equal(find({ canAssignPilotRoles: false }, 'direction_chantier'), undefined);
  assert.equal(find({ canAssignPilotRoles: true }, 'direction_chantier').disabled, false);
  assert.equal(find({ isRoleAllowed: role => role !== 'bureau_coordination' }, 'bureau_coordination').proOnly, true);
  assert.equal(find({ hasTeams: false }, 'chef_equipe').disabled, true);
  assert.equal(find({ hasTeams: true }, 'chef_equipe').disabled, false);
});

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
