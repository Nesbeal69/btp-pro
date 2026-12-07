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
