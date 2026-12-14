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
  assert.deepEqual(a.recipients, [{ email: "a@x.com", firstName: "Ann", entryYear: 0 }, { email: "p@x.com", firstName: "there", entryYear: 0 }]);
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

test("entry years and batch selection", async () => {
  const m = await import("./contest-past-submitters.js");
  assert.equal(m.entryYearOf("2025-02 Valentine"), 2025);
  assert.equal(m.entryYearOf("2018-11 Short Form #2"), 2018);
  assert.equal(m.entryYearOf("2026-11-06T18:18:28.847Z"), 2026);
  assert.equal(m.entryYearOf({ _seconds: Date.parse("2026-10-01T00:00:00Z") / 1000 }), 2026);
  const a = m.buildContestNotificationAudience("dec",
    [{ email: "pp@x.com", submissionProgramId: "nov", createdAt: "2026-11-01T00:00:00Z" }], [],
    [{ email: "old@x.com", latestContest: "2019 Short Form" }, { email: "mid@x.com", latestContest: "2021 Short Form" },
     { email: "new@x.com", latestContest: "2025-04 NPM" }]);
  const all = a.recipients;
  assert.equal(m.selectScheduleBatch(all, {}), all);
  assert.deepEqual(m.selectScheduleBatch(all, { minEntryYear: 2020 }).map((r) => r.email), ["pp@x.com", "new@x.com", "mid@x.com"]);
  assert.deepEqual(m.selectScheduleBatch(all, { maxRecipients: 2 }).map((r) => r.email), ["pp@x.com", "new@x.com"]);
  assert.deepEqual(m.selectScheduleBatch(all, { waveKey: "w" }, new Set(["pp@x.com", "new@x.com"])).map((r) => r.email),
    ["mid@x.com", "old@x.com"]);
});
