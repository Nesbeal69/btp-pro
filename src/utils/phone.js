// Téléphone d'une personne : mobile français seulement (06 ou 07, ou +33 6 / +33 7), écrit deux chiffres par deux.
// Même règle côté serveur : functions/phone.js.

const compact = value => String(value ?? '').replace(/[\s().\-\u2013]/g, '');

// « 0612345678 », ou '' si ce n'est pas un mobile français.
function mobileDigits(value) {
  const match = /^(?:0|(?:\+|00)330?)([67]\d{8})$/.exec(compact(value));
  return match ? `0${match[1]}` : '';
}

export const isValidMobile = value => Boolean(mobileDigits(value));

// Numéro valide : « 06 12 34 56 78 », même saisi avec +33 ; sinon laissé tel quel, pour être corrigé.
export function formatMobile(value) {
  const digits = mobileDigits(value);
  return digits ? digits.match(/\d{2}/g).join(' ') : String(value ?? '').trim().replace(/\s+/g, ' ');
}

// Pendant la saisie : espaces ajoutés au fil des chiffres. Rien n'est coupé : un chiffre en trop reste visible.
export function typeMobile(value) {
  const text = compact(value);
  if (/^0\d*$/.test(text) && !text.startsWith('00')) return text.match(/\d{1,2}/g).join(' ');
  const international = /^\+33([1-9]\d*)$/.exec(text);
  if (international) return ['+33', international[1][0], ...(international[1].slice(1).match(/\d{1,2}/g) || [])].join(' ');
  return String(value ?? '');
}

// Champ contrôlé : on ne remet en forme que si le curseur est à la fin, sinon il sauterait pendant une correction.
export function mobileFromEvent({ target }) {
  return target.selectionStart === target.value.length ? typeMobile(target.value) : target.value;
}

// Lien SMS prérempli (iPhone et Android), avec ou sans destinataire.
export const smsHref = (phone, body) => `sms:${mobileDigits(phone)}?&body=${encodeURIComponent(body)}`;
