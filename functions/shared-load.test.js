import test from "node:test";
import assert from "node:assert/strict";
import { createSharedLoad, createInFlightShare } from "./shared-load.js";

test("callers asking for the same key at once share one load", async () => {
  const shared = createSharedLoad();
  let loads = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const load = async () => { loads += 1; await gate; return { big: true }; };
  const calls = [shared.get("a", load), shared.get("a", load), shared.get("a", load)];
  release();
  const values = await Promise.all(calls);
  assert.equal(loads, 1);
  assert.ok(values.every((value) => value === values[0]));
  assert.equal(await shared.get("a", load), values[0]);
  assert.equal(loads, 1);
});

test("a new key replaces the loaded value; clear forgets it", async () => {
  const shared = createSharedLoad();
  let loads = 0;
  const load = async () => ({ n: ++loads });
  assert.equal((await shared.get("a", load)).n, 1);
  assert.equal((await shared.get("b", load)).n, 2);
  assert.equal((await shared.get("a", load)).n, 3);
  shared.clear();
  assert.equal((await shared.get("a", load)).n, 4);
});

test("a value older than maxAgeMs is loaded again", async () => {
  let clock = 0;
  const shared = createSharedLoad({ maxAgeMs: 100, now: () => clock });
  let loads = 0;
  const load = async () => ++loads;
  await shared.get("a", load);
  clock = 99;
  assert.equal(await shared.get("a", load), 1);
  clock = 100;
  assert.equal(await shared.get("a", load), 2);
});

test("a failed load is not kept, so the next caller tries again", async () => {
  const shared = createSharedLoad();
  await assert.rejects(shared.get("a", async () => { throw new Error("down"); }), /down/);
  assert.equal(await shared.get("a", async () => "ok"), "ok");
});

test("identical requests share running work, and nothing is kept afterwards", async () => {
  const share = createInFlightShare();
  let runs = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const work = async () => { runs += 1; await gate; return { runs }; };
  const first = share("q", work);
  const second = share("q", work);
  const other = share("other", work);
  release();
  assert.equal(await first, await second);
  await other;
  assert.equal(runs, 2);
  await share("q", work);
  assert.equal(runs, 3);
});
