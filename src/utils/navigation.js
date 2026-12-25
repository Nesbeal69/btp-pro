// Structure de la navigation connectée. Les entrées viennent d'App.jsx, déjà filtrées par les droits :
// un groupe sans entrée n'est pas affiché.
// Groupe `scope`, en haut : réservé aux futures vues multi-chantiers (« Ma journée »), vide aujourd'hui.
// `companyWide` : vue qui dépasse un chantier (Entreprise). L'ouvrir ne change pas le chantier actif (projectCode).
// `tag` (facultatif) : mention à côté du libellé, comme « Admin ».
export const NAV_GROUPS = Object.freeze([
  { id: 'scope', labelKey: null },
  { id: 'home', labelKey: null },
  { id: 'modules', labelKey: 'nav.sidebarModules' },
  { id: 'management', labelKey: 'nav.sidebarManagement' },
]);

export const navGroups = items => NAV_GROUPS
  .map(group => ({ ...group, items: items.filter(item => (item.group || 'modules') === group.id) }))
  .filter(group => group.items.length > 0);

// Une vue `scope` ou `companyWide` n'appartient à aucun chantier : dans le chemin du haut, elle passe avant le chantier actif.
export const isProjectScoped = (items, activeTab) => {
  const item = items.find(entry => entry.tab === activeTab);
  return item?.group !== 'scope' && !item?.companyWide;
};

// Rail d'icônes par défaut ; ouvert seulement si la personne l'a choisi.
const SIDEBAR_KEY = 'btp_sidebar_collapsed';
export function readSidebarCollapsed() {
  try { return window.localStorage.getItem(SIDEBAR_KEY) !== '0'; } catch { return true; }
}
export function storeSidebarCollapsed(collapsed) {
  try { window.localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0'); } catch { /* Stockage refusé : choix gardé pour la session. */ }
}
