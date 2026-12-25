// Page Réclamations : regroupements, recherche, compteurs et RDV. Logique pure, sur les réclamations déjà
// chargées et limitées au périmètre du rôle (aucune requête ici).

import { isUrgent } from './urgency.js';

export const URGENCIES = Object.freeze(['Critique', 'Urgent', 'Normal']);
const isDone = item => item.status === 'Fait';
const text = value => String(value ?? '').trim();
export const urgencyOf = item => (URGENCIES.includes(item.urgency) ? item.urgency : 'Normal');
const rank = item => URGENCIES.indexOf(urgencyOf(item));
const time = value => new Date(value || 0).getTime() || 0;
export const unitKey = item => `${text(item.building)}_${text(item.apartment)}`;

// En cours d'abord, de la plus urgente à la moins urgente, puis de la plus récente à la plus ancienne.
const byPriority = (a, b) => (
  isDone(a) - isDone(b)
  || (isDone(a) ? 0 : rank(a) - rank(b))
  || time(b.createdAt) - time(a.createdAt)
);
const byArchive = (a, b) => time(b.archivedAt || b.createdAt) - time(a.archivedAt || a.createdAt);

export function appointmentOf(item, today) {
  if (isDone(item) || !item.hasRdv || !item.rdvDate) return null;
  return { date: item.rdvDate, time: text(item.rdvTime), isToday: item.rdvDate === today, late: item.rdvDate < today };
}

// Comparaison sans casse, accents ni espaces superflus.
export const foldText = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toLowerCase();

// Mots saisis avec une valeur (« bât. 23 », « logement 171 ») : ignorés s'ils accompagnent autre chose.
const LINK_WORDS = new Set(['batiment', 'bat', 'bt', 'zone', 'lieu', 'logement', 'lgt', 'appartement', 'appt', 'apt', 'etage', 'niveau', 'building', 'unit', 'floor']);
const noTeams = () => [];

// Recherche : chaque mot doit figurer dans la zone, le lieu, l'étage, l'occupant, le texte, l'auteur, les équipes ou les passages.
export function matchesReclamation(item, query, teamLabels = noTeams) {
  const words = foldText(query).split(' ').map(word => word.replace(/\.$/, '')).filter(Boolean);
  if (!words.length) return true;
  const useful = words.filter(word => !LINK_WORDS.has(word));
  const content = foldText([
    item.building, item.apartment, item.floor, item.clientName, item.observation, item.createdBy, ...teamLabels(item),
    ...(item.passages || []).flatMap(passage => [passage.details, passage.author]),
  ].filter(Boolean).join(' '));
  return (useful.length ? useful : words).every(word => content.includes(word));
}

// Une entrée = une carte ou une ligne. `lead` : réclamation affichée, sur laquelle agit « Mettre à jour ».
// `rdvOther` : le RDV montré appartient à une autre réclamation du lieu.
function toEntry(items, today, key) {
  const [lead] = items;
  const own = appointmentOf(lead, today);
  const other = own ? null : items.map(item => appointmentOf(item, today)).filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))[0];
  const first = field => items.map(item => text(item[field])).find(Boolean) || '';
  return {
    key,
    unit: unitKey(lead),
    building: text(lead.building),
    apartment: text(lead.apartment),
    floor: first('floor'),
    clientName: first('clientName'),
    items,
    lead,
    others: items.filter(item => isDone(item) === isDone(lead)).length - 1,
    rdv: own || other || null,
    rdvOther: Boolean(other),
    passages: items.flatMap(item => item.passages || []).sort((a, b) => time(b.date) - time(a.date)),
  };
}

export function groupByUnit(reclamations, { today, archived = false }) {
  const units = new Map();
  (reclamations || []).forEach(item => {
    const key = unitKey(item);
    if (!units.has(key)) units.set(key, []);
    units.get(key).push(item);
  });
  return [...units].map(([key, items]) => toEntry([...items].sort(archived ? byArchive : byPriority), today, key));
}

// Historique d'un lieu : ses réclamations déjà chargées, archives comprises, de la plus récente à la plus ancienne.
export const unitHistory = (active, archived, place) => [...active.map(item => ({ item, archived: false })), ...archived.map(item => ({ item, archived: true }))]
  .filter(({ item }) => unitKey(item) === unitKey(place))
  .sort((a, b) => time(b.item.createdAt) - time(a.item.createdAt));

// Sections à afficher : une seule sans titre « par lieu » ; une par urgence, puis les résolues, sinon.
// status : 'À faire' (en cours), 'Fait' (résolues) ou 'all'. Les archives sont toujours par lieu.
export function reclamationSections(reclamations, { today, grouping = 'unit', status = 'À faire', query = '', archived = false, teamLabels }) {
  const found = item => matchesReclamation(item, query, teamLabels);
  if (grouping === 'unit' || archived) {
    const entries = groupByUnit(reclamations, { today, archived })
      .filter(entry => entry.items.some(found))
      .filter(entry => archived || status === 'all' || (status === 'Fait' ? isDone(entry.lead) : !isDone(entry.lead)))
      .sort((a, b) => (archived ? byArchive : byPriority)(a.lead, b.lead));
    return entries.length ? [{ id: 'all', entries }] : [];
  }
  const items = (reclamations || [])
    .filter(item => found(item) && (status === 'all' || isDone(item) === (status === 'Fait')))
    .sort(byPriority);
  return [...URGENCIES, 'Fait']
    .map(id => ({ id, entries: items.filter(item => (isDone(item) ? 'Fait' : urgencyOf(item)) === id).map(item => toEntry([item], today, item.firestoreId)) }))
    .filter(section => section.entries.length > 0);
}

export function reclamationCounts(reclamations, today) {
  const open = (reclamations || []).filter(item => !isDone(item));
  return {
    urgent: open.filter(isUrgent).length,
    open: open.length,
    rdvToday: open.filter(item => appointmentOf(item, today)?.isToday).length,
  };
}

// Choix d'affichage, gardé sur cet appareil seulement.
const DISPLAY_KEY = 'btp:reclamations:display';
export const DEFAULT_DISPLAY = Object.freeze({ grouping: 'unit', layout: 'list' });
export function parseDisplay(raw) {
  try {
    const value = JSON.parse(raw) || {};
    return {
      grouping: value.grouping === 'urgency' ? 'urgency' : DEFAULT_DISPLAY.grouping,
      layout: ['cards', 'list'].includes(value.layout) ? value.layout : DEFAULT_DISPLAY.layout,
    };
  } catch {
    return DEFAULT_DISPLAY;
  }
}
export function readDisplay() {
  try { return parseDisplay(window.localStorage.getItem(DISPLAY_KEY)); } catch { return DEFAULT_DISPLAY; }
}
export function storeDisplay(display) {
  try { window.localStorage.setItem(DISPLAY_KEY, JSON.stringify(display)); } catch { /* Stockage refusé : choix gardé pour la session. */ }
}
