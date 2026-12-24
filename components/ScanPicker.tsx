"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSlide } from "@/lib/motion";
import "./scan-picker.css";

type Item<T> = { id: T; name: string; title?: string };

/**
 * The scans (or watch lists), on one line that scrolls sideways: a grey switch bar, so it doesn't look like the filter
 * chips under it. The ends fade while there's more that way; computers also get arrow buttons.
 */
export function ScanPicker<T extends string | number>({ label, items, value, onPick }: { label: string; items: Item<T>[]; value: T | null; onPick: (id: T) => void }) {
  const row = useRef<HTMLDivElement>(null);
  useSlide(row);
  const [more, setMore] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  }, []);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const size = new ResizeObserver(measure);
    size.observe(el);
    return () => size.disconnect();
  }, [items, measure]);

  // The chosen scan is always in view, with a bit of the next one showing. Only the row moves, not the page.
  useLayoutEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !on) return;
    const room = 48;
    if (on.offsetLeft - room < el.scrollLeft) el.scrollLeft = on.offsetLeft - room;
    else if (on.offsetLeft + on.offsetWidth + room > el.scrollLeft + el.clientWidth) el.scrollLeft = on.offsetLeft + on.offsetWidth + room - el.clientWidth;
  }, [value, items]);

  const step = (dir: 1 | -1) => {
    const el = row.current;
    el?.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <div className="scan-pick" data-left={more.left || undefined} data-right={more.right || undefined}>
      <div className="scan-pick-row" role="group" aria-label={label} ref={row} onScroll={measure}>
        {items.map((s) => (
          <button key={s.id} type="button" aria-pressed={s.id === value} title={s.title} onClick={() => onPick(s.id)}>
            {s.name}
          </button>
        ))}
      </div>
      {/* For the mouse; the keyboard moves through the scans themselves. */}
      {more.left && (
        <button type="button" className="scan-pick-go left" tabIndex={-1} aria-hidden="true" onClick={() => step(-1)}>
          <ChevronLeft size={16} strokeWidth={2} />
        </button>
      )}
      {more.right && (
        <button type="button" className="scan-pick-go right" tabIndex={-1} aria-hidden="true" onClick={() => step(1)}>
          <ChevronRight size={16} strokeWidth={2} />
        </button>
      )}
    </div>
  );
}
