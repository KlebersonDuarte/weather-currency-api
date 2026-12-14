import { Router } from "express";
import { AppError } from "../errors.js";
import { convertQuery, parse, ratesQuery } from "../middleware/validate.js";

const round = (value, digits) => Number(value.toFixed(digits));

export function currencyRouter({ rates, cache, ttl }) {
  const router = Router();

  const loadRates = (base, symbols) => {
    // Normalized so that "BRL,EUR" and "EUR,BRL" share one cache entry and one provider call.
    const wanted = symbols ? [...new Set(symbols)].sort() : undefined;
    return cache.wrap(`rates:${base}:${wanted?.join(",") ?? "*"}`, ttl.rates * 1000, () =>
      rates.rates({ base, symbols: wanted }),
    );
  };

  router.get("/convert", async (req, res) => {
    const { from, to, amount } = parse(convertQuery, req.query);

    if (from === to) {
      // Still asks the provider (cached) so that an unknown code like ZZZ is rejected.
      const { value, hit } = await loadRates(from);
      res.set("X-Cache", hit ? "HIT" : "MISS");
      return res.json({ from, to, amount, rate: 1, result: amount, date: value.date, source: "frankfurter" });
    }

    const { value, hit } = await loadRates(from, [to]);
    const rate = value.rates[to];
    if (typeof rate !== "number") {
      throw new AppError(404, "CURRENCY_NOT_SUPPORTED", `Currency ${to} is not supported`);
    }

    res.set("X-Cache", hit ? "HIT" : "MISS");
    res.json({ from, to, amount, rate, result: round(amount * rate, 2), date: value.date, source: "frankfurter" });
  });

  router.get("/rates", async (req, res) => {
    const { base, symbols } = parse(ratesQuery, req.query);

    const { value, hit } = await loadRates(base, symbols);

    res.set("X-Cache", hit ? "HIT" : "MISS");
    res.json({ base: value.base, date: value.date, rates: value.rates, source: "frankfurter" });
  });

  return router;
}
