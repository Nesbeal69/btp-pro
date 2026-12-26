// Contenu de l'assistant d'aide (sans appel externe) : questions et recherche par mots-clés.
// Les textes sont dans translations.js (section `help`) ; les libellés de boutons cités dans les
// réponses viennent des traductions existantes (HELP_LABEL_KEYS) pour rester exacts.

// Onglets réels de l'application (navigateToTab / AppHeader).
export const HELP_TABS = Object.freeze([
  'dashboard', 'planning', 'reclamations', 'requests', 'pointage', 'workers', 'tools', 'security', 'chat', 'project',
]);

// variant : la réponse dépend du profil ('manager', 'admin', 'toolManager') ; sinon une seule réponse.
// suggestFor : action réservée aux responsables ('manager') ou aux administrateurs ('admin') — jamais
// mise en avant pour un autre profil, mais toujours trouvable par la recherche, avec la réponse adaptée.
export const HELP_QUESTIONS = Object.freeze([
  { id: 'planningView', tab: 'planning' },
  { id: 'planningAssign', tab: 'planning', variant: 'manager', suggestFor: 'manager' },
  { id: 'complaintAdd', tab: 'reclamations' },
  { id: 'materialRequest', tab: 'requests' },
  { id: 'pointageEnter', tab: 'pointage', variant: 'manager' },
  { id: 'pointageCorrect', tab: 'pointage' },
  { id: 'pointageValidate', tab: 'pointage', variant: 'manager', suggestFor: 'manager' },
  { id: 'schedule', tab: 'project', variant: 'admin', suggestFor: 'admin' },
  { id: 'restMode', tab: null },
  { id: 'push', tab: null },
  { id: 'switchProject', tab: null },
  { id: 'teams', tab: 'workers', variant: 'admin', suggestFor: 'admin' },
  { id: 'tools', tab: 'tools', variant: 'toolManager' },
  { id: 'securitySign', tab: 'security' },
  { id: 'language', tab: null },
]);

const SUGGESTIONS = {
  admin: ['schedule', 'planningAssign', 'pointageValidate', 'teams', 'push', 'restMode'],
  manager: ['planningAssign', 'pointageValidate', 'complaintAdd', 'tools', 'push', 'restMode'],
  member: ['pointageEnter', 'planningView', 'complaintAdd', 'materialRequest', 'restMode', 'push'],
};

// Libellés d'interface cités dans les réponses ({{nom}} → clé de traduction existante).
export const HELP_LABEL_KEYS = Object.freeze({
  home: 'nav.home',
  planningTab: 'nav.planning',
  complaintsTab: 'nav.complaints',
  materialTab: 'nav.material',
  attendanceTab: 'nav.attendance',
  workersTab: 'nav.workers',
  projectTab: 'nav.project',
  projectSettings: 'projectPage.settings',
  toolsTab: 'nav.tools',
  securityTab: 'nav.security',
  chatTab: 'nav.chat',
  profile: 'nav.profile',
  assignDay: 'planning.assignDay',
  complaintAdd: 'complaints.add',
  newRequest: 'requests.newRequest',
  enterDay: 'attendance.enterDay',
  requestChange: 'attendance.requestChange',
  validate: 'attendance.validate',
  markAway: 'attendance.markAway',
  scheduleButton: 'workSchedule.button',
  restMode: 'notifications.restMode',
  activateDevice: 'notifications.activateDevice',
  sign: 'security.sign',
  newTalk: 'security.createTitle',
  joinProject: 'dashboard.joinProject',
  createProject: 'dashboard.createProject',
  report: 'tools.actions.report',
  pending: 'requests.pending',
  validated: 'requests.validated',
  received: 'requests.received',
  rejected: 'requests.rejected',
  signaturePending: 'security.signaturePending',
});

// Nom affiché de chaque onglet (lien « Ouvrir l'onglet … »).
export const HELP_TAB_LABEL_KEYS = Object.freeze({
  dashboard: 'nav.home',
  planning: 'nav.planning',
  reclamations: 'nav.complaints',
  requests: 'nav.material',
  pointage: 'nav.attendance',
  workers: 'nav.workers',
  tools: 'nav.tools',
  security: 'nav.security',
  chat: 'nav.chat',
  project: 'nav.project',
});

export function helpLabels(t) {
  return Object.fromEntries(Object.entries(HELP_LABEL_KEYS).map(([name, key]) => [name, t(key)]));
}

// Profil d'aide : administrateur, responsable (administrateur ou chef d'équipe rattaché à une équipe),
// gestionnaire d'outillage. Affichage seulement : les droits réels restent dans les règles Firestore.
export function helpAudience({ isAdmin = false, isTeamLead = false, canManageEquipment = false } = {}) {
  const admin = Boolean(isAdmin);
  const manager = admin || Boolean(isTeamLead);
  return { admin, manager, toolManager: manager || Boolean(canManageEquipment) };
}

const isAccessible = (tab, canAccess) => tab == null || Boolean(canAccess?.(tab));

// Clé de la réponse adaptée au profil, et lien vers l'onglet s'il est accessible.
export function helpAnswer(question, audience, canAccess) {
  const base = `help.questions.${question.id}`;
  let answerKey = `${base}.answer`;
  if (question.variant) {
    answerKey = `${base}.${audience?.[question.variant] ? 'answerManager' : 'answerMember'}`;
  }
  const accessible = isAccessible(question.tab, canAccess);
  return { answerKey, accessible, openTab: accessible ? question.tab : null };
}

// La question peut-elle être mise en avant pour ce profil ? (actions réservées exclues)
export function isSuggestedFor(question, audience) {
  return !question.suggestFor || Boolean(audience?.[question.suggestFor]);
}

// Questions fréquentes du profil : jamais une action réservée à un autre profil, ni un onglet inaccessible.
export function helpSuggestions(audience, canAccess) {
  const ids = SUGGESTIONS[audience?.admin ? 'admin' : audience?.manager ? 'manager' : 'member'];
  return ids
    .map(id => HELP_QUESTIONS.find(question => question.id === id))
    .filter(question => isSuggestedFor(question, audience) && isAccessible(question.tab, canAccess));
}

// ---- Recherche par mots-clés ----

const STOP_WORDS = new Set([
  // fr
  'comment', 'je', 'j', 'le', 'la', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'mon', 'ma', 'mes',
  'est', 'ce', 'que', 'qu', 'quoi', 'ou', 'et', 'a', 'au', 'aux', 'pour', 'sur', 'dans', 'pas', 'ne', 'on',
  'il', 'faire', 'fait', 'peux', 'puis', 'veux', 'se', 'sont', 'en', 'y', 'moi', 'nous', 'vous',
  // en
  'how', 'do', 'i', 'the', 'an', 'my', 'to', 'of', 'is', 'can', 'what', 'where', 'why', 'in', 'on', 'and', 'it', 'me',
  // pt
  'como', 'eu', 'o', 'os', 'as', 'um', 'uma', 'meu', 'minha', 'meus', 'para', 'onde', 'que', 'no', 'na', 'do', 'da',
  // ro
  'cum', 'eu', 'un', 'o', 'meu', 'mea', 'pe', 'la', 'si', 'unde', 'ce', 'pot', 'sa', 'cu', 'din', 'nu',
]);

export function normalizeHelpText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function helpTokens(text) {
  return normalizeHelpText(text).split(' ').filter(token => token.length > 1 && !STOP_WORDS.has(token));
}

// Correspondance tolérante : mot identique, ou préfixe commun d'au moins 4 lettres
// (pluriels, conjugaisons : « heures » / « heure », « pointer » / « pointage »).
function tokenMatches(queryToken, keyword) {
  if (queryToken === keyword) return 2;
  const shortest = Math.min(queryToken.length, keyword.length);
  if (shortest < 4) return 0;
  const prefix = Math.min(shortest, 5);
  return queryToken.slice(0, prefix) === keyword.slice(0, prefix) ? 1 : 0;
}

// Questions classées par pertinence (3 au plus) : mots-clés de la question et mots de son intitulé.
export function searchHelp(query, t, { limit = 3 } = {}) {
  const queryTokens = [...new Set(helpTokens(query))];
  if (queryTokens.length === 0) return [];
  return HELP_QUESTIONS
    .map((question, index) => {
      const base = `help.questions.${question.id}`;
      const keywords = new Set([
        ...helpTokens(String(t(`${base}.keywords`)).replace(/,/g, ' ')),
        ...helpTokens(t(`${base}.q`)),
      ]);
      const score = queryTokens.reduce((total, token) => total
        + Math.max(0, ...[...keywords].map(keyword => tokenMatches(token, keyword))), 0);
      return { question, score, index };
    })
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(result => result.question);
}
