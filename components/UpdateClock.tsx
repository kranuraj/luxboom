"use client";

import { Clock3, Info } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { timeIST, todayIST, weekdayDateIST } from "@/lib/dates";
import { nextUpdate } from "@/lib/schedule";
import type { FeedMeta } from "@/lib/types";

/** "02:14:36"; past a day, "1d 02:14:36". */
function countdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const hms = [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
  return d ? `${d}d ${hms}` : hms;
}

/** Phones: "2h 55m", or "54:12" in the last hour. */
function shortCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${String(m).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** "16:45 IST" today; "Mon 19 Oct, 16:45 IST" on an earlier day. */
function stampIST(iso: string) {
  const time = `${timeIST(iso)} IST`;
  return todayIST(new Date(iso)) === todayIST() ? time : `${weekdayDateIST(iso)}, ${time}`;
}

export function freshnessNote(meta: FeedMeta | null) {
  if (!meta) return "Not updated yet";
  return `Updated ${stampIST(meta.updatedAt)}${meta.status === "provisional" ? " · provisional" : ""}`;
}

const HOUR = 3_600_000;
const STALE_WEEKDAY_HOURS = 48; // over a weekday holiday too

/** Hours between two times that fall on trading days in India (weekends and market holidays don't make data stale). */
function weekdayHours(fromMs: number, toMs: number, holidays: ReadonlySet<string>) {
  let hours = 0;
  for (let t = fromMs; t < toMs && hours <= STALE_WEEKDAY_HOURS; t += HOUR) {
    const day = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "Asia/Kolkata" }).format(new Date(t));
    if (day !== "Sat" && day !== "Sun" && !holidays.has(todayIST(new Date(t)))) hours++;
  }
  return hours;
}

/** A visible warning when the data hasn't updated for more than about a trading day. */
export function StaleNotice({ meta, holidays = [] }: { meta: FeedMeta | null; holidays?: string[] }) {
  const [stale, setStale] = useState(false);
  const key = holidays.join(",");
  useEffect(() => {
    if (!meta) return setStale(false);
    const days = new Set(key ? key.split(",") : []);
    const check = () => setStale(weekdayHours(Date.parse(meta.updatedAt), Date.now(), days) > STALE_WEEKDAY_HOURS);
    check();
    const id = window.setInterval(check, 10 * 60_000);
    return () => window.clearInterval(id);
  }, [meta, key]);
  if (!meta || !stale) return null;
  return (
    <p className="notice" role="status">
      <Info size={15} strokeWidth={1.75} aria-hidden="true" />
      Data may be out of date. Last update {stampIST(meta.updatedAt)}.
    </p>
  );
}

type Props = {
  meta: FeedMeta | null;
  /** Called when a scheduled update time arrives, to quietly reload the data. */
  onDue: () => void;
  /** How many exchanges are switched on; one exchange updates more often. */
  exchangesOn: number;
  /** Market holidays (YYYY-MM-DD): no update is expected on these days. */
  holidays?: string[];
};

export function UpdateClock({ meta, onDue, exchangesOn, holidays = [] }: Props) {
  const [now, setNow] = useState<number | null>(null);
  const nextRef = useRef<Date | null>(null);
  const onDueRef = useRef(onDue);
  onDueRef.current = onDue;
  const modeRef = useRef(exchangesOn);
  const holidaysRef = useRef<ReadonlySet<string>>(new Set(holidays));
  const holidayKey = holidays.join(",");

  // The admin switched an exchange on or off, or the holiday list arrived: the schedule changes.
  if (modeRef.current !== exchangesOn || [...holidaysRef.current].join(",") !== holidayKey) {
    modeRef.current = exchangesOn;
    holidaysRef.current = new Set(holidays);
    nextRef.current = nextUpdate(new Date(), exchangesOn, holidaysRef.current);
  }

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      if (nextRef.current && t >= nextRef.current.getTime()) onDueRef.current();
      if (!nextRef.current || t >= nextRef.current.getTime()) nextRef.current = nextUpdate(new Date(t), modeRef.current, holidaysRef.current);
      setNow(t);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const next = nextRef.current;
  // An icon, a short label (wide screens) and the time; the details are in the tooltip and the account menu.
  const label = next ? `Next update expected around ${timeIST(next.toISOString())} IST · ${freshnessNote(meta)}` : "Next update";
  return (
    <div className="clock" title={label}>
      <Clock3 size={13} strokeWidth={2} aria-hidden="true" />
      <span className="clock-label" aria-hidden="true">Next update</span>
      <span className="clock-count" role="timer" aria-label={label}>
        <span className="clock-long">{now && next ? countdown(next.getTime() - now) : "--:--:--"}</span>
        <span className="clock-short">{now && next ? shortCountdown(next.getTime() - now) : "--"}</span>
      </span>
    </div>
  );
}
