const test = require("node:test");
const assert = require("node:assert/strict");
const { buildTransferNotifications } = require("./reclamationTransfers");

test("transfer notifications target only newly assigned teams and are retry-safe", () => {
  const input = {
    before: { projectCode: "SITE", teamId: "a", targetTeamIds: ["a", "c"] },
    after: { projectCode: "SITE", teamId: "c", targetTeamIds: ["c", "b"], apartment: "42" },
    eventId: "event-1", eventTime: "2026-01-01T10:00:00Z", reclamationId: "claim",
  };
  const result = buildTransferNotifications(input);
  assert.equal(result.length, 1);
  assert.equal(result[0].data.teamId, "b");
  assert.deepEqual(buildTransferNotifications(input), result);
  assert.notEqual(buildTransferNotifications({ ...input, eventId: "event-2" })[0].id, result[0].id);
  assert.deepEqual(buildTransferNotifications({ ...input, after: input.before }), []);
  assert.deepEqual(buildTransferNotifications({ ...input, after: { ...input.after, projectCode: "OTHER" } }), []);
});
