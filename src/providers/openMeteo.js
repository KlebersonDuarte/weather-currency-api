import { fetchJson } from "../httpClient.js";
import { UpstreamError } from "../errors.js";

// Open-Meteo: free weather API, no key needed. https://open-meteo.com
export function createOpenMeteo({ geocodingUrl, forecastUrl, timeoutMs }) {
  return {
    // City name -> coordinates (or null when nothing matches)
    async geocode(city) {
      const url = new URL(geocodingUrl);
      url.searchParams.set("name", city);
      url.searchParams.set("count", "1");
      url.searchParams.set("language", "en");
      url.searchParams.set("format", "json");

      const data = await fetchJson(url, { timeoutMs });
      const first = data?.results?.[0]; // the field is missing when nothing matches
      if (!first) return null;

      return {
        name: first.name,
        country: first.country ?? null,
        countryCode: first.country_code ?? null,
        latitude: first.latitude,
        longitude: first.longitude,
        timezone: first.timezone ?? null,
      };
    },

    // Coordinates -> current conditions (Celsius, km/h)
    async current({ latitude, longitude }) {
      const url = new URL(forecastUrl);
      url.searchParams.set("latitude", String(latitude));
      url.searchParams.set("longitude", String(longitude));
      url.searchParams.set(
        "current",
        "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
      );
      url.searchParams.set("timezone", "auto");

      const data = await fetchJson(url, { timeoutMs });
      const current = data?.current;
      if (!current || typeof current.temperature_2m !== "number") {
        throw new UpstreamError("upstream sent an unexpected weather response", { kind: "invalid-json" });
      }

      return {
        temperatureC: current.temperature_2m,
        apparentTemperatureC: current.apparent_temperature ?? null,
        humidityPercent: current.relative_humidity_2m ?? null,
        windSpeedKmh: current.wind_speed_10m ?? null,
        weatherCode: current.weather_code,
        observedAt: current.time,
      };
    },
  };
}
