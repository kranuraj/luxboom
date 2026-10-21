const IST = "Asia/Kolkata";

/** Today's date in India, YYYY-MM-DD. */
export function todayIST(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST }).format(now);
}

export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromYmd: string, toYmd: string): number {
  const a = Date.parse(`${fromYmd}T00:00:00Z`);
  const b = Date.parse(`${toYmd}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** "Today", "Yesterday", or "17 Oct" (with the year only when `withYear` and it isn't this year; table cells stay short). */
export function dayLabel(ymd: string, today: string, withYear = false): string {
  const diff = daysBetween(ymd, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return withYear ? shortDate(ymd) : dayMonth(ymd);
}

function dayMonth(ymd: string): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
}

/** "17 Oct"; "28 Dec 2025" when it isn't this year (in India). */
export function shortDate(ymd: string): string {
  const otherYear = ymd.slice(0, 4) !== todayIST().slice(0, 4);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: otherYear ? "numeric" : undefined, timeZone: "UTC" }).format(
    new Date(`${ymd}T00:00:00Z`),
  );
}

/** "Mon 19 Oct" in IST, from a timestamp. */
export function weekdayDateIST(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: IST }).format(new Date(iso));
}

/** "15:45" in IST. */
export function timeIST(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: IST,
  }).format(new Date(iso));
}
