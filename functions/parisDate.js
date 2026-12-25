// Jour courant à Paris (« AAAA-MM-JJ »). Les fonctions tournent en UTC : entre minuit et 1 h ou 2 h,
// la date UTC est encore celle de la veille.
const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });

function parisToday(date = new Date()) {
  const parts = Object.fromEntries(formatter.formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

module.exports = { parisToday };
