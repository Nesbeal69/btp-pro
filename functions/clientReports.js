// Erreurs du navigateur et alertes de sécurité (CSP) : écrites dans le journal Google Cloud, sans lecture ni
// écriture Firestore. Reçues sur /api/client-report (vercel.json), sans connexion : une panne peut empêcher
// de se connecter. Aucune donnée personnelle voulue : e-mails, numéros et paramètres d'adresse sont masqués.
const { createRateLimiter } = require("./callGuard");

const MAX_BODY = 16000;
const ORIGINS = new Set(["https://www.batirpluspro.com", "https://batirpluspro.com"]);

function clean(value, max) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[?#][^\s)'"]*/g, "")
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, "[e-mail]")
    .replace(/\+?\d(?:[\s.-]?\d){7,}/g, "[numéro]")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000b-\u001f]/g, " ")
    .slice(0, max);
}

function parseReport(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const csp = body["csp-report"];
  if (csp && typeof csp === "object") {
    const blocked = clean(csp["blocked-uri"], 200);
    // Extensions du navigateur : rien à corriger chez nous.
    if (/^(chrome|moz|safari-web|ms-browser)-extension/.test(blocked)) return null;
    return {
      type: "csp",
      directive: clean(csp["effective-directive"] || csp["violated-directive"], 80),
      blocked,
      page: clean(csp["document-uri"], 200),
    };
  }
  const message = clean(body.message, 500);
  if (!message) return null;
  return {
    type: "error",
    // Pas « message » : le journal de Firebase écrase ce champ par son propre texte.
    detail: message,
    stack: clean(body.stack, 3000),
    kind: clean(body.kind, 30),
    page: clean(body.page, 200),
    build: clean(body.build, 80),
    browser: clean(body.browser, 200),
  };
}

const allowReport = createRateLimiter({ limit: 30 });

function handleClientReport(request, response, logger, { allow = allowReport } = {}) {
  if (request.method !== "POST") return response.status(405).send("");
  const origin = request.get("origin");
  if (origin && origin !== "null" && !ORIGINS.has(origin)) return response.status(403).send("");
  if ((request.rawBody?.length || 0) > MAX_BODY) return response.status(413).send("");
  if (!allow("all")) return response.status(429).send("");
  let body = request.body;
  // application/csp-report n'est pas décodé automatiquement.
  if (!body || typeof body !== "object" || Buffer.isBuffer(body) || !Object.keys(body).length) {
    try {
      body = JSON.parse(String(request.rawBody || ""));
    } catch {
      return response.status(400).send("");
    }
  }
  const report = parseReport(body);
  if (report?.type === "error") logger.error("Client error", { alert: "client", ...report });
  else if (report) logger.warn("CSP report", report);
  return response.status(204).send("");
}

module.exports = { handleClientReport, parseReport };
