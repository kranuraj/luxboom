"use client";

import { useCallback, useEffect, useState } from "react";

/** Rows drawn at once when a list first shows. */
const FIRST = 24;
/** Phones: rows added each time the reader nears the end of what's drawn. */
const STEP = 16;

/**
 * How many rows to draw, and a ref for an element placed after the list.
 * The first screenful paints straight away (a tab switch feels instant). Computers then draw the rest a
 * moment later; phones draw more only as the reader scrolls towards the end (a long list on a slow phone
 * kept it busy for over a second, mostly drawing rows nobody scrolled to). Starts again when `key`
 * changes (another tab or list).
 */
export function useProgressive(total: number, key: unknown): [number, (el: Element | null) => void] {
  const [state, setState] = useState<{ key: unknown; n: number }>({ key, n: FIRST });
  const n = state.key === key ? state.n : FIRST;
  const [phone] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches);

  // Computers: everything once the first screenful has painted.
  useEffect(() => {
    if (phone || (state.key === key && state.n >= total)) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const raf = requestAnimationFrame(() => (t = setTimeout(() => setState({ key, n: Number.MAX_SAFE_INTEGER }), 0)));
    return () => {
      cancelAnimationFrame(raf);
      if (t) clearTimeout(t);
    };
  }, [key, phone, state, total]);

  // Phones: more rows as the end of the drawn list comes within about two screens.
  const [end, setEnd] = useState<Element | null>(null);
  useEffect(() => {
    if (!phone || !end || n >= total) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setState((s) => ({ key, n: (s.key === key ? s.n : FIRST) + STEP }));
      },
      { rootMargin: "0px 0px 900px 0px" },
    );
    io.observe(end);
    return () => io.disconnect();
  }, [phone, end, n, total, key]);
  const ref = useCallback((el: Element | null) => setEnd(el), []);
  return [Math.min(total, n), ref];
}
