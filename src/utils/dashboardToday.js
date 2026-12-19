// Accueil : indicateurs et « À traiter aujourd'hui », calculés à partir des compteurs déjà dérivés
// des lectures en place (aucune requête Firestore ici). Logique pure, testée dans dashboardToday.test.js.
//
// Profils :
// - pilotage : administrateur du chantier ou chef d'équipe (validations comprises) ;
// - annexe   : compte bureau / suivi (rôle non terrain, sans gestion) : suivi des modules de ses droits ;
// - terrain  : compagnon : ses propres actions seulement, ni indicateurs de chantier ni validations.
// Un élément n'apparaît que si son module est dans les droits (`canAccess`) et que son compteur est > 0.

export const DASHBOARD_PROFILES = Object.freeze({ PILOTAGE: 'pilotage', ANNEXE: 'annexe', TERRAIN: 'terrain' });

const SEVERITY_ORDER = Object.freeze({ high: 0, mid: 1, low: 2 });
const MAX_KPIS = 4;
const MAX_SHORTCUTS = 3;

export function dashboardProfile({ isManager = false, isFieldWorker = false } = {}) {
  if (isManager) return DASHBOARD_PROFILES.PILOTAGE;
  return isFieldWorker ? DASHBOARD_PROFILES.TERRAIN : DASHBOARD_PROFILES.ANNEXE;
}

const count = value => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
};

// Indicateurs : { id, module, value, target }. Le pointage à valider est réservé au pilotage.
const KPIS = Object.freeze([
  { id: 'reclamationsOpen', module: 'reclamations', target: 'reclamations', profiles: ['pilotage', 'annexe'] },
  { id: 'rdvToday', module: 'reclamations', target: 'rdvToday', profiles: ['pilotage', 'annexe'] },
  { id: 'requestsPending', module: 'requests', target: 'requests', profiles: ['pilotage', 'annexe'] },
  { id: 'pointagesToReview', module: 'pointage', target: 'pointage', profiles: ['pilotage'] },
]);

// Actions : suivi (pilotage, annexe), validations (pilotage ; adhésions : administrateur), personnelles (tous).
const ACTIONS = Object.freeze([
  { id: 'rdvOverdue', module: 'reclamations', severity: 'high', target: 'rdvOverdue', verb: 'view', profiles: ['pilotage', 'annexe'] },
  { id: 'reclamationsUrgent', module: 'reclamations', severity: 'high', target: 'reclamations', verb: 'process', profiles: ['pilotage', 'annexe'] },
  { id: 'requestsUrgent', module: 'requests', severity: 'high', target: 'requests', verb: 'process', profiles: ['pilotage', 'annexe'] },
  { id: 'myPointagesRejected', module: 'pointage', severity: 'high', target: 'pointage', verb: 'fix', profiles: ['pilotage', 'annexe', 'terrain'] },
  { id: 'rdvToday', module: 'reclamations', severity: 'mid', target: 'rdvToday', verb: 'open', profiles: ['pilotage', 'annexe'] },
  { id: 'membershipsPending', module: 'accounts', severity: 'mid', target: 'accounts', verb: 'validate', profiles: ['pilotage'], adminOnly: true },
  { id: 'pointagesToReview', module: 'pointage', severity: 'mid', target: 'pointage', verb: 'validate', profiles: ['pilotage'] },
  { id: 'mySignatures', module: 'security', severity: 'mid', target: 'security', verb: 'sign', profiles: ['pilotage', 'annexe', 'terrain'] },
  { id: 'requestsPending', module: 'requests', severity: 'low', target: 'requests', verb: 'open', profiles: ['pilotage', 'annexe'] },
  { id: 'toolsFlagged', module: 'tools', severity: 'low', target: 'tools', verb: 'view', profiles: ['pilotage'] },
  { id: 'myPhoneRequests', module: 'workers', severity: 'low', target: 'workers', verb: 'reply', profiles: ['pilotage', 'annexe', 'terrain'] },
]);

const SHORTCUTS = Object.freeze([
  { id: 'planning', module: 'planning', target: 'planning' },
  { id: 'reclamations', module: 'reclamations', target: 'reclamations' },
  { id: 'pointage', module: 'pointage', target: 'pointage' },
  { id: 'requests', module: 'requests', target: 'requests' },
]);

// counts : compteurs bruts. « requestsPending » en action = demandes en attente hors urgentes.
export function buildTodayDashboard({ profile, canAccess = () => false, isAdmin = false, counts = {} } = {}) {
  const allowed = item => item.profiles?.includes(profile) !== false && canAccess(item.module)
    && (!item.adminOnly || isAdmin);
  const value = id => {
    if (id === 'requestsPending') return Math.max(0, count(counts.requestsPending) - count(counts.requestsUrgent));
    return count(counts[id]);
  };

  const kpis = KPIS
    .filter(allowed)
    .slice(0, MAX_KPIS)
    .map(({ id, module, target }) => ({ id, module, target, value: count(counts[id]) }));

  const actions = ACTIONS
    .filter(allowed)
    .map(({ id, module, severity, target, verb }) => ({ id, module, severity, target, verb, count: value(id) }))
    .filter(action => action.count > 0)
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.count - a.count);

  const shortcuts = SHORTCUTS.filter(item => canAccess(item.module)).slice(0, MAX_SHORTCUTS);

  return { profile, kpis, actions, shortcuts, calm: actions.length === 0 };
}
