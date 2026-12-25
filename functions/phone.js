// Mobile français seulement (06 ou 07, ou +33 6 / +33 7). Même règle que src/utils/phone.js.
// Renvoie « 06 12 34 56 78 », ou '' si le numéro n'est pas valide.
function normalizeMobile(value) {
  const match = /^(?:0|(?:\+|00)330?)([67]\d{8})$/.exec(String(value ?? "").replace(/[\s().\-\u2013]/g, ""));
  return match ? `0${match[1]}`.match(/\d{2}/g).join(" ") : "";
}

module.exports = { normalizeMobile };
