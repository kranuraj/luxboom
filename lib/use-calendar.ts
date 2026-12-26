import { useEffect, useState } from "react";
import { type Calendar, sampleCalendar } from "@/lib/calendar";

const FRESH_MS = 30 * 60_000;
let kept: { day: string; at: number; value: Promise<Calendar | null> } | null = null;

function load(demo: boolean, today: string): Promise<Calendar | null> {
  if (kept && kept.day === today && Date.now() - kept.at < FRESH_MS) return kept.value;
  const value = demo ? Promise.resolve(sampleCalendar(today)) : import("@/lib/ask").then((m) => m.marketCalendar());
  const mine = { day: today, at: Date.now(), value };
  kept = mine;
  value.catch(() => kept === mine && (kept = null)); // the next visit asks again
  return value;
}

/** Results days and IPOs ahead: undefined while loading, null when they can't be had. */
export function useCalendar(demo: boolean, today: string): Calendar | null | undefined {
  const [got, setGot] = useState<Calendar | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    load(demo, today).then(
      (c) => on && setGot(c),
      () => on && setGot((had) => had ?? null),
    );
    return () => {
      on = false;
    };
  }, [demo, today]);
  return got;
}
