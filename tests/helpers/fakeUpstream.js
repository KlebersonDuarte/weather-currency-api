import http from "node:http";

// A tiny fake of Open-Meteo and Frankfurter, so the tests never touch the internet.
// `stats` counts how many times each route was called (used to prove the cache works).
export async function startFakeUpstream() {
  const stats = { geocode: 0, forecast: 0, rates: 0 };
  const behavior = { delayMs: 0 };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://fake");
    const send = (status, payload) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(payload));
    };

    if (behavior.delayMs) await new Promise((resolve) => setTimeout(resolve, behavior.delayMs));

    if (url.pathname === "/geo/v1/search") {
      stats.geocode++;
      const name = (url.searchParams.get("name") ?? "").toLowerCase();

      if (name === "brokenville") return send(500, { error: true });
      if (name === "garbage") return res.writeHead(200).end("<html>not json</html>");
      if (name === "sao paulo") {
        return send(200, {
          results: [
            {
              name: "São Paulo",
              latitude: -23.5475,
              longitude: -46.63611,
              country: "Brazil",
              country_code: "BR",
              timezone: "America/Sao_Paulo",
            },
          ],
        });
      }
      return send(200, { generationtime_ms: 0.4 }); // no "results" field = no match
    }

    if (url.pathname === "/forecast/v1/forecast") {
      stats.forecast++;
      return send(200, {
        current: {
          time: "2026-10-16T14:00",
          temperature_2m: 24.5,
          apparent_temperature: 25.1,
          relative_humidity_2m: 60,
          weather_code: 2,
          wind_speed_10m: 12.3,
        },
      });
    }

    if (url.pathname === "/fx/v1/latest") {
      stats.rates++;
      const base = url.searchParams.get("base") ?? "EUR";
      const table = { USD: { BRL: 5, EUR: 0.9, GBP: 0.8 }, EUR: { USD: 1.1, BRL: 5.5, GBP: 0.85 } };
      if (!table[base]) return send(404, { message: "not found" });

      const wanted = url.searchParams.get("symbols")?.split(",");
      const rates = Object.fromEntries(Object.entries(table[base]).filter(([code]) => !wanted || wanted.includes(code)));
      if (wanted && Object.keys(rates).length === 0) return send(404, { message: "not found" });

      return send(200, { amount: 1, base, date: "2026-10-16", rates });
    }

    send(404, { message: "not found" });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  return {
    url: `http://127.0.0.1:${port}`,
    stats,
    behavior,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
