// Onglet « Projet » : présentation du chantier actif pour tous ses membres.
// Uniquement des données déjà chargées par l'application (fiche du chantier, adhésions approuvées, outillage
// permis par le rôle) : aucune lecture ici, et aucun droit n'est accordé par l'affichage.

import { isArchived, isProblem, toolCondition } from '../components/equipment/equipmentModel.js';
import { getTerrainRole } from './projectScope.js';

const clean = value => String(value ?? '').trim();
const upper = value => clean(value).toUpperCase();

// Rôles qui pilotent le chantier, dans l'ordre d'affichage.
export const LEAD_ROLES = Object.freeze(['admin', 'direction_chantier', 'bureau_coordination']);
const TEAM_ORDER = Object.freeze([...LEAD_ROLES, 'chef_equipe', 'compagnon', 'compagnon_interimaire', 'intervenant']);
const rank = role => { const index = TEAM_ORDER.indexOf(role); return index < 0 ? TEAM_ORDER.length : index; };

const roleOf = membership => (
  clean(membership.chantierRole).toLowerCase() === 'admin' ? 'admin' : getTerrainRole(membership) || 'compagnon'
);

// Membres approuvés du chantier, une seule fois chacun, responsables d'abord. Les demandes en attente
// (chargées pour les administrateurs seulement) n'en font jamais partie.
export function projectPeople(memberships, projectCode) {
  const code = upper(projectCode);
  const people = new Map();
  for (const membership of Array.isArray(memberships) ? memberships : []) {
    const uid = clean(membership?.userUid);
    if (!uid || upper(membership.projectCode) !== code || clean(membership.status).toLowerCase() !== 'approved') continue;
    const firstName = clean(membership.firstName);
    const lastName = clean(membership.name);
    people.set(uid, {
      uid,
      name: `${firstName} ${lastName}`.trim() || clean(membership.userName),
      initial: ([firstName, lastName].map(part => part.charAt(0)).join('') || clean(membership.userName).charAt(0) || '?').toUpperCase(),
      role: roleOf(membership),
      teamId: clean(membership.teamId) || null,
    });
  }
  return [...people.values()].sort((a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name, 'fr'));
}

export const projectLeads = people => people.filter(person => LEAD_ROLES.includes(person.role));

// Lectures permises sans le droit Effectifs (firestore.rules, isSiteLead) : les responsables et les chefs d'équipe.
export const SITE_LEAD_FILTERS = Object.freeze([
  ['chantierRole', '==', 'admin'],
  ['terrainRole', 'in', ['direction_chantier', 'bureau_coordination', 'chef_equipe']],
]);

// Outillage visible par la personne : total, à signaler, et nombre par catégorie (les plus fournies d'abord).
export function toolSummary(tools, maxCategories = 4) {
  const active = (Array.isArray(tools) ? tools : []).filter(tool => !isArchived(tool));
  const byCategory = new Map();
  active.forEach(tool => {
    const name = clean(tool.category);
    byCategory.set(name, (byCategory.get(name) || 0) + 1);
  });
  const categories = [...byCategory]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'));
  return {
    total: active.length,
    flagged: active.filter(tool => isProblem(toolCondition(tool))).length,
    categories: categories.slice(0, maxCategories),
    others: categories.slice(maxCategories).reduce((sum, category) => sum + category.count, 0),
  };
}

export const projectAddress = project => [clean(project?.address), clean(project?.city)].filter(Boolean).join(', ');

// Itinéraire : ouvert seulement quand la personne appuie sur le lien.
export function mapsUrl(address) {
  return address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : '';
}
export function wazeUrl(address) {
  return address ? `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes` : '';
}

// « 2027-01-04 » → date lisible ; chaîne vide si la date manque ou est invalide.
export function formatDay(value, locale, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const day = clean(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const date = new Date(`${day}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale, options);
}

// Chantier pas encore commencé d'après la date de début prévue.
export const startsLater = (project, today) => /^\d{4}-\d{2}-\d{2}$/.test(clean(project?.plannedStartDate)) && clean(project.plannedStartDate) > today;
