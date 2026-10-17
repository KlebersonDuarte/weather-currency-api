import { test } from "node:test";
import assert from "node:assert/strict";
import { startTestApp } from "./helpers/testApp.js";

test("health and info endpoints work", async () => {
  const t = await startTestApp();
  try {
    assert.deepEqual(await (await t.get("/health")).json(), { status: "ok" });

    const info = await (await t.get("/")).json();
    assert.equal(info.name, "weather-currency-api");
    assert.ok(info.endpoints.length >= 3);
  } finally {
    await t.close();
  }
});

test("an unknown route answers a JSON 404", async () => {
  const t = await startTestApp();
  try {
    const res = await t.get("/api/nothing");
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error.code, "NOT_FOUND");
  } finally {
    await t.close();
  }
});

test("security headers are set and the framework is not advertised", async () => {
  const t = await startTestApp();
  try {
    const res = await t.get("/health");
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  } finally {
    await t.close();
  }
});

test("rate limiting answers 429 after the limit, but never blocks /health", async () => {
  const t = await startTestApp({ rateLimit: { windowMs: 60_000, max: 3 } });
  try {
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await t.get("/api/weather?city=Sao%20Paulo")).status);

    assert.deepEqual(statuses, [200, 200, 200, 429, 429]);

    const limited = await t.get("/api/weather?city=Sao%20Paulo");
    assert.equal((await limited.json()).error.code, "RATE_LIMITED");

    assert.equal((await t.get("/health")).status, 200);
  } finally {
    await t.close();
  }
});

test("a malformed query never crashes the server", async () => {
  const t = await startTestApp();
  try {
    const res = await t.get("/api/weather?city=a&city=b");
    assert.equal(res.status, 400);
    assert.equal((await t.get("/health")).status, 200);
  } finally {
    await t.close();
  }
});
