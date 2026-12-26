export function securityAuthorName(profile, uid) {
  const firstName = typeof profile?.firstName === 'string' ? profile.firstName : '';
  const name = typeof profile?.name === 'string' ? profile.name : '';
  if (firstName.trim() && name.trim()) return `${firstName} ${name}`;
  if (name.trim()) return name;
  if (firstName.trim()) return firstName;
  return uid;
}

export function buildSecurityTalkQueryScopes(projectCode, teamIds = []) {
  if (typeof projectCode !== 'string' || !projectCode.trim()) return [];

  const projectScope = projectCode.trim();
  const uniqueTeamIds = [...new Set(
    (Array.isArray(teamIds) ? teamIds : [])
      .filter(teamId => typeof teamId === 'string')
      .map(teamId => teamId.trim())
      .filter(Boolean)
  )];

  return [
    { projectCode: projectScope, shareScope: 'all', teamId: null },
    ...uniqueTeamIds.map(teamId => ({
      projectCode: projectScope,
      shareScope: 'team',
      teamId,
    })),
  ];
}

export function filterSecurityTalks(talks, scope = 'all', teamId = 'all') {
  if (!Array.isArray(talks)) return [];

  if (scope === 'everyone') {
    return talks.filter(talk => talk.shareScope === 'all');
  }

  if (scope === 'team') {
    return talks.filter(talk =>
      talk.shareScope === 'team'
      && (teamId === 'all' || talk.teamId === teamId)
    );
  }

  return scope === 'all' ? talks : [];
}

export function canSignSecurityTalk(talk, {
  projectCode,
  hasProjectAccess = false,
  teamId = null,
  isAdmin = false,
  canManageAllChatTeams = false,
} = {}) {
  if (!talk || !hasProjectAccess || talk.projectCode !== projectCode) return false;
  if (talk.shareScope === 'all') return true;
  if (talk.shareScope !== 'team' || !talk.teamId) return false;

  return talk.teamId === teamId || isAdmin || canManageAllChatTeams;
}

export function countPendingSecurityTalkSignatures(
  talks,
  signaturesByTalkId,
  context
) {
  if (!Array.isArray(talks)) return 0;

  return talks.filter(talk => {
    const talkId = talk.firestoreId || talk.id;
    const signatures = signaturesByTalkId?.[talkId] || [];
    return canSignSecurityTalk(talk, context)
      && !signatures.some(signature => signature.signerUid === context?.uid);
  }).length;
}

/**
 * Diffusion d'une causerie à tout le chantier : administrateurs, bureau/coordination (et direction)
 * et chefs d'équipe. Les autres membres publient pour leur équipe.
 */
export function canPublishSecurityTalkToProject({ isAdmin = false, isTeamLead = false, canManageAllChatTeams = false } = {}) {
  return Boolean(isAdmin || isTeamLead || canManageAllChatTeams);
}

/** Portée réellement retenue pour le formulaire : « tout le chantier » seulement si le rôle le permet. */
export function effectiveSecurityTalkScope(form, { canPublishToProject = false, teamOptions = [] } = {}) {
  if (canPublishToProject && form?.shareScope !== 'team') return { shareScope: 'all', teamId: '' };
  const teamIds = (Array.isArray(teamOptions) ? teamOptions : []).map(team => team.firestoreId).filter(Boolean);
  const teamId = teamIds.includes(form?.teamId) ? form.teamId : teamIds[0] || '';
  return { shareScope: 'team', teamId };
}

/**
 * Causeries dont on peut écouter les signatures. Une causerie encore en cours d'envoi n'existe pas pour le serveur,
 * qui refuserait l'écoute (« permission-denied ») : on attend sa confirmation.
 */
export function securityTalkIdsToWatch(talks) {
  return talks
    .filter(talk => !talk.pendingWrite)
    .map(talk => String(talk.firestoreId || ''))
    .filter(Boolean)
    .sort();
}
