// Accueil personnalisable : widgets, presets par rôle et préférences d'un utilisateur. Logique pure.
//
// Un preset ne règle que l'affichage : il ne donne aucun droit. Un widget dont le module est hors
// droits n'est ni affiché ni proposé, mais garde sa place dans les préférences enregistrées.

// Version 2 : « À traiter aujourd'hui », « Activité récente » et « Planning du jour » sont des widgets.
export const PREFERENCES_VERSION = 2;
export const CUSTOM_PRESET = 'custom';

// size : 'kpi' (indicateur, sur une rangée) ou 'panel' (grande carte). wide : deux tiers de la rangée.
// module : droit exigé. 'dashboard' = tout membre du chantier ; le contenu de ces widgets est déjà limité
// aux droits (buildTodayDashboard, notifications filtrées d'App.jsx).
export const DASHBOARD_WIDGETS = Object.freeze([
  // Réclamations en cours et leurs prochains RDV. Remplace aussi l'ancien « RDV aujourd'hui » (mergeLegacyAppointments).
  { id: 'reclamationsOpen', module: 'reclamations', category: 'suivi', size: 'kpi', wide: true, target: 'reclamations' },
  { id: 'requestsPending', module: 'requests', category: 'suivi', size: 'kpi', target: 'requests' },
  { id: 'hoursWeek', module: 'pointage', category: 'equipe', size: 'panel', target: 'pointage' },
  { id: 'fieldTeam', module: 'workers', category: 'equipe', size: 'panel', target: 'workers' },
  { id: 'today', module: 'dashboard', category: 'journee', size: 'panel', wide: true },
  { id: 'activity', module: 'dashboard', category: 'journee', size: 'panel' },
  { id: 'planning', module: 'planning', category: 'journee', size: 'panel', wide: true },
]);

export const WIDGET_CATEGORIES = Object.freeze(['journee', 'suivi', 'equipe']);

const WIDGETS_BY_ID = new Map(DASHBOARD_WIDGETS.map(widget => [widget.id, widget]));
export const dashboardWidget = id => WIDGETS_BY_ID.get(id);

// Presets proposés dans le panneau.
export const PRESET_IDS = Object.freeze(['chef_equipe', 'conducteur', 'admin']);
const PRESETS = Object.freeze({
  chef_equipe: { order: ['hoursWeek', 'fieldTeam', 'reclamationsOpen', 'requestsPending', 'today', 'activity', 'planning'], hidden: [] },
  conducteur: { order: ['requestsPending', 'reclamationsOpen', 'planning', 'today', 'fieldTeam', 'hoursWeek', 'activity'], hidden: [] },
  admin: { order: ['requestsPending', 'reclamationsOpen', 'planning', 'today', 'fieldTeam', 'hoursWeek', 'activity'], hidden: [] },
  // Affichage par défaut des compagnons et intervenants : non proposé comme preset. Journée d'abord, accueil épuré.
  terrain: {
    order: ['planning', 'today', 'hoursWeek', 'requestsPending', 'reclamationsOpen', 'fieldTeam', 'activity'],
    hidden: ['fieldTeam', 'activity'],
  },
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

// Ordre par défaut des profils admin et conducteur jusqu'en décembre 2026 : enregistré tel quel, il suit le nouveau.
const FORMER_ORDER = 'reclamationsOpen,requestsPending,planning,fieldTeam,today,hoursWeek,activity';

const knownIds = list => [...new Set(Array.isArray(list) ? list : [])].filter(id => WIDGETS_BY_ID.has(id));

// Préférences V1 ou V2 qui citent encore « RDV aujourd'hui » : il rejoint « Réclamations », à la place du premier
// des deux qui était affiché. Le widget n'est retiré que si les deux l'étaient. À la lecture, sans écriture.
const LEGACY_APPOINTMENTS = 'rdvToday';
function mergeLegacyAppointments(order, hidden) {
  if (!order.includes(LEGACY_APPOINTMENTS) && !hidden.includes(LEGACY_APPOINTMENTS)) return { order, hidden };
  const merged = [LEGACY_APPOINTMENTS, 'reclamationsOpen'];
  const complete = [...order, ...merged.filter(id => !order.includes(id))];
  const pair = complete.filter(id => merged.includes(id));
  const kept = pair.find(id => !hidden.includes(id));
  return {
    order: complete.filter(id => !merged.includes(id) || id === (kept || pair[0])).map(id => (merged.includes(id) ? 'reclamationsOpen' : id)),
    hidden: [...hidden.filter(id => !merged.includes(id)), ...(kept ? [] : ['reclamationsOpen'])],
  };
}

// Préférences lues (Firestore ou stockage local) → mise en page sûre, ou null si inutilisables.
// Un widget ajouté dans une version suivante apparaît à la fin.
export function normalizePreferences(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.order)) return null;
  const merged = mergeLegacyAppointments(raw.order, Array.isArray(raw.hidden) ? raw.hidden : []);
  const saved = knownIds(merged.order);
  const order = ['admin', 'conducteur'].includes(raw.preset) && saved.join() === FORMER_ORDER ? [...PRESETS[raw.preset].order] : saved;
  return {
    preset: Object.hasOwn(PRESETS, raw.preset) ? raw.preset : CUSTOM_PRESET,
    order: [...order, ...DASHBOARD_WIDGETS.map(widget => widget.id).filter(id => !order.includes(id))],
    hidden: knownIds(merged.hidden),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
  };
}

// Préférences de la version 1 d'un compagnon : planning et actions étaient fixes, au-dessus des widgets, et
// l'activité absente du mobile. Son accueil garde cette allure ; pour les autres profils, normalizePreferences
// ajoute les nouveaux widgets à la fin, là où ils étaient.
export function upgradePreferences(raw, { fieldFirst = false } = {}) {
  if (!fieldFirst || raw?.version !== 1 || !Array.isArray(raw.order)) return raw;
  return {
    ...raw,
    order: ['planning', 'today', ...raw.order],
    hidden: [...(Array.isArray(raw.hidden) ? raw.hidden : []), 'activity'],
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

export const availableWidgets = (layout, canAccess) => layout.order.filter(id => canAccess(WIDGETS_BY_ID.get(id).module));
export const visibleWidgets = (layout, canAccess) => availableWidgets(layout, canAccess).filter(id => !layout.hidden.includes(id));

export function removeWidget(layout, id) {
  if (layout.hidden.includes(id)) return layout;
  return { ...layout, preset: CUSTOM_PRESET, hidden: [...layout.hidden, id] };
}

// Un widget ajouté se place à la fin de l'accueil. Hors droits : refusé.
export function addWidget(layout, id, canAccess) {
  const widget = WIDGETS_BY_ID.get(id);
  if (!widget || !canAccess(widget.module) || !layout.hidden.includes(id)) return layout;
  return {
    ...layout,
    preset: CUSTOM_PRESET,
    order: [...layout.order.filter(item => item !== id), id],
    hidden: layout.hidden.filter(item => item !== id),
  };
}

// Place un widget à la position `index` de la liste affichée. Les widgets masqués ou hors droits, que
// l'utilisateur ne voit pas, gardent leur place dans l'ordre enregistré.
export function placeWidget(layout, id, index, canAccess) {
  const visible = visibleWidgets(layout, canAccess);
  const from = visible.indexOf(id);
  if (from < 0 || index < 0 || index >= visible.length || index === from) return layout;
  const next = visible.filter(item => item !== id);
  next.splice(index, 0, id);
  const slots = new Set(visible);
  return { ...layout, preset: CUSTOM_PRESET, order: layout.order.map(item => (slots.has(item) ? next.shift() : item)) };
}

// direction : -1 (haut) ou 1 (bas).
export const moveWidget = (layout, id, direction, canAccess) => (
  placeWidget(layout, id, visibleWidgets(layout, canAccess).indexOf(id) + direction, canAccess)
);

// Glisser-déposer : position visée quand la ligne `from` est décalée de `offset` pixels.
// rows : { top, height } de chaque ligne au début du geste. Une ligne est dépassée à la moitié de sa hauteur.
export function dropIndex(rows, from, offset) {
  const top = rows[from].top + offset;
  const bottom = top + rows[from].height;
  let index = from;
  if (offset > 0) while (index < rows.length - 1 && bottom > rows[index + 1].top + rows[index + 1].height / 2) index += 1;
  else while (index > 0 && top < rows[index - 1].top + rows[index - 1].height / 2) index -= 1;
  return index;
}

// Liste unique de la fenêtre « Personnaliser » : widgets actifs dans l'ordre de l'accueil, puis les autres dans
// l'ordre du catalogue. Mêmes droits et même recherche que libraryWidgets.
export function managedWidgets(layout, options) {
  const found = libraryWidgets(options);
  const active = visibleWidgets(layout, options.canAccess);
  return [
    ...active.flatMap(id => found.filter(widget => widget.id === id)).map(widget => ({ ...widget, active: true })),
    ...found.filter(widget => !active.includes(widget.id)).map(widget => ({ ...widget, active: false })),
  ];
}

// Mode « Réorganiser » : carte la plus proche du pointeur, donc position visée. Les rectangles sont mesurés au
// début du geste et ne bougent pas : la cible ne peut pas osciller entre deux cartes de tailles différentes.
export function nearestCard(rects, { x, y }) {
  let best = 0;
  let bestDistance = Infinity;
  rects.forEach(({ left, top, width, height }, index) => {
    const distance = Math.hypot(Math.max(left - x, 0, x - left - width), Math.max(top - y, 0, y - top - height));
    if (distance < bestDistance) { best = index; bestDistance = distance; }
  });
  return best;
}

const searchable = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Bibliothèque : widgets permis, filtrés par catégorie et par texte (sans accents ni majuscules).
// describe(id) : texte traduit où chercher (nom et description).
export function libraryWidgets({ canAccess, category = '', query = '', describe = id => id }) {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  return DASHBOARD_WIDGETS.filter(widget => {
    if (!canAccess(widget.module) || (category && widget.category !== category)) return false;
    const text = searchable(describe(widget.id));
    return words.every(word => text.includes(word));
  });
}

// Format montré dans la bibliothèque.
export const widgetFormat = id => (WIDGETS_BY_ID.get(id).wide ? '2×1' : '1×1');

// Largeur de chaque carte sur une grille de 6 colonnes : mêmes proportions que les rangées de l'accueil.
export function gridSpans(ids) {
  return layoutRows(ids).flatMap(({ size, ids: row }) => {
    const wide = row.map(id => Boolean(WIDGETS_BY_ID.get(id).wide));
    if (row.length !== 2 || wide[0] === wide[1]) return row.map(id => ({ id, size, span: 6 / row.length }));
    return row.map((id, index) => ({ id, size, span: wide[index] ? 4 : 2 }));
  });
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
