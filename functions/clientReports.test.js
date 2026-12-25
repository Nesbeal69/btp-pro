const assert = require("node:assert/strict");
const { test } = require("node:test");
const { handleClientReport, parseReport } = require("./clientReports");

function call(body, { method = "POST", origin = "https://www.batirpluspro.com", raw, allow = () => true } = {}) {
  const logs = [];
  const logger = { error: (...args) => logs.push(["error", ...args]), warn: (...args) => logs.push(["warn", ...args]) };
  let status;
  const response = { status(code) { status = code; return this; }, send() { return this; } };
  const rawBody = Buffer.from(raw ?? JSON.stringify(body ?? {}));
  handleClientReport({ method, body, rawBody, get: name => (name === "origin" ? origin : undefined) }, response, logger, { allow });
  return { status, logs };
}

test("erreur : journalisée avec une alerte, données personnelles masquées", () => {
  const { status, logs } = call({
    message: "Échec pour jean.dupont@exemple.fr au 06 12 34 56 78", stack: "at https://www.batirpluspro.com/assets/a.js?code=CHT-1:3:4",
    kind: "render", page: "/entreprise?projectCode=CHT-1", nom: "ignoré",
  });
  assert.equal(status, 204);
  assert.equal(logs[0][0], "error");
  const report = logs[0][2];
  assert.equal(report.alert, "client");
  assert.equal(report.detail, "Échec pour [e-mail] au [numéro]");
  assert.equal(report.page, "/entreprise");
  assert.doesNotMatch(JSON.stringify(report), /CHT-1|ignoré/);
});

test("CSP : avertissement sans alerte ; extensions ignorées ; corps brut accepté", () => {
  const csp = { "csp-report": { "effective-directive": "script-src", "blocked-uri": "https://x.test/a.js?k=1", "document-uri": "https://www.batirpluspro.com/?a=b" } };
  const { status, logs } = call(undefined, { raw: JSON.stringify(csp), origin: undefined });
  assert.equal(status, 204);
  assert.deepEqual(logs, [["warn", "CSP report", { type: "csp", directive: "script-src", blocked: "https://x.test/a.js", page: "https://www.batirpluspro.com/" }]]);
  assert.equal(parseReport({ "csp-report": { "blocked-uri": "chrome-extension://abc" } }), null);
});

test("refus : méthode, origine, taille, fréquence et contenu illisible", () => {
  assert.equal(call({}, { method: "GET" }).status, 405);
  assert.equal(call({ message: "x" }, { origin: "https://autre.test" }).status, 403);
  assert.equal(call({ message: "x" }, { raw: "a".repeat(16001) }).status, 413);
  assert.equal(call({ message: "x" }, { allow: () => false }).status, 429);
  assert.equal(call(undefined, { raw: "pas du json" }).status, 400);
});
