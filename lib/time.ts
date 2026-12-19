/** Time-zone helpers without external dependencies. */

export const COMMON_TIME_ZONES = [
  "America/Chicago",
  "America/New_York",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
  "UTC",
];

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function offsetMinutes(date: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return (asUtc - date.getTime()) / 60000;
}

/** Converts "YYYY-MM-DDTHH:mm" wall-clock time in `tz` to a UTC Date. */
export function zonedLocalToUtc(local: string, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m || !isValidTimeZone(tz)) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let utc = guess - offsetMinutes(new Date(guess), tz) * 60000;
  // Second pass handles DST boundaries.
  utc = guess - offsetMinutes(new Date(utc), tz) * 60000;
  return new Date(utc);
}

/** UTC Date → "YYYY-MM-DDTHH:mm" wall-clock in tz (for datetime-local inputs). */
export function utcToZonedLocal(d: Date | string | null | undefined, tz: string): string {
  if (!d) return "";
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime()) || !isValidTimeZone(tz)) return "";
  const shifted = new Date(date.getTime() + offsetMinutes(date, tz) * 60000);
  return shifted.toISOString().slice(0, 16);
}

export function formatInZone(d: Date | string | null | undefined, tz?: string | null): string {
  if (!d) return "—";
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return "—";
  const zone = tz && isValidTimeZone(tz) ? tz : "UTC";
  return new Intl.DateTimeFormat("en-US", {
    // dateStyle/timeStyle cannot be combined with timeZoneName.
    timeZone: zone,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

export function daysUntil(d: Date | string | null | undefined, now: Date = new Date()): number | null {
  if (!d) return null;
  const date = d instanceof Date ? d : new Date(d);
  return Math.ceil((date.getTime() - now.getTime()) / 86_400_000);
}

/** Current time in ms; a named helper so render code does not call Date.now() directly. */
export function nowMs(): number {
  return Date.now();
}
