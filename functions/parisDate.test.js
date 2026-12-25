const assert = require("node:assert/strict");
const test = require("node:test");
const { parisToday } = require("./parisDate");
const { nextDueAt } = require("./reminderQueue");

test("30 : après minuit à Paris, le jour courant n'est plus celui d'UTC", () => {
  assert.equal(parisToday(new Date("2026-12-24T23:30:00Z")), "2026-12-25");
  assert.equal(parisToday(new Date("2026-07-14T22:30:00Z")), "2026-07-15");
  assert.equal(parisToday(new Date("2026-12-25T12:00:00Z")), "2026-12-25");
});

test("6 : prochain rappel, avance comprise", () => {
  const plan = { date: "2026-06-15", tasksList: [{ timeLabel: "14h00" }, { timeLabel: "08h00" }] };
  const at = value => Date.parse(value);
  assert.equal(nextDueAt("plan", plan, { after: 0, leadMinutes: 15 }), at("2026-06-15T05:45:00Z"));
  assert.equal(nextDueAt("plan", plan, { after: at("2026-06-15T06:00:00Z"), leadMinutes: 0 }), at("2026-06-15T12:00:00Z"));
  assert.equal(nextDueAt("plan", undefined, { after: 0, leadMinutes: 0 }), null);
  assert.equal(nextDueAt("reclamation", { hasRdv: true, rdvDate: "2026-06-15", rdvTime: "08:00", status: "Terminée" }, { after: 0, leadMinutes: 0 }), null);
});
