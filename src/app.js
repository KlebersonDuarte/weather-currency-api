import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";

import { TTLCache } from "./cache.js";
import { createOpenMeteo } from "./providers/openMeteo.js";
import { createFrankfurter } from "./providers/frankfurter.js";
import { weatherRouter } from "./routes/weather.js";
import { currencyRouter } from "./routes/currency.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

// The app is built by a function (not at import time) so tests can create
// as many isolated instances as they need, each with its own config and cache.
export function createApp(config) {
  const app = express();
  const cache = new TTLCache({ maxEntries: config.cacheMaxEntries });

  const weather = createOpenMeteo({
    geocodingUrl: config.geocodingUrl,
    forecastUrl: config.forecastUrl,
    timeoutMs: config.timeoutMs,
  });
  const rates = createFrankfurter({ ratesUrl: config.ratesUrl, timeoutMs: config.timeoutMs });

  app.disable("x-powered-by");
  if (config.trustProxy) app.set("trust proxy", 1);

  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin === "*" ? true : config.corsOrigin.split(",") }));

  if (config.logRequests) {
    app.use((req, res, next) => {
      const start = process.hrtime.bigint();
      res.on("finish", () => {
        const ms = Number(process.hrtime.bigint() - start) / 1e6;
        console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(0)}ms`);
      });
      next();
    });
  }

  // Health and info are never rate limited
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  app.get("/", (req, res) =>
    res.json({
      name: "weather-currency-api",
      endpoints: [
        "GET /api/weather?city=Sao Paulo",
        "GET /api/currency/convert?from=USD&to=BRL&amount=100",
        "GET /api/currency/rates?base=USD&symbols=BRL,EUR",
        "GET /health",
      ],
    }),
  );

  app.use(
    "/api",
    rateLimit({
      windowMs: config.rateLimit.windowMs,
      limit: config.rateLimit.max,
      standardHeaders: "draft-7", // RateLimit-* headers
      legacyHeaders: false,
      handler: (req, res) =>
        res.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many requests, slow down" } }),
    }),
  );

  app.use("/api/weather", weatherRouter({ weather, cache, ttl: config.cacheTtl }));
  app.use("/api/currency", currencyRouter({ rates, cache, ttl: config.cacheTtl }));

  app.use(notFound);
  app.use(errorHandler);

  return { app, cache };
}
