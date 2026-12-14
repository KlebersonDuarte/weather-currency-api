import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestApp } from "./helpers/testApp.js";

let t;
before(async () => (t = await startTestApp()));
after(() => t.close());

test("converts an amount using the provider rate", async () => {
  const res = await t.get("/api/currency/convert?from=USD&to=BRL&amount=100");
  assert.equal(res.status, 200);

  assert.deepEqual(await res.json(), {
    from: "USD",
    to: "BRL",
    amount: 100,
    rate: 5,
    result: 500,
    date: "2026-10-16",
    source: "frankfurter",
  });
});

test("currency codes are case insensitive and the amount defaults to 1", async () => {
  const body = await (await t.get("/api/currency/convert?from=usd&to=brl")).json();
  assert.equal(body.from, "USD");
  assert.equal(body.amount, 1);
  assert.equal(body.result, 5);
});

test("rounds the result to 2 decimals", async () => {
  const body = await (await t.get("/api/currency/convert?from=EUR&to=GBP&amount=3.333")).json();
  assert.equal(body.result, 2.83);
});

test("converting a currency to itself validates the code once, then uses the cache", async () => {
  t.cache.clear();
  const before = t.upstream.stats.rates;

  const first = await t.get("/api/currency/convert?from=USD&to=USD&amount=42");
  const second = await t.get("/api/currency/convert?from=USD&to=USD&amount=7");

  assert.equal((await first.json()).result, 42);
  assert.equal(second.headers.get("x-cache"), "HIT");
  assert.equal(t.upstream.stats.rates, before + 1);
});

test("an unknown currency converted to itself is a 404, not a fake rate of 1", async () => {
  const res = await t.get("/api/currency/convert?from=ZZZ&to=ZZZ&amount=5");
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, "CURRENCY_NOT_SUPPORTED");
});

test("the order of symbols does not create a second cache entry", async () => {
  t.cache.clear();
  t.upstream.stats.rates = 0;

  await t.get("/api/currency/rates?base=USD&symbols=BRL,EUR");
  const second = await t.get("/api/currency/rates?base=USD&symbols=EUR,BRL");

  assert.equal(second.headers.get("x-cache"), "HIT");
  assert.equal(t.upstream.stats.rates, 1);
});

test("rates are cached", async () => {
  t.cache.clear();
  t.upstream.stats.rates = 0;

  const first = await t.get("/api/currency/convert?from=USD&to=GBP");
  const second = await t.get("/api/currency/convert?from=USD&to=GBP&amount=10");

  assert.equal(first.headers.get("x-cache"), "MISS");
  assert.equal(second.headers.get("x-cache"), "HIT");
  assert.equal(t.upstream.stats.rates, 1);
});

test("invalid parameters are a 400", async () => {
  const cases = [
    "/api/currency/convert",
    "/api/currency/convert?from=USD",
    "/api/currency/convert?from=US&to=BRL",
    "/api/currency/convert?from=USD&to=BRL&amount=abc",
    "/api/currency/convert?from=USD&to=BRL&amount=-5",
    "/api/currency/convert?from=USD&to=BRL&amount=0",
  ];

  for (const path of cases) {
    const res = await t.get(path);
    assert.equal(res.status, 400, path);
    assert.equal((await res.json()).error.code, "VALIDATION_ERROR");
  }
});

test("an unsupported currency is a 404 CURRENCY_NOT_SUPPORTED", async () => {
  const res = await t.get("/api/currency/convert?from=ZZZ&to=BRL");
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, "CURRENCY_NOT_SUPPORTED");
});

test("lists rates for a base currency, optionally filtered", async () => {
  const all = await (await t.get("/api/currency/rates?base=USD")).json();
  assert.deepEqual(Object.keys(all.rates).sort(), ["BRL", "EUR", "GBP"]);

  const some = await (await t.get("/api/currency/rates?base=usd&symbols=brl,eur")).json();
  assert.equal(some.base, "USD");
  assert.deepEqual(Object.keys(some.rates).sort(), ["BRL", "EUR"]);
});

test("the base currency defaults to EUR", async () => {
  const body = await (await t.get("/api/currency/rates?symbols=USD")).json();
  assert.equal(body.base, "EUR");
  assert.equal(body.rates.USD, 1.1);
});
