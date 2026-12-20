// Décision de l'administrateur sur une demande d'accès par code chantier, et actions d'intérim.
// Le serveur (approveMember, assignInterim, endMission, promoteToEmployee) refait tous les contrôles.

import { assignmentOf, parseAssignmentRequest } from './projectAssignments.js';

const clean = value => String(value ?? '').trim();
const upper = value => clean(value).toUpperCase();

export const EMPTY_DECISION = Object.freeze({ type: 'permanent', endAt: '', extraProjectCodes: [] });

export function decisionErrors(decision) {
  return parseAssignmentRequest(decision || EMPTY_DECISION).errors;
}

// Charge utile de approveMember : salarié → autres chantiers éventuels ; mission → date de fin.
export function decisionPayload(membershipId, decision = EMPTY_DECISION, profile = null) {
  const { values } = parseAssignmentRequest(decision);
  return {
    membershipId,
    type: values.type,
    ...(values.type === 'permanent'
      ? (values.extraProjectCodes.length ? { extraProjectCodes: values.extraProjectCodes } : {})
      : { endAt: values.endAt }),
    ...(profile ? { profile } : {}),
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
    .filter(project => project.code && project.code !== current && project.status !== 'archived' && adminCodes.has(project.code))
    .map(({ code, name }) => ({ code, name: name || code }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}

// Étiquette d'un membre : type et, pour une mission, sa date de fin (dépassée ou non).
export function missionBadge(member, today = new Date().toISOString().slice(0, 10)) {
  const assignment = assignmentOf(member);
  if (assignment.type === 'permanent') return null;
  return { type: assignment.type, endAt: assignment.endAt, overdue: Boolean(assignment.endAt) && assignment.endAt < today };
}
