// Décision de l'administrateur sur une demande d'accès par code chantier, et actions d'intérim.
// Le serveur (approveMember, assignInterim, endMission, promoteToEmployee) refait tous les contrôles.

import { getTodayDateString } from './localDate.js';
import { assignmentOf, parseAssignmentRequest } from './projectAssignments.js';
import { isFieldWorkerRole } from './projectScope.js';

const clean = value => String(value ?? '').trim();
const upper = value => clean(value).toUpperCase();

export const EMPTY_DECISION = Object.freeze({
  type: 'permanent', endAt: '', extraProjectCodes: [], terrainRole: 'compagnon', teamId: '',
});

export function decisionErrors(decision) {
  const value = decision || EMPTY_DECISION;
  return [
    ...parseAssignmentRequest(value).errors,
    ...(value.terrainRole === 'chef_equipe' && !clean(value.teamId) ? ['teamId:required'] : []),
  ];
}

// Refus du serveur (details.reason) → message précis, sinon `fallback`.
const ACCESS_ERROR_KEYS = Object.freeze({
  'cannot-revoke-owner': 'access.error.owner',
  'last-admin': 'access.error.lastAdmin',
  'pilot-role-reserved': 'access.error.pilotReserved',
  'admin-protected': 'access.error.adminProtected',
  'other-company-member': 'access.error.otherCompany',
  'invalid-team': 'access.error.team',
  'lead-requires-team': 'access.error.team',
  'duplicate-account-number': 'access.error.duplicateNumber',
  'rate-limited': 'access.error.rateLimited',
  'email-not-verified': 'emailCheck.required',
  'password-link-reserved': 'passwordLink.reserved',
  'password-link-protected': 'passwordLink.protected',
  'password-link-other-company': 'passwordLink.otherCompany',
});
export const accessErrorKey = (error, fallback) => ACCESS_ERROR_KEYS[error?.details?.reason] || fallback;

// Charge utile de approveMember : rôle et équipe ; salarié → autres chantiers éventuels ; mission → date de fin.
export function decisionPayload(membershipId, decision = EMPTY_DECISION, profile = null) {
  const { values } = parseAssignmentRequest(decision);
  return {
    membershipId,
    type: values.type,
    terrainRole: clean(decision.terrainRole) || 'compagnon',
    ...(clean(decision.teamId) && isFieldWorkerRole(decision.terrainRole) ? { teamId: clean(decision.teamId) } : {}),
    ...(values.type === 'permanent'
      ? (values.extraProjectCodes.length ? { extraProjectCodes: values.extraProjectCodes } : {})
      : { endAt: values.endAt }),
    // Droits propres à ce chantier (voir functions/projectAdmin.js, sendsMemberAccess).
    ...(profile ? { profile, accessScope: 'membership' } : {}),
  };
}

// Autres chantiers actifs que l'utilisateur administre (cibles d'une affectation), hors chantier courant.
// Données déjà chargées : aucune lecture supplémentaire.
export function administeredProjects(projects, myMemberships, currentCode) {
  const current = upper(currentCode);
  const adminCodes = new Set((myMemberships || [])
    .filter(membership => clean(membership?.status).toLowerCase() === 'approved'
      && (membership.chantierRole === 'admin' || membership.terrainRole === 'direction_chantier'))
    .map(membership => upper(membership.projectCode)));
  return (projects || [])
    .map(project => ({ code: upper(project?.code || project?.firestoreId), name: clean(project?.name), status: clean(project?.status).toLowerCase() }))
    .filter(project => project.code && project.code !== current && !['archived', 'readonly'].includes(project.status) && adminCodes.has(project.code))
    .map(({ code, name }) => ({ code, name: name || code }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}

// Étiquette d'un membre : type et, pour une mission, sa date de fin (dépassée ou non).
export function missionBadge(member, today = getTodayDateString()) {
  const assignment = assignmentOf(member);
  if (assignment.type === 'permanent') return null;
  return { type: assignment.type, endAt: assignment.endAt, overdue: Boolean(assignment.endAt) && assignment.endAt < today };
}
