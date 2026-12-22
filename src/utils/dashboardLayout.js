// Accueil personnalisable : widgets, presets par rôle et préférences d'un utilisateur. Logique pure.
//
// Un preset ne règle que l'affichage : il ne donne aucun droit. Un widget dont le module est hors
// droits n'est ni affiché ni proposé, mais garde sa place dans les préférences enregistrées.

export const PREFERENCES_VERSION = 1;
export const CUSTOM_PRESET = 'custom';

// size : 'kpi' (indicateur, sur une rangée) ou 'panel' (grande carte).
export const DASHBOARD_WIDGETS = Object.freeze([
  { id: 'reclamationsOpen', module: 'reclamations', size: 'kpi', target: 'reclamations' },
  { id: 'rdvToday', module: 'reclamations', size: 'kpi', target: 'rdvToday' },
  { id: 'requestsPending', module: 'requests', size: 'kpi', target: 'requests' },
  { id: 'hoursWeek', module: 'pointage', size: 'panel', target: 'pointage' },
  { id: 'fieldTeam', module: 'workers', size: 'panel', target: 'workers' },
]);

const WIDGETS_BY_ID = new Map(DASHBOARD_WIDGETS.map(widget => [widget.id, widget]));
export const dashboardWidget = id => WIDGETS_BY_ID.get(id);

// Presets proposés dans le panneau.
export const PRESET_IDS = Object.freeze(['chef_equipe', 'conducteur', 'admin']);
const PRESETS = Object.freeze({
  chef_equipe: { order: ['hoursWeek', 'fieldTeam', 'rdvToday', 'requestsPending', 'reclamationsOpen'], hidden: [] },
  conducteur: { order: ['rdvToday', 'reclamationsOpen', 'requestsPending', 'fieldTeam', 'hoursWeek'], hidden: [] },
  admin: { order: ['reclamationsOpen', 'rdvToday', 'requestsPending', 'hoursWeek', 'fieldTeam'], hidden: [] },
  // Affichage par défaut des compagnons et intervenants : non proposé comme preset.
  terrain: { order: ['hoursWeek', 'requestsPending', 'reclamationsOpen', 'rdvToday', 'fieldTeam'], hidden: ['fieldTeam'] },
});

export function defaultPresetFor({ roleKey = '', terrainRole = '', isAdmin = false } = {}) {
  if (roleKey === 'company_admin') return 'admin';
  if (roleKey === 'conducteur_travaux' || ['direction_chantier', 'bureau_coordination'].includes(terrainRole)) return 'conducteur';
  if (isAdmin) return 'admin';
  return terrainRole === 'chef_equipe' ? 'chef_equipe' : 'terrain';
}

export function presetLayout(preset) {
  const id = Object.hasOwn(PRESETS, preset) ? preset : 'terrain';
  return { preset: id, order: [...PRESETS[id].order], hidden: [...PRESETS[id].hidden] };
}

const knownIds = list => [...new Set(Array.isArray(list) ? list : [])].filter(id => WIDGETS_BY_ID.has(id));

// Préférences lues (Firestore ou stockage local) → mise en page sûre, ou null si inutilisables.
// Un widget ajouté dans une version suivante apparaît à la fin.
export function normalizePreferences(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.order)) return null;
  const order = knownIds(raw.order);
  return {
    preset: Object.hasOwn(PRESETS, raw.preset) ? raw.preset : CUSTOM_PRESET,
    order: [...order, ...DASHBOARD_WIDGETS.map(widget => widget.id).filter(id => !order.includes(id))],
    hidden: knownIds(raw.hidden),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
  };
}

// La version la plus récente gagne : le stockage local sert si l'écriture Firestore a échoué.
export function latestPreferences(...candidates) {
  return candidates.map(normalizePreferences).filter(Boolean)
    .reduce((latest, item) => (!latest || item.updatedAt > latest.updatedAt ? item : latest), null);
}

export function toStoredPreferences({ preset, order, hidden }, now) {
  return { version: PREFERENCES_VERSION, preset, order: [...order], hidden: [...hidden], updatedAt: now };
}

export function toggleWidget(layout, id) {
  const hidden = layout.hidden.includes(id) ? layout.hidden.filter(item => item !== id) : [...layout.hidden, id];
  return { ...layout, preset: CUSTOM_PRESET, hidden };
}

export const availableWidgets = (layout, canAccess) => layout.order.filter(id => canAccess(WIDGETS_BY_ID.get(id).module));
export const visibleWidgets = (layout, canAccess) => availableWidgets(layout, canAccess).filter(id => !layout.hidden.includes(id));

// direction : -1 (haut) ou 1 (bas). L'échange se fait avec le voisin proposé à l'utilisateur,
// pas avec un widget hors droits qu'il ne voit pas.
export function moveWidget(layout, id, direction, canAccess) {
  const available = availableWidgets(layout, canAccess);
  const index = available.indexOf(id);
  const neighbour = available[index + direction];
  if (index < 0 || !neighbour) return layout;
  const order = layout.order.map(item => (item === id ? neighbour : item === neighbour ? id : item));
  return { ...layout, preset: CUSTOM_PRESET, order };
}

// Rangées sans trou quel que soit l'ordre choisi : indicateurs consécutifs ensemble, grandes cartes par deux.
export function layoutRows(ids) {
  const rows = [];
  ids.forEach(id => {
    const { size } = WIDGETS_BY_ID.get(id);
    const last = rows[rows.length - 1];
    if (last?.size === size && (size === 'kpi' || last.ids.length < 2)) last.ids.push(id);
    else rows.push({ size, ids: [id] });
  });
  return rows;
}
