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
