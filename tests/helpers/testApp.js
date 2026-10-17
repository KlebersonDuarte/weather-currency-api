import { createApp } from "../../src/app.js";
import { startFakeUpstream } from "./fakeUpstream.js";

// Starts the fake upstream and the real app (on random ports) and returns helpers.
export async function startTestApp(overrides = {}) {
  const upstream = await startFakeUpstream();

  const config = {
    corsOrigin: "*",
    trustProxy: false,
    logRequests: false,
    geocodingUrl: `${upstream.url}/geo/v1/search`,
    forecastUrl: `${upstream.url}/forecast/v1/forecast`,
    ratesUrl: `${upstream.url}/fx/v1`,
    timeoutMs: 1000,
    cacheTtl: { geocode: 3600, weather: 600, rates: 3600 },
    cacheMaxEntries: 100,
    rateLimit: { windowMs: 60_000, max: 1000 },
    ...overrides,
  };

  const { app, cache } = createApp(config);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  return {
    base,
    upstream,
    cache,
    get: (path) => fetch(`${base}${path}`),
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await upstream.close();
    },
  };
}
