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

// Paragraphes d'affichage : retours à la ligne saisis, fins de phrase et fin d'un passage entre
// guillemets. Tout le texte est conservé, dans l'ordre ; seule la première lettre reprend une majuscule.
export function toParagraphs(text) {
  return normalizeFieldText(text)
    .split(/\n+|(?<=[.!?…])\s+(?=["«“]?\p{Lu})|(?<=\p{L}["»”])\s+(?=\p{L})/u)
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => part.replace(/^(["«“(]?)(\p{Ll})/u, (match, quote, char) => quote + char.toUpperCase()));
}
