// État d'un chiffre calculé à partir de plusieurs lectures : complet seulement quand toutes ont répondu.
export function combineStatus(...statuses) {
  if (statuses.includes('error')) return 'error';
  return statuses.includes('loading') ? 'loading' : 'ready';
}
