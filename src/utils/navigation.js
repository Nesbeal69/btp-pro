// Structure de la navigation connectée. Les entrées viennent d'App.jsx, déjà filtrées par les droits :
// un groupe sans entrée n'est pas affiché.
// `scope` accueillera les vues qui dépassent un chantier (« Ma journée », vue multi-chantiers) : une entrée
// { tab, label, Icon, group: 'scope' } suffit, le chantier actif (projectCode) ne change pas pour autant.
export const NAV_GROUPS = Object.freeze([
  { id: 'scope', labelKey: null },
  { id: 'home', labelKey: null },
  { id: 'modules', labelKey: 'nav.sidebarModules' },
  { id: 'management', labelKey: 'nav.sidebarManagement' },
]);

export const navGroups = items => NAV_GROUPS
  .map(group => ({ ...group, items: items.filter(item => (item.group || 'modules') === group.id) }))
  .filter(group => group.items.length > 0);

// Une vue `scope` n'appartient à aucun chantier : le chemin du haut n'affiche alors pas le chantier actif.
export const isProjectScoped = (items, activeTab) => items.find(item => item.tab === activeTab)?.group !== 'scope';

// Rail d'icônes par défaut ; ouvert seulement si la personne l'a choisi.
const SIDEBAR_KEY = 'btp_sidebar_collapsed';
export function readSidebarCollapsed() {
  try { return window.localStorage.getItem(SIDEBAR_KEY) !== '0'; } catch { return true; }
}
export function storeSidebarCollapsed(collapsed) {
  try { window.localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0'); } catch { /* Stockage refusé : choix gardé pour la session. */ }
}
