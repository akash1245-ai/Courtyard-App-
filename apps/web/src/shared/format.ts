import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

function safeDate(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Format an ISO timestamp as a date+time in the society timezone. */
export function formatDateTime(iso: string, tz: string = DEFAULT_TIMEZONE): string {
  const d = safeDate(iso);
  if (!d) return "—";
  try {
    return formatInTimeZone(d, tz, "d MMM yyyy, h:mm a");
  } catch {
    return d.toLocaleString();
  }
}

/** Format an ISO timestamp as a date only. */
export function formatDate(iso: string, tz: string = DEFAULT_TIMEZONE): string {
  const d = safeDate(iso);
  if (!d) return "—";
  try {
    return formatInTimeZone(d, tz, "d MMM yyyy");
  } catch {
    return d.toLocaleDateString();
  }
}

/** Format an ISO timestamp as a time only. */
export function formatTime(iso: string, tz: string = DEFAULT_TIMEZONE): string {
  const d = safeDate(iso);
  if (!d) return "—";
  try {
    return formatInTimeZone(d, tz, "h:mm a");
  } catch {
    return d.toLocaleTimeString();
  }
}

/** Human relative time, e.g. "5 min ago", "in 2 hours". */
export function formatRelative(iso: string, tz: string = DEFAULT_TIMEZONE): string {
  const d = safeDate(iso);
  if (!d) return "—";
  const now = Date.now();
  const diffMs = d.getTime() - now;
  const absSec = Math.abs(diffMs) / 1000;
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  if (absSec < 60) return rtf.format(Math.round(diffMs / 1000), "second");
  if (absSec < 3600) return rtf.format(Math.round(diffMs / 60000), "minute");
  if (absSec < 86400) return rtf.format(Math.round(diffMs / 3600000), "hour");
  if (absSec < 86400 * 30) return rtf.format(Math.round(diffMs / 86400000), "day");
  return formatDate(iso, tz);
}

/**
 * Convert an ISO timestamp to a value suitable for <input type="datetime-local">
 * in the given timezone. Returns "" for invalid input.
 */
export function toZonedDateTimeLocal(iso: string, tz: string = DEFAULT_TIMEZONE): string {
  const d = safeDate(iso);
  if (!d) return "";
  try {
    return formatInTimeZone(d, tz, "yyyy-MM-dd'T'HH:mm");
  } catch {
    return "";
  }
}

/**
 * Convert a datetime-local input value back to an RFC3339 string with offset.
 * Returns "" for invalid input.
 */
export function fromZonedDateTimeLocal(value: string, tz: string = DEFAULT_TIMEZONE): string {
  if (!value) return "";
  try {
    // Parse "yyyy-MM-dd'T'HH:mm" as wall-clock in tz, return ISO with offset.
    const zoned = fromZonedTime(value, tz);
    if (Number.isNaN(zoned.getTime())) return "";
    return zoned.toISOString();
  } catch {
    return "";
  }
}

/** Mask a mobile number, showing only the last 4 digits. */
export function maskMobile(mobile: string): string {
  if (!mobile) return "";
  const digits = mobile.replace(/\D/g, "");
  if (digits.length <= 4) return mobile;
  return "•".repeat(Math.max(digits.length - 4, 4)) + digits.slice(-4);
}

/** First 8 characters of an id (complaint reference, etc). */
export function shortId(id: string): string {
  return id ? id.slice(0, 8) : "";
}

/** Current time as a datetime-local value in the given timezone. */
export function nowDateTimeLocal(tz: string = DEFAULT_TIMEZONE): string {
  return toZonedDateTimeLocal(new Date().toISOString(), tz);
}

/** Greets by time of day in the society timezone. */
export function greeting(tz: string = DEFAULT_TIMEZONE): string {
  try {
    const hour = Number(formatInTimeZone(new Date(), tz, "H"));
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  } catch {
    return "Welcome";
  }
}

export { toZonedTime };
