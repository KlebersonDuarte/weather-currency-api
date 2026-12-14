import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestApp } from "./helpers/testApp.js";

let t;
before(async () => (t = await startTestApp()));
after(() => t.close());

test("returns the simplified weather for a city", async () => {
  const res = await t.get("/api/weather?city=Sao%20Paulo");
  assert.equal(res.status, 200);

  const body = await res.json();
  assert.equal(body.city, "São Paulo");
  assert.equal(body.country, "Brazil");
  assert.equal(body.temperatureC, 24.5);
  assert.equal(body.humidityPercent, 60);
  assert.deepEqual(body.condition, { code: 2, description: "Partly cloudy" });
  assert.equal(body.source, "open-meteo");
});

test("the second request for the same city comes from the cache", async () => {
  t.cache.clear();
  t.upstream.stats.geocode = 0;
  t.upstream.stats.forecast = 0;

  const first = await t.get("/api/weather?city=Sao%20Paulo");
  assert.equal(first.headers.get("x-cache"), "MISS");

  const second = await t.get("/api/weather?city=sao%20paulo");
  assert.equal(second.headers.get("x-cache"), "HIT");

  assert.equal(t.upstream.stats.geocode, 1);
  assert.equal(t.upstream.stats.forecast, 1);
});

test("an unknown city is a 404 CITY_NOT_FOUND", async () => {
  const res = await t.get("/api/weather?city=Nowhereland");
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, "CITY_NOT_FOUND");
});

test("a missing or too short city is a 400 with details", async () => {
  for (const query of ["", "?city=", "?city=a"]) {
    const res = await t.get(`/api/weather${query}`);
    assert.equal(res.status, 400, query);

    const body = await res.json();
    assert.equal(body.error.code, "VALIDATION_ERROR");
    assert.equal(body.error.details[0].field, "city");
  }
});

test("a provider error becomes 502 UPSTREAM_ERROR", async () => {
  const res = await t.get("/api/weather?city=Brokenville");
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error.code, "UPSTREAM_ERROR");
});

test("an invalid provider answer becomes 502 UPSTREAM_ERROR", async () => {
  const res = await t.get("/api/weather?city=garbage");
  assert.equal(res.status, 502);
});

test("a slow provider becomes 504 UPSTREAM_TIMEOUT", async () => {
  const slow = await startTestApp({ timeoutMs: 100 });
  slow.upstream.behavior.delayMs = 400;

  try {
    const res = await slow.get("/api/weather?city=Sao%20Paulo");
    assert.equal(res.status, 504);
    assert.equal((await res.json()).error.code, "UPSTREAM_TIMEOUT");
  } finally {
    await slow.close();
  }
});

test("an unknown city is cached briefly, so a repeated typo does not call the provider again", async () => {
  t.cache.clear();
  const before = t.upstream.stats.geocode;

  await t.get("/api/weather?city=Nowhereland");
  const second = await t.get("/api/weather?city=Nowhereland");

  assert.equal(second.status, 404);
  assert.equal(t.upstream.stats.geocode, before + 1);
});
