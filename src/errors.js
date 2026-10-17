// An error the API raises on purpose, already carrying its HTTP answer
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Something went wrong while talking to a third-party API
// kind: "timeout" | "network" | "status" | "invalid-json"
export class UpstreamError extends Error {
  constructor(message, { kind, status } = {}) {
    super(message);
    this.name = "UpstreamError";
    this.kind = kind;
    this.status = status;
  }
}
