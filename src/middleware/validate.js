import { z } from "zod";
import { AppError } from "../errors.js";

const currencyCode = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/, "must be a 3-letter currency code, like USD")
  .transform((value) => value.toUpperCase());

export const weatherQuery = z.object({
  city: z.string().trim().min(2, "must have at least 2 characters").max(100, "must have at most 100 characters"),
});

export const convertQuery = z.object({
  from: currencyCode,
  to: currencyCode,
  amount: z.coerce.number().positive("must be greater than 0").max(1e12, "is too large").default(1),
});

export const ratesQuery = z.object({
  base: currencyCode.default("EUR"),
  symbols: z
    .string()
    .trim()
    .transform((value) => value.split(",").map((code) => code.trim()))
    .pipe(z.array(currencyCode).min(1).max(20))
    .optional(),
});

// Validates `data` and returns the clean values, or throws a 400 AppError
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const details = result.error.issues.map((issue) => ({
    field: issue.path.join(".") || "query",
    message: issue.message,
  }));

  throw new AppError(
    400,
    "VALIDATION_ERROR",
    details.map((d) => `${d.field}: ${d.message}`).join("; "),
    details,
  );
}
