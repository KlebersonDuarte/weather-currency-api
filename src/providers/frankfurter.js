import { fetchJson } from "../httpClient.js";
import { AppError, UpstreamError } from "../errors.js";

// Frankfurter: free exchange-rate API with European Central Bank reference rates.
// Rates are published once per working day. https://frankfurter.dev
export function createFrankfurter({ ratesUrl, timeoutMs }) {
  return {
    // Returns { base, date, rates: { BRL: 5.2, ... } }
    async rates({ base, symbols }) {
      const url = new URL(`${ratesUrl.replace(/\/+$/, "")}/latest`);
      url.searchParams.set("base", base);
      if (symbols?.length) url.searchParams.set("symbols", symbols.join(","));

      let data;
      try {
        data = await fetchJson(url, { timeoutMs });
      } catch (err) {
        // The provider answers 404/422 for a currency it does not know
        if (err instanceof UpstreamError && (err.status === 404 || err.status === 422)) {
          throw new AppError(404, "CURRENCY_NOT_SUPPORTED", "One of the currencies is not supported");
        }
        throw err;
      }

      if (!data || typeof data.rates !== "object" || data.rates === null) {
        throw new UpstreamError("upstream sent an unexpected rates response", { kind: "invalid-json" });
      }

      return { base: data.base ?? base, date: data.date, rates: data.rates };
    },
  };
}
