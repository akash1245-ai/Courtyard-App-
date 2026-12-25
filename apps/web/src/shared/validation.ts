import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";
import type { ApiError, FieldError } from "./api/client";

// Re-export shared zod helpers from contracts for feature forms.
export {
  emailSchema,
  idempotencyKeySchema,
  isoDateTimeSchema,
  mobileInputSchema,
  multilineText,
  passwordSchema,
  plainText,
  uuidSchema,
  versionBodySchema,
} from "@courtyard/contracts";

/**
 * Map server Problem.fields onto react-hook-form via setError.
 * Returns the list of field paths that were mapped (for ErrorSummary).
 */
export function applyServerErrors<T extends FieldValues>(
  error: ApiError,
  setError: UseFormSetError<T>,
): string[] {
  const mapped: string[] = [];
  for (const field of error.fields) {
    const path = field.path
      .replace(/\[(\d+)\]/g, ".$1")
      .split(".")
      .filter(Boolean)
      .join(".");
    if (!path) continue;
    setError(path as FieldPath<T>, {
      type: "server",
      message: field.message,
    });
    mapped.push(path);
  }
  return mapped;
}

/** Convert Problem.fields to ErrorSummary items. */
export function toErrorSummaryItems(
  fields: FieldError[],
): Array<{ field: string; message: string }> {
  return fields.map((f) => ({
    field: f.path
      .replace(/\[(\d+)\]/g, ".$1")
      .split(".")
      .filter(Boolean)
      .join("."),
    message: f.message,
  }));
}
