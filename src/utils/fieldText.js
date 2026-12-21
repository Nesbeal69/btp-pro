// Textes saisis sur le terrain (souvent tout en majuscules, sans ponctuation) : affichage lisible.
// Purement visuel : le texte enregistré n'est jamais modifié.

const LETTER = /\p{L}/u;
const UPPER = /\p{Lu}/u;
const VOWEL = /[aeiouyàâäéèêëîïôöùûü]/i;

const letters = text => [...text].filter(char => LETTER.test(char));

// Texte « crié » : au moins 8 lettres et une majorité de majuscules.
export function isShouting(text) {
  const all = letters(String(text || ''));
  if (all.length < 8) return false;
  return all.filter(char => UPPER.test(char)).length / all.length > 0.6;
}

// Mot tout en majuscules à garder tel quel : sigles sans voyelle ni chiffre (WC, VMC, PVC…)
// et lettre d'étage (« R+3 »).
const keepUpper = (word, next) => (word.length === 1 && next === '+')
  || (word.length >= 2 && word.length <= 5 && !VOWEL.test(word) && !/\d/.test(word));

const capitalizeSentences = text => text.replace(/(^|[.!?]\s+|\n\s*)(["«“(]?\s*)(\p{Ll})/gu, (match, before, quote, char) => `${before}${quote}${char.toUpperCase()}`);

// Casse normale : seuls les mots entièrement en majuscules sont abaissés (les noms déjà
// en casse mixte sont conservés), puis chaque phrase reprend une majuscule.
export function normalizeFieldText(text) {
  const value = String(text ?? '').replace(/\s+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
  if (!value || !isShouting(value)) return value;
  const lowered = value.replace(/[\p{L}\d]+/gu, (word, offset) => {
    if (!UPPER.test(word) || /\p{Ll}/u.test(word)) return word;
    return keepUpper(word, value[offset + word.length]) ? word : word.toLowerCase();
  });
  return capitalizeSentences(lowered);
}

const AVAILABILITY = /disponib|\ble \d{1,2}\b|\bdispo\b|cr[ée]neau|\b\d{1,2}\/\d{1,2}\b|\b\d{1,2}\s?h(?:\s?\d{2})?\b|matin|apr[èe]s-?midi|\bsoir\b|\babsent|\bpr[ée]sent\b|\blundi|\bmardi|\bmercredi|\bjeudi|\bvendredi|\bsamedi/i;
const CONTACT = /contact|pr[ée]venir|appeler|avertir|t[ée]l[ée]phon|joindre|sonner|interphone|\bcl[ée]s?\b|gardien|digicode/i;

const tidy = part => {
  const cleaned = part.replace(/\s*=\s*/g, ' : ').replace(/\s+/g, ' ').replace(/^[\s,;:+-]+|[\s,;:+-]+$/g, '').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : '';
};

// Découpe une saisie en phrases : retours à la ligne, points, points-virgules, passages entre
// guillemets, « mais », et « + » suivi d'un nouveau créneau (« + le 15/12 », « + si… »).
function splitParts(text) {
  return text
    .replace(/["«“]([^"»”]+)["»”]/g, '\n$1\n')
    .split(/\n|[.;!?](?=\s|$)|\s+mais\s+|\s*\+\s*(?=(?:le|la|les|si|et|puis|sinon)\b)/i)
    .map(tidy)
    .filter(Boolean);
}

// Sépare le constat des disponibilités et des consignes de contact. Si tout le texte est classé
// en disponibilités ou contacts, le constat garde le texte complet pour ne rien perdre.
export function splitFieldNote(text) {
  const normalized = normalizeFieldText(text);
  const parts = splitParts(normalized);
  const result = { description: [], availability: [], contact: [] };
  parts.forEach(part => {
    if (CONTACT.test(part)) result.contact.push(part);
    else if (AVAILABILITY.test(part)) result.availability.push(part);
    else result.description.push(part);
  });
  if (!result.description.length) result.description = normalized ? [normalized] : [];
  return result;
}
