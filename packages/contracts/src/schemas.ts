import { z } from "zod";
import { LIMITS } from "./constants";

/** C0 control characters other than tab/newline/carriage return. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: control ranges are the validation target
const FORBIDDEN_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export function normalizeNewlines(value: string): string {
  return value.replace(/\r\n?/g, "\n");
}

/** Single-line plain text: trimmed, bounded, no control characters. */
export function plainText(min: number, max: number) {
  return z
    .string()
    .trim()
    .min(min, `Must be at least ${min} character${min === 1 ? "" : "s"}.`)
    .max(max, `Must be at most ${max} characters.`)
    .refine((v) => !FORBIDDEN_CONTROL.test(v), "Control characters are not allowed.");
}

/** Multi-line plain text: normalises CRLF to LF, keeps ordinary line breaks, rejects other controls. */
export function multilineText(min: number, max: number) {
  return z
    .string()
    .transform(normalizeNewlines)
    .pipe(
      z
        .string()
        .trim()
        .min(min, `Must be at least ${min} character${min === 1 ? "" : "s"}.`)
        .max(max, `Must be at most ${max} characters.`)
        .refine((v) => !FORBIDDEN_CONTROL.test(v), "Control characters are not allowed."),
    );
}

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(LIMITS.emailMax, `Must be at most ${LIMITS.emailMax} characters.`)
  .pipe(z.email("Enter a valid email address."));

export const uuidSchema = z.uuid("Must be a valid UUID.");
export const versionSchema = z.number().int().positive("Version must be a positive integer.");

/** RFC3339 date-time with Z or numeric offset. Normalised to a Date by callers. */
export const isoDateTimeSchema = z.iso.datetime({
  offset: true,
  message: "Must be an RFC3339 date-time with an offset (for example 2026-01-31T14:00:00+05:30).",
});

export const passwordSchema = z
  .string()
  .min(LIMITS.passwordMin, `Password must be at least ${LIMITS.passwordMin} characters.`)
  .max(LIMITS.passwordMax, `Password must be at most ${LIMITS.passwordMax} characters.`);

export const idempotencyKeySchema = z.uuid("Idempotency-Key must be a UUID.");

export const mobileInputSchema = plainText(5, 32);

export const versionBodySchema = z.strictObject({
  version: versionSchema,
});

export const pageQuerySchema = z.strictObject({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(LIMITS.maxPageSize).optional(),
});

export type PageQuery = z.infer<typeof pageQuerySchema>;
