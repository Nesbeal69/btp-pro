// Couleurs de l'écran Effectifs. Contrastes vérifiés dans workerStyle.test.js.

// Une couleur par équipe (avatar et pastille), comme les casques d'un chantier. Le nom de l'équipe reste toujours écrit.
export const TEAM_TONES = Object.freeze([
  'bg-blue-600', 'bg-orange-700', 'bg-emerald-700', 'bg-violet-700', 'bg-cyan-700', 'bg-fuchsia-700', 'bg-lime-800',
]);
export const NO_TEAM_TONE = 'bg-slate-500';

const createdAtKey = team => String(team.createdAt?.toMillis?.() ?? team.createdAt ?? '');

// Équipes dans l'ordre de création : une nouvelle équipe ne change pas la couleur des autres.
export function teamTones(teams) {
  const tones = new Map();
  [...teams]
    .sort((a, b) => createdAtKey(a).localeCompare(createdAtKey(b)) || String(a.firestoreId).localeCompare(String(b.firestoreId)))
    .forEach((team, index) => {
      const tone = TEAM_TONES[index % TEAM_TONES.length];
      [team.firestoreId, team.teamId].filter(Boolean).forEach(id => tones.set(id, tone));
    });
  return tones;
}

// Étiquette du rôle sur le chantier (clés de getProjectMembershipRoleKey).
export const ROLE_BADGES = Object.freeze({
  admin: 'bg-slate-900 text-white',
  direction_chantier: 'bg-indigo-100 text-indigo-800',
  bureau_coordination: 'bg-indigo-100 text-indigo-800',
  chef_equipe: 'bg-blue-100 text-blue-800',
  compagnon: 'bg-slate-200 text-slate-800',
  compagnon_interimaire: 'bg-amber-100 text-amber-900',
  intervenant: 'bg-slate-200 text-slate-800',
});
export const roleBadge = role => ROLE_BADGES[role] || ROLE_BADGES.compagnon;

export const initials = ({ firstName, name }) => (
  [firstName, name].map(part => String(part || '').trim().charAt(0)).join('').toLocaleUpperCase('fr-FR') || '?'
);
