import { UpstreamError } from "./errors.js";

const isTimeout = (err) => err?.name === "TimeoutError" || err?.name === "AbortError";

// GET a JSON document with a hard timeout. Every failure becomes an UpstreamError,
// so the rest of the code never has to know about fetch details.
export async function fetchJson(url, { timeoutMs }) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: "application/json", "user-agent": "weather-currency-api" },
    });

    if (!response.ok) {
      throw new UpstreamError(`upstream answered ${response.status}`, {
        kind: "status",
        status: response.status,
      });
    }

    return await response.json();
  } catch (err) {
    if (err instanceof UpstreamError) throw err;
    if (isTimeout(err)) throw new UpstreamError("upstream timed out", { kind: "timeout" });
    if (err instanceof SyntaxError) throw new UpstreamError("upstream sent invalid JSON", { kind: "invalid-json" });
    throw new UpstreamError(`network error: ${err.cause?.code ?? err.message}`, { kind: "network" });
  }
}
