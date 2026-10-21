"use client";

import { Clock3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { timeIST } from "@/lib/dates";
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

export function freshnessNote(meta: FeedMeta | null) {
  if (!meta) return "Not updated yet";
  return `Updated ${timeIST(meta.updatedAt)} IST${meta.status === "provisional" ? " · provisional" : ""}`;
}

type Props = {
  meta: FeedMeta | null;
  /** Called when a scheduled update time arrives, to quietly reload the data. */
  onDue: () => void;
  /** How many exchanges are switched on; one exchange updates more often. */
  exchangesOn: number;
};

export function UpdateClock({ meta, onDue, exchangesOn }: Props) {
  const [now, setNow] = useState<number | null>(null);
  const nextRef = useRef<Date | null>(null);
  const onDueRef = useRef(onDue);
  onDueRef.current = onDue;
  const modeRef = useRef(exchangesOn);

  // The admin switched an exchange on or off: the schedule changes.
  if (modeRef.current !== exchangesOn) {
    modeRef.current = exchangesOn;
    nextRef.current = nextUpdate(new Date(), exchangesOn);
  }

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      if (nextRef.current && t >= nextRef.current.getTime()) onDueRef.current();
      if (!nextRef.current || t >= nextRef.current.getTime()) nextRef.current = nextUpdate(new Date(t), modeRef.current);
      setNow(t);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const next = nextRef.current;
  // Just an icon and the time; the details are in the tooltip and the account menu.
  const label = next ? `Next update by ${timeIST(next.toISOString())} IST · ${freshnessNote(meta)}` : "Next update";
  return (
    <div className="clock" title={label}>
      <Clock3 size={13} strokeWidth={2} aria-hidden="true" />
      <span className="clock-count" role="timer" aria-label={label}>
        <span className="clock-long">{now && next ? countdown(next.getTime() - now) : "--:--:--"}</span>
        <span className="clock-short">{now && next ? shortCountdown(next.getTime() - now) : "--"}</span>
      </span>
    </div>
  );
}
