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
