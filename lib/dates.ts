const IST = "Asia/Kolkata";

// Formatters are made once and reused: creating an Intl.DateTimeFormat is slow (on phones especially),
// and lists format thousands of dates while a page opens.
const F_YMD_IST = new Intl.DateTimeFormat("en-CA", { timeZone: IST });
const F_DAY_MONTH = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const F_DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const F_WEEKDAY_IST = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: IST });
const F_TIME_IST = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: IST });

let todayCache = { at: 0, value: "" };

/** Today's date in India, YYYY-MM-DD. */
export function todayIST(now?: Date): string {
  if (now) return F_YMD_IST.format(now);
  // Asked for again and again while a list is built: worked out at most once a minute.
  const t = Date.now();
  if (t - todayCache.at > 60_000) todayCache = { at: t, value: F_YMD_IST.format(new Date(t)) };
  return todayCache.value;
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

// The same few hundred dates come up again and again (every stock signalled on a day shares it).
const memo = new Map<string, string>();
function remember(key: string, make: () => string): string {
  let v = memo.get(key);
  if (v === undefined) {
    v = make();
    if (memo.size > 5000) memo.clear();
    memo.set(key, v);
  }
  return v;
}

function dayMonth(ymd: string): string {
  return remember(`dm${ymd}`, () => F_DAY_MONTH.format(new Date(`${ymd}T00:00:00Z`)));
}

/** "17 Oct"; "28 Dec 2025" when it isn't this year (in India). */
export function shortDate(ymd: string): string {
  const otherYear = ymd.slice(0, 4) !== todayIST().slice(0, 4);
  return remember(`sd${otherYear ? "y" : ""}${ymd}`, () => (otherYear ? F_DAY_MONTH_YEAR : F_DAY_MONTH).format(new Date(`${ymd}T00:00:00Z`)));
}

/** "Mon 19 Oct" in IST, from a timestamp. */
export function weekdayDateIST(iso: string): string {
  return F_WEEKDAY_IST.format(new Date(iso));
}

/** "15:45" in IST. */
export function timeIST(iso: string): string {
  return F_TIME_IST.format(new Date(iso));
}
