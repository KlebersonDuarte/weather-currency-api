import { AppError, UpstreamError } from "../errors.js";

const body = (code, message, details) => ({ error: { code, message, ...(details ? { details } : {}) } });

export function notFound(req, res) {
  res.status(404).json(body("NOT_FOUND", `Route ${req.method} ${req.path} not found`));
}

// Express recognizes an error handler by its 4 parameters
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return res.status(err.status).json(body(err.code, err.message, err.details));
  }

  if (err instanceof UpstreamError) {
    // We are fine, the third-party API is not: 504 for slow, 502 for broken
    return err.kind === "timeout"
      ? res.status(504).json(body("UPSTREAM_TIMEOUT", "The data provider took too long to answer"))
      : res.status(502).json(body("UPSTREAM_ERROR", "The data provider is unavailable or sent an invalid answer"));
  }

  console.error("Unexpected error:", err);
  return res.status(500).json(body("INTERNAL_ERROR", "Something went wrong"));
}
