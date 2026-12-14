import { Router } from "express";
import { AppError } from "../errors.js";
import { parse, weatherQuery } from "../middleware/validate.js";
import { describeWeatherCode } from "../weatherCodes.js";

const NOT_FOUND_TTL_SECONDS = 300;

export function weatherRouter({ weather, cache, ttl }) {
  const router = Router();

  router.get("/", async (req, res) => {
    const { city } = parse(weatherQuery, req.query);

    // A city that does not exist is cached briefly (null) so repeated typos do not hit the provider;
    // provider errors are never cached because they reject instead of resolving.
    const geo = await cache.wrap(
      `geo:${city.toLowerCase()}`,
      (found) => (found ? ttl.geocode : NOT_FOUND_TTL_SECONDS) * 1000,
      async () => (await weather.geocode(city)) ?? null,
    );
    if (geo.value === null) throw new AppError(404, "CITY_NOT_FOUND", `City "${city}" was not found`);

    const current = await cache.wrap(
      `weather:${geo.value.latitude},${geo.value.longitude}`,
      ttl.weather * 1000,
      () => weather.current(geo.value),
    );

    res.set("X-Cache", geo.hit && current.hit ? "HIT" : "MISS");
    res.json({
      city: geo.value.name,
      country: geo.value.country,
      countryCode: geo.value.countryCode,
      latitude: geo.value.latitude,
      longitude: geo.value.longitude,
      temperatureC: current.value.temperatureC,
      apparentTemperatureC: current.value.apparentTemperatureC,
      humidityPercent: current.value.humidityPercent,
      windSpeedKmh: current.value.windSpeedKmh,
      condition: {
        code: current.value.weatherCode,
        description: describeWeatherCode(current.value.weatherCode),
      },
      observedAt: current.value.observedAt,
      source: "open-meteo",
    });
  });

  return router;
}
