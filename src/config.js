import { existsSync } from "node:fs";

// Loads .env without any dependency (real environment variables always win)
if (existsSync(".env")) process.loadEnvFile(".env");

function integer(name, fallback, { min = 0 } = {}) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;

  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be an integer >= ${min} (got "${raw}")`);
  }
  return value;
}

function text(name, fallback) {
  const raw = process.env[name];
  return raw === undefined || raw === "" ? fallback : raw;
}

export function loadConfig() {
  return {
    port: integer("PORT", 3002, { min: 0 }),
    corsOrigin: text("CORS_ORIGIN", "*"),
    trustProxy: text("TRUST_PROXY", "false") === "true",
    logRequests: text("LOG_REQUESTS", "true") !== "false",

    // Third-party APIs (free, no key). Change them to point at a mirror or a fake in tests.
    geocodingUrl: text("OPEN_METEO_GEOCODING_URL", "https://geocoding-api.open-meteo.com/v1/search"),
    forecastUrl: text("OPEN_METEO_FORECAST_URL", "https://api.open-meteo.com/v1/forecast"),
    ratesUrl: text("FRANKFURTER_URL", "https://api.frankfurter.dev/v1"),
    timeoutMs: integer("REQUEST_TIMEOUT_MS", 5000, { min: 1 }),

    // How long each kind of answer is kept in memory (seconds)
    cacheTtl: {
      geocode: integer("CACHE_TTL_GEOCODE_SECONDS", 86400),
      weather: integer("CACHE_TTL_WEATHER_SECONDS", 600),
      rates: integer("CACHE_TTL_RATES_SECONDS", 3600),
    },
    cacheMaxEntries: integer("CACHE_MAX_ENTRIES", 500, { min: 1 }),

    rateLimit: {
      windowMs: integer("RATE_LIMIT_WINDOW_MS", 60_000, { min: 1 }),
      max: integer("RATE_LIMIT_MAX", 60, { min: 1 }),
    },
  };
}
