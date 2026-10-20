"use client";

import { useEffect, useRef, useState } from "react";
import { timeIST } from "@/lib/dates";
import { nextUpdate } from "@/lib/schedule";
import type { FeedMeta } from "@/lib/types";

function untilLabel(ms: number) {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

type Props = {
  meta: FeedMeta | null;
  /** Called when a scheduled update time arrives, to quietly reload the data. */
  onDue: () => void;
};

export function UpdateClock({ meta, onDue }: Props) {
  const [now, setNow] = useState<number | null>(null);
  const [next, setNext] = useState<Date | null>(null);
  const nextRef = useRef<Date | null>(null);
  const onDueRef = useRef(onDue);
  onDueRef.current = onDue;

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      if (nextRef.current && t >= nextRef.current.getTime()) onDueRef.current();
      if (!nextRef.current || t >= nextRef.current.getTime()) {
        nextRef.current = nextUpdate(new Date(t));
        setNext(nextRef.current);
      }
      setNow(t);
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const updated = meta ? (
    <>
      Updated {timeIST(meta.updatedAt)}
      {meta.status === "provisional" && <span className="clock-status"> · provisional</span>}
    </>
  ) : (
    "Not updated yet"
  );

  return (
    <div className="clock">
      <div className="clock-text" title={next ? `Next update by ${timeIST(next.toISOString())} IST` : undefined}>
        <span className="clock-next">{now && next ? `Next update in ${untilLabel(next.getTime() - now)}` : "Next update"}</span>
        <span className="clock-updated">{updated}</span>
      </div>
    </div>
  );
}
