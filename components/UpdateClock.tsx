"use client";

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
  return (
    <div className="clock" title={next ? `Next update by ${timeIST(next.toISOString())} IST` : undefined}>
      <span className="clock-label">Next update</span>
      <span className="clock-count" role="timer" aria-label={next && now ? `Next update by ${timeIST(next.toISOString())} IST` : "Next update"}>
        {now && next ? countdown(next.getTime() - now) : "--:--:--"}
      </span>
      <span className="clock-updated">{freshnessNote(meta)}</span>
    </div>
  );
}
