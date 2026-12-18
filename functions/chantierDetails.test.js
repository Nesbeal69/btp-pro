const assert = require("node:assert/strict");
const test = require("node:test");
const { PROJECT_TYPES, isValidDate, parseChantierDetails, parseFirstTeam } = require("./chantierDetails");

test("only the name is required; spaces are normalised", () => {
  const { values, errors } = parseChantierDetails({ name: "  Résidence   Les Oliviers " });
  assert.deepEqual(errors, []);
  assert.equal(values.name, "Résidence Les Oliviers");
  assert.equal(values.city, "");
  assert.deepEqual(parseChantierDetails({}).errors, ["name:required"]);
});

test("lengths, project type and dates are validated", () => {
  const { errors } = parseChantierDetails({
    name: "x".repeat(121), city: "y".repeat(81), reference: "r".repeat(61),
    projectType: "piscine", plannedStartDate: "2026-02-30", plannedEndDate: "demain",
  });
  assert.deepEqual(errors.sort(), [
    "city:tooLong", "name:tooLong", "plannedEndDate:invalid", "plannedStartDate:invalid", "projectType:invalid", "reference:tooLong",
  ]);
  assert.ok(PROJECT_TYPES.includes("renovation"));
  assert.equal(isValidDate("2027-01-31"), true);
  assert.equal(isValidDate("1999-01-01"), false);
});

test("the estimated end cannot precede the start", () => {
  assert.deepEqual(parseChantierDetails({ name: "A", plannedStartDate: "2027-03-10", plannedEndDate: "2027-03-01" }).errors,
    ["plannedEndDate:beforeStart"]);
  assert.deepEqual(parseChantierDetails({ name: "A", plannedStartDate: "2027-03-10", plannedEndDate: "2027-03-10" }).errors, []);
  assert.deepEqual(parseChantierDetails({ name: "A", plannedEndDate: "2027-03-10" }).errors, []);
});

test("first team is optional and needs a name when present", () => {
  assert.equal(parseFirstTeam(undefined), null);
  assert.equal(parseFirstTeam(null), null);
  assert.deepEqual(parseFirstTeam({ name: "", specialty: "" }).errors, ["teamName:required"]);
  assert.deepEqual(parseFirstTeam({ name: " Équipe 1 ", specialty: "Plomberie" }), {
    values: { name: "Équipe 1", specialty: "Plomberie" }, errors: [],
  });
});
