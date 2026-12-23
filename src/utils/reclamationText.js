// Textes courts d'une réclamation, calculés à l'affichage : rien n'est écrit en base, le texte saisi reste intact.

const TITLE_MAX = 64;
// Fin de phrase ou ligne. Un point après une seule lettre (« M. ») n'en est pas une, sauf une heure (« 11 h. »).
const SENTENCES = /(?<=[^\s.]{2}[.!?;]|\d ?h[.!?;])\s+|\n+/u;
const GREETING = /^(bonjour|bonsoir|hello|bom dia|boa tarde|bună ziua)(?!\p{L})[\s,.!:;-]*/iu;
const ACRONYMS = new Set(['WC', 'VMC', 'RDC', 'PVC', 'SDB', 'EDF', 'TGBT', 'VR', 'LED', 'CTA', 'BA13', 'RDV', 'SAV']);

// Une saisie tout en majuscules repasse en minuscules, sauf les sigles courants.
function calmCase(value) {
  const letters = value.replace(/[^\p{L}]/gu, '');
  const capitals = letters.replace(/[^\p{Lu}]/gu, '').length;
  if (letters.length < 5 || capitals <= letters.length * 0.7) return value;
  return value.replace(/[\p{L}\p{N}]+/gu, word => (ACRONYMS.has(word.toUpperCase()) ? word.toUpperCase() : word.toLowerCase()));
}

// Titre : première phrase, sans salutation, coupée entre deux mots.
export function shortTitle(observation) {
  const source = String(observation ?? '').trim().replace(GREETING, '');
  let title = '';
  // Un début très court (« Bât. ») ne fait pas un titre : on prend aussi la suite.
  for (const part of source.split(SENTENCES)) {
    title = `${title} ${part}`.trim();
    if (title.length >= 12) break;
  }
  title = calmCase(title.replace(/\s+/g, ' ').replace(/[\s.;,:]+$/, ''));
  if (title.length > TITLE_MAX) title = `${title.slice(0, TITLE_MAX + 1).replace(/[\s,;:]+\S*$/, '').slice(0, TITLE_MAX)}…`;
  return title.charAt(0).toUpperCase() + title.slice(1);
}

// Phrase du texte qui parle de disponibilité (il n'existe pas de champ dédié), ou ''.
const AVAILABILITY = /(?<!\p{L})(dispos?(?!\p{L})|disponib|disponív|available(?!\p{L}))/iu;
export function availabilityOf(observation) {
  return String(observation ?? '').split(SENTENCES).map(part => part.trim()).find(part => AVAILABILITY.test(part)) || '';
}

// Zone et lieu tels que saisis, sans mot ajouté ni retouche : « 41 - 128 ».
export const placeName = ({ building, apartment }) => [building, apartment].map(value => String(value ?? '').trim()).filter(Boolean).join(' - ') || '—';
