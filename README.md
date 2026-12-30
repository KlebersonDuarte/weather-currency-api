# Weather & Currency API

[![CI](https://github.com/KlebersonDuarte/weather-currency-api/actions/workflows/ci.yml/badge.svg)](https://github.com/KlebersonDuarte/weather-currency-api/actions/workflows/ci.yml)

An **aggregator API** built with **Node.js and Express**. It sits in front of two free public APIs and gives your frontend one clean, fast, safe interface:

- **Weather** by city name ([Open-Meteo](https://open-meteo.com), no key needed)
- **Currency conversion and rates** ([Frankfurter](https://frankfurter.dev), European Central Bank reference rates, no key needed)

Why put an API in the middle instead of calling the providers from the browser? Because here you can **cache** answers (faster and kinder to the providers), **limit abuse**, **validate input**, **hide provider details**, **simplify the response**, and turn provider failures into clear, consistent errors.

## Endpoints

| Method | Route                                                  | Description                                    |
| ------ | ------------------------------------------------------ | ---------------------------------------------- |
| GET    | `/api/weather?city=Sao Paulo`                          | Current weather for a city                     |
| GET    | `/api/currency/convert?from=USD&to=BRL&amount=100`     | Converts an amount (`amount` defaults to `1`)  |
| GET    | `/api/currency/rates?base=USD&symbols=BRL,EUR`         | Rates for a base currency (default `EUR`)      |
| GET    | `/health`                                              | Liveness check                                 |
| GET    | `/`                                                    | Lists the endpoints                            |

### Weather

```bash
curl "http://localhost:3002/api/weather?city=Sao%20Paulo"
```

```json
{
  "city": "São Paulo",
  "country": "Brazil",
  "countryCode": "BR",
  "latitude": -23.5475,
  "longitude": -46.63611,
  "temperatureC": 24.5,
  "apparentTemperatureC": 25.1,
  "humidityPercent": 60,
  "windSpeedKmh": 12.3,
  "condition": { "code": 2, "description": "Partly cloudy" },
  "observedAt": "2026-10-16T14:00",
  "source": "open-meteo"
}
```

### Currency

```bash
curl "http://localhost:3002/api/currency/convert?from=USD&to=BRL&amount=100"
```

```json
{ "from": "USD", "to": "BRL", "amount": 100, "rate": 5.2, "result": 520, "date": "2026-10-16", "source": "frankfurter" }
```

(The numbers above are examples. Rates are daily reference rates, not real-time quotes.)

### Response headers

| Header                | Meaning                                                      |
| --------------------- | ------------------------------------------------------------ |
| `X-Cache`             | `HIT` if the answer came from memory, `MISS` if it was fetched from the provider |
| `RateLimit-*`         | Remaining requests and reset time (standard draft-7 headers) |

### Errors

Every error has the same shape: `{ "error": { "code": "...", "message": "...", "details": [...] } }`.

| Status | `code`                   | When                                                         |
| ------ | ------------------------ | ------------------------------------------------------------ |
| 400    | `VALIDATION_ERROR`       | Missing or invalid parameters (`details` says which field)   |
| 404    | `CITY_NOT_FOUND`         | The provider does not know the city                          |
| 404    | `CURRENCY_NOT_SUPPORTED` | The provider does not know a currency                        |
| 404    | `NOT_FOUND`              | Unknown route                                                |
| 429    | `RATE_LIMITED`           | Too many requests from the same IP                           |
| 502    | `UPSTREAM_ERROR`         | The provider is down or sent something unexpected            |
| 504    | `UPSTREAM_TIMEOUT`       | The provider took longer than `REQUEST_TIMEOUT_MS`           |
| 500    | `INTERNAL_ERROR`         | A bug on our side (details only go to the server log)        |

## Running

```bash
npm install
npm run dev          # restarts on every change (node --watch)
# or
npm start
```

Open <http://localhost:3002>. Needs Node.js 22+. No database, no API keys.

With Docker:

```bash
docker compose up --build      # http://localhost:3002
```

## Configuration

Everything is optional: the defaults work without any file. Copy `.env.example` to `.env` to change a value; Docker Compose passes that file to the container too (`PORT` is fixed at 3002 there). The `.env` file is read with Node's built-in `process.loadEnvFile`, and real environment variables always win.

| Variable                                   | Default      | Description                                         |
| ------------------------------------------ | ------------ | --------------------------------------------------- |
| `PORT`                                     | `3002`       | Port                                                |
| `CORS_ORIGIN`                              | `*`          | Allowed browser origins (comma separated)           |
| `TRUST_PROXY`                              | `false`      | `true` behind a reverse proxy (real client IP for rate limiting) |
| `LOG_REQUESTS`                             | `true`       | One log line per request                            |
| `OPEN_METEO_GEOCODING_URL` / `OPEN_METEO_FORECAST_URL` / `FRANKFURTER_URL` | public URLs | Where the providers live (point them at a mirror or a fake) |
| `REQUEST_TIMEOUT_MS`                       | `5000`       | Maximum wait for a provider                         |
| `CACHE_TTL_GEOCODE_SECONDS`                | `86400`      | City → coordinates (changes almost never)           |
| `CACHE_TTL_WEATHER_SECONDS`                | `600`        | Current weather                                     |
| `CACHE_TTL_RATES_SECONDS`                  | `3600`       | Exchange rates (published once per working day)     |
| `CACHE_MAX_ENTRIES`                        | `500`        | Memory limit of the cache                           |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX`  | `60000` / `60` | Requests allowed per IP per window on `/api`      |

## How it works

```text
request ─► helmet + CORS ─► request log ─► rate limit (/api) ─► route
                                                                  │ validate (zod)
                                                                  ▼
                                                      TTLCache.wrap(key, ttl, loader)
                                                         │ hit ──────────────► answer
                                                         │ miss
                                                         ▼
                                              provider ─► fetchJson (timeout)
                                                         │ success: store, answer
                                                         └ failure: UpstreamError ─► 502 / 504
```

```text
src/
├── server.js            # starts the server and shuts down gracefully
├── app.js               # builds the app (a function, so tests can make many isolated copies)
├── config.js            # reads and validates environment variables
├── cache.js             # TTL cache with a size limit and request coalescing
├── httpClient.js        # fetchJson: timeout + every failure becomes an UpstreamError
├── errors.js            # AppError (our answer) and UpstreamError (their problem)
├── weatherCodes.js      # WMO weather code -> text
├── providers/           # one file per third-party API (the only code that knows their URLs/formats)
├── routes/              # weather.js, currency.js
└── middleware/          # validate.js (zod schemas), errorHandler.js
tests/                   # integration tests + a fake of the providers
```

### Design decisions

- **Providers are isolated.** Only `providers/` knows how Open-Meteo and Frankfurter look. Swapping a provider means changing one file; the routes and the public response do not change.
- **Two-level cache.** The city → coordinates answer is cached for a day, the weather for 10 minutes. Asking for "Sao Paulo" and "sao paulo" hits the same entry.
- **Request coalescing.** If 50 requests ask for the same missing key at once, only one call goes to the provider, and all 50 get its answer. Failures are not cached.
- **Timeouts everywhere.** A slow provider must never hang the API: every call has a hard limit and becomes a `504`.
- **Honest error codes.** The client did something wrong → `4xx`. The provider is the problem → `502`/`504`. We never return `500` for a provider failure.
- **Validation at the edge.** Query strings are validated and normalized (`usd` → `USD`) before any work happens.
- **No `.env` library, no HTTP library.** Node 22 already has `fetch`, `AbortSignal.timeout`, `process.loadEnvFile` and a test runner.

## Libraries

| Library                                                         | Why                                                                  |
| --------------------------------------------------------------- | -------------------------------------------------------------------- |
| [express](https://expressjs.com) 5                              | Routing and middleware (v5 forwards async errors to the error handler by itself) |
| [zod](https://zod.dev) 4                                        | Query validation and normalization with clear messages               |
| [helmet](https://helmetjs.github.io)                            | Safe default HTTP security headers                                   |
| [cors](https://github.com/expressjs/cors)                       | Controls which browser origins may call the API                      |
| [express-rate-limit](https://github.com/express-rate-limit/express-rate-limit) | Per-IP request limit                                  |
| eslint (dev)                                                    | Linting                                                              |

Built-in Node.js features used: `fetch`, `AbortSignal.timeout`, `node:test`, `process.loadEnvFile`.

## Tests

```bash
npm test
npm run lint
```

26 tests: unit tests for the cache, plus integration tests that start the **real app** and a **fake of the two providers** (a small HTTP server inside the test), so they never touch the internet and can reproduce situations that are hard to get from the real services: a provider returning `500`, invalid JSON, taking too long, or an unknown city. They prove, among other things, that the second request is served from the cache with no provider call, and that rate limiting answers `429`.

## Security

A `security` workflow runs a layered scan on every push and pull request,
separate from CI:

- **Gitleaks** — secret scanning.
- **Semgrep** (`p/owasp-top-ten`) — static analysis.
- **Trivy** — dependency (SCA), Dockerfile misconfiguration, and container image
  scanning, blocking on fixable HIGH/CRITICAL issues.
- **OWASP ZAP** baseline — passive dynamic scan against the running container.

Actions are pinned by commit SHA and scanner images by digest. The runtime image
is hardened: OS packages are patched, the base image is pinned by digest, and
`npm` is removed after install, since the service only needs `node` at runtime.

## Limitations and next steps

- The cache lives in memory, so it is per instance and cleared on restart. With several instances you would move it to Redis (the `TTLCache` interface is small on purpose).
- Weather is limited to the current conditions of the first geocoding match; a `country` filter or a forecast endpoint would be natural additions.
- Exchange rates are end-of-day reference rates published on working days, not live market prices.
