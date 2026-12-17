"use client";

import { Check, ChevronDown } from "lucide-react";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";

/** Deviation channel zones from the indicator: 3 sits just under the middle line, 4 is the bottom zone. */
export type Zone = "any" | "below4" | "4" | "3";

// "< 4" is below the channel, 4 the bottom zone, 3 just under the middle line.
const OPTIONS: [Exclude<Zone, "any">, string][] = [
  ["below4", "<4"],
  ["4", "4"],
  ["3", "3"],
];

/** Whether a signal's close sat in the zone, in deviations from the middle line: 3 is 0 to −1, 4 is −1 to −2, below 4 is under −2. */
export function inZone(dev: number | null, zone: Zone) {
  if (zone === "any") return true;
  if (dev == null) return false;
  if (zone === "below4") return dev < -2;
  if (zone === "4") return dev >= -2 && dev < -1;
  return dev >= -1 && dev < 0;
}

/**
 * The "Channel" chip and its menu. The menu floats above the page (fixed position) so the
 * scrolling chip row on phones can't clip it.
 */
export function ChannelFilter({ zone, onChange }: { zone: Zone; onChange: (zone: Zone) => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const place = () => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const width = 120;
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) });
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") {
          setOpen(false);
          button.current?.focus();
        }
        return;
      }
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const shut = () => setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("resize", shut);
    // The chip row sliding the chip into view on a phone tap is not a page scroll; keep the menu open then.
    const scrolled = (e: Event) => {
      const t = e.target;
      if (t instanceof Element && t.contains(button.current)) return place();
      shut();
    };
    window.addEventListener("scroll", scrolled, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("resize", shut);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, [open]);

  // Opening the menu puts focus on the checked option.
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open]);

  const current = OPTIONS.find(([v]) => v === zone);
  const pick = (z: Zone) => {
    onChange(z);
    setOpen(false);
    button.current?.focus();
  };

  // Up and Down move through the options, Home and End jump to the ends; Tab leaves and closes.
  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      items[(n + items.length) % items.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className="chip chip-menu"
        data-active={zone !== "any"}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Where the signal day's close sat in the indicator's deviation channel"
        onClick={() => {
          place();
          setOpen((o) => !o);
        }}
      >
        Channel{current ? ` ${current[1]}` : ""}
        <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div ref={menu} className="chip-popover" role="menu" aria-label="Channel" tabIndex={-1} style={{ top: pos.top, left: pos.left }} onKeyDown={onMenuKey}>
          {[...OPTIONS, ["any", "All"] as const].map(([value, label]) => (
            <button key={value} type="button" role="menuitemradio" aria-checked={zone === value} className="chip-option" tabIndex={-1} onClick={() => pick(value)}>
              <span className="chip-option-label">{label}</span>
              {zone === value && <Check size={14} strokeWidth={2} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
