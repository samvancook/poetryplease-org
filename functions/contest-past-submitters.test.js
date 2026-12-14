import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { buildContestNotificationAudience, cleanImportRows, decryptPayload, encryptPayload, pastSubmitterDocId } from "./contest-past-submitters.js";

test("payload round-trips and fails with the wrong key", () => {
  const key = randomBytes(32).toString("hex");
  const rows = [["a@x.com", "recent", "2024 Short Form"], ["b@y.org", "older", "2019 Short Form"]];
  const payload = encryptPayload(rows, key);
  assert.doesNotMatch(payload, /x\.com/);
  assert.deepEqual(decryptPayload(payload, key), rows);
  assert.throws(() => decryptPayload(payload, randomBytes(32).toString("hex")));
});

test("import rows are cleaned and deduped", () => {
  const { rows, rejected } = cleanImportRows([[" A@X.com ", "recent", "2024"], ["a@x.com", "older", "2019"],
    ["nope", "older", ""], ["c@x.com", "subscribed", ""]]);
  assert.deepEqual(rows, [{ email: "a@x.com", group: "recent", latestContest: "2024" }]);
  assert.deepEqual(rejected, { invalid: 1, duplicate: 1, badGroup: 1 });
});

test("doc id matches the notification-preference hash", () => {
  assert.equal(pastSubmitterDocId(" A@X.com"), pastSubmitterDocId("a@x.com"));
  assert.equal(pastSubmitterDocId("a@x.com").length, 40);
});

test("audience adds past submitters once and keeps opt-outs and entrants out", () => {
  const entrants = [
    { email: "a@x.com", firstName: "Ann", submissionProgramId: "nov" },
    { email: "e@x.com", firstName: "Eve", submissionProgramId: "dec" },
  ];
  const past = [{ email: "A@x.com" }, { email: "p@x.com" }, { email: "q@x.com" }, { email: "e@x.com" }];
  const a = buildContestNotificationAudience("dec", entrants, ["q@x.com"], past);
  assert.deepEqual(a.recipients, [{ email: "a@x.com", firstName: "Ann" }, { email: "p@x.com", firstName: "there" }]);
  assert.equal(a.priorSubmitterCount, 4);
  assert.equal(a.pastSubmitterCount, 3);
  assert.equal(a.optedOutCount, 1);
  assert.equal(a.alreadyEnteredCount, 1);
});

test("public-key chunks round-trip with the stored private key", async () => {
  const m = await import("./contest-past-submitters.js");
  const pair = m.makeImportKeyPair();
  const rows = [["a@x.com", "recent", "2024"]];
  const chunk = m.encryptPayloadForPublicKey(rows, pair.publicKey);
  assert.equal(chunk.split(".").length, 4);
  assert.deepEqual(m.decryptPayloadWithPrivateKey(chunk, pair.privateKey), rows);
  assert.throws(() => m.decryptPayloadWithPrivateKey(chunk, m.makeImportKeyPair().privateKey));
});
