import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as client from './projectAssignments.js';
import { countActiveMissions, countApprovedMembers } from './billingPlans.js';

const require = createRequire(import.meta.url);
const server = require('../../functions/projectAssignments.js');

const members = [
  {},
  { status: 'approved', chantierRole: 'member' },
  { status: 'approved', chantierRole: 'admin' },
  { status: 'approved', chantierRole: 'member', assignmentType: 'interim', startAt: '2026-03-02', endAt: '2026-04-30' },
  { status: 'approved', chantierRole: 'member', assignmentType: 'EXTERNAL', endAt: '2026-02-30' },
  { status: 'revoked', chantierRole: 'member', assignmentType: 'interim', assignmentStatus: 'ended' },
  { status: 'rejected', chantierRole: 'member' },
  { status: 'pending', chantierRole: 'member', assignmentType: 'interim' },
  { status: 'approved', chantierRole: 'member', assignmentType: 'chef' },
];
const requests = [
  {},
  { type: 'interim' },
  { type: 'interim', startAt: '2026-03-10', endAt: '2026-03-01' },
  { type: 'external', endAt: '2026-05-31', extraProjectCodes: ['cht-bbbbbb'] },
  { extraProjectCodes: [' cht-bbbbbb', 'CHT-BBBBBB', 'x'] },
  { extraProjectCodes: Array.from({ length: 11 }, (_, index) => `CHT-${index}AAAA`) },
  { type: 'chef' },
];
const companies = [
  {},
  { ownerUid: 'o', adminUids: ['d', 'o'] },
  { ownerUid: 'o', staff: { w: { role: 'foreman', status: 'suspended', name: ' Nom ' }, x: { role: 'boss', status: '?' }, y: null } },
];

test('copie navigateur alignée sur le serveur', () => {
  for (const key of ['ASSIGNMENT_TYPES', 'SEAT_TYPES', 'STAFF_ROLES', 'STAFF_STATUSES', 'MAX_EXTRA_PROJECTS']) {
    assert.deepEqual(client[key], server[key], key);
  }
  for (const member of members) {
    assert.deepEqual(client.assignmentOf(member), server.assignmentOf(member));
    assert.equal(client.countsAsSeat(member), server.countsAsSeat(member));
    assert.equal(client.countsAsMission(member), server.countsAsMission(member));
  }
  for (const request of requests) assert.deepEqual(client.parseAssignmentRequest(request), server.parseAssignmentRequest(request));
  for (const company of companies) assert.deepEqual(client.companyStaff(company), server.companyStaff(company));
  for (const type of ['permanent', 'interim']) {
    assert.deepEqual(client.assignmentFields({ type, startAt: '2026-03-02', endAt: '2026-04-30' }),
      server.assignmentFields({ type, startAt: '2026-03-02', endAt: '2026-04-30' }));
  }
});

test('places du chantier (navigateur) : salariés et anciens membres seulement', () => {
  const code = 'CHT-AAAAAA';
  const list = members.map(member => ({ ...member, projectCode: code }));
  // approuvé sans type, type inconnu (= salarié) ; pas l'admin, ni l'intérimaire, ni l'externe.
  assert.equal(countApprovedMembers(list, code), 2);
  // Missions en cours : intérimaire et externe approuvés ; ni la mission close, ni la demande en attente.
  assert.equal(countActiveMissions(list, code), 2);
});
