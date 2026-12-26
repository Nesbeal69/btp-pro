const assert = require("node:assert/strict");
const test = require("node:test");
const { deliver, pastRetryWindow } = require("./pushDelivery");
const { runSteps } = require("./runSteps");

const record = token => ({ token, deleted: false, reference: { async delete() { record.deleted.push(token); } } });
const ok = { success: true };
const failure = code => ({ success: false, error: Object.assign(new Error(code), { code }) });
const messaging = (...answers) => ({
  calls: [],
  async sendEachForMulticast(message) {
    this.calls.push(message.tokens);
    const answer = answers.shift();
    if (answer instanceof Error) throw answer;
    return { responses: answer };
  },
});
test.beforeEach(() => { record.deleted = []; });

test("panne totale : l'erreur remonte, l'envoi sera relancé", async () => {
  await assert.rejects(deliver(messaging(new Error("réseau")), [record("a")], {}), /réseau/);
  await assert.rejects(deliver(messaging([failure("messaging/server-unavailable")]), [record("a")], {}), /unavailable/);
});

test("un appareil servi : jamais relancé, pas de doublon", async () => {
  assert.deepEqual(await deliver(messaging([ok, failure("messaging/server-unavailable")]), [record("a"), record("b")], {}), { sent: 1, failed: 1 });
  const many = Array.from({ length: 501 }, (_, index) => record(`t${index}`));
  const fcm = messaging(many.slice(0, 500).map(() => ok), new Error("réseau"));
  assert.deepEqual(await deliver(fcm, many, {}), { sent: 500, failed: 1 });
  assert.deepEqual(fcm.calls.map(tokens => tokens.length), [500, 1]);
});

test("appareil disparu : oublié sans relance, même si le ménage échoue", async () => {
  const warned = [];
  const broken = { token: "x", reference: { delete: async () => { throw new Error("refus"); } } };
  const gone = failure("messaging/registration-token-not-registered");
  assert.deepEqual(await deliver(messaging([gone, gone]), [record("a"), broken], {}, { onWarn: text => warned.push(text) }), { sent: 0, failed: 2 });
  assert.deepEqual(record.deleted, ["a"]);
  assert.equal(warned.length, 1);
});

test("relance abandonnée après une demi-heure", () => {
  const now = new Date("2026-12-26T10:00:00Z");
  assert.equal(pastRetryWindow("2026-12-26T09:45:00Z", now), false);
  assert.equal(pastRetryWindow("2026-12-26T09:29:00Z", now), true);
  assert.equal(pastRetryWindow(undefined, now), false);
});

test("P3-11 : une étape en échec n'arrête pas la suivante, et l'échec reste signalé", async () => {
  const done = [];
  const steps = [["grâce", async () => { throw new Error("panne"); }], ["chantiers", async () => { done.push("chantiers"); }]];
  await assert.rejects(runSteps(steps, { onError: name => done.push(`échec ${name}`) }), /grâce/);
  assert.deepEqual(done, ["échec grâce", "chantiers"]);
  await runSteps(steps.slice(1));
});
