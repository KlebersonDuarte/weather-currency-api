import { test } from "node:test";
import assert from "node:assert/strict";
import { TTLCache } from "../src/cache.js";

test("returns a stored value until it expires", () => {
  let now = 1000;
  const cache = new TTLCache({ now: () => now });

  cache.set("a", "value", 500);
  assert.equal(cache.get("a"), "value");

  now += 499;
  assert.equal(cache.get("a"), "value");

  now += 1;
  assert.equal(cache.get("a"), undefined);
  assert.equal(cache.size, 0, "expired entries are removed");
});

test("drops the oldest entry when the size limit is reached", () => {
  const cache = new TTLCache({ maxEntries: 2 });

  cache.set("a", 1, 1000);
  cache.set("b", 2, 1000);
  cache.set("c", 3, 1000);

  assert.equal(cache.get("a"), undefined);
  assert.equal(cache.get("b"), 2);
  assert.equal(cache.get("c"), 3);
});

test("wrap loads once and then answers from the cache", async () => {
  const cache = new TTLCache();
  let calls = 0;
  const loader = async () => ++calls;

  assert.deepEqual(await cache.wrap("k", 1000, loader), { value: 1, hit: false });
  assert.deepEqual(await cache.wrap("k", 1000, loader), { value: 1, hit: true });
  assert.equal(calls, 1);
});

test("wrap coalesces simultaneous requests into one load", async () => {
  const cache = new TTLCache();
  let calls = 0;
  const loader = async () => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return "done";
  };

  const results = await Promise.all(Array.from({ length: 10 }, () => cache.wrap("k", 1000, loader)));

  assert.equal(calls, 1);
  assert.ok(results.every((r) => r.value === "done"));
});

test("wrap does not cache failures", async () => {
  const cache = new TTLCache();
  let calls = 0;
  const loader = async () => {
    calls++;
    if (calls === 1) throw new Error("boom");
    return "ok";
  };

  await assert.rejects(cache.wrap("k", 1000, loader), /boom/);
  assert.deepEqual(await cache.wrap("k", 1000, loader), { value: "ok", hit: false });
});
