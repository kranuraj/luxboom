"use client";

import { useEffect, useState } from "react";

/** Rows drawn at once when a list first shows; the rest follow a moment later. */
const FIRST = 24;

/**
 * How many rows to draw: the first screenful straight away (a tab switch feels instant), all of them
 * once that has painted. Starts again when `key` changes (another tab or list).
 */
export function useProgressive(total: number, key: unknown): number {
  // The key the full list was drawn for: a new key draws the first screenful in the same render.
  const [fullFor, setFullFor] = useState<unknown>(undefined);
  const full = fullFor === key;
  useEffect(() => {
    if (full) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const raf = requestAnimationFrame(() => (t = setTimeout(() => setFullFor(key), 0)));
    return () => {
      cancelAnimationFrame(raf);
      if (t) clearTimeout(t);
    };
  }, [key, full]);
  return full ? total : Math.min(total, FIRST);
}
