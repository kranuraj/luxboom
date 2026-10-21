"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Deviation channel zones from the indicator: 3 sits just under the middle line, 4 is the bottom zone. */
export type Zone = "any" | "below4" | "4" | "3";

const OPTIONS: [Exclude<Zone, "any">, string, string][] = [
  ["below4", "< 4", "Below the channel"],
  ["4", "4", "Bottom zone"],
  ["3", "3", "Under the middle line"],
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
    const width = 220;
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) });
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") setOpen(false);
        return;
      }
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const shut = () => setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("resize", shut);
    window.addEventListener("scroll", shut, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("resize", shut);
      window.removeEventListener("scroll", shut, true);
    };
  }, [open]);

  const current = OPTIONS.find(([v]) => v === zone);
  const pick = (z: Zone) => {
    onChange(z);
    setOpen(false);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className="chip chip-menu"
        aria-pressed={zone !== "any"}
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
        <div ref={menu} className="chip-popover" role="menu" style={{ top: pos.top, left: pos.left }}>
          {OPTIONS.map(([value, label, hint]) => (
            <button key={value} type="button" role="menuitemradio" aria-checked={zone === value} className="chip-option" onClick={() => pick(zone === value ? "any" : value)}>
              <span className="chip-option-label">{label}</span>
              <span className="chip-option-hint">{hint}</span>
              {zone === value && <Check size={15} strokeWidth={2} aria-hidden="true" />}
            </button>
          ))}
          {zone !== "any" && (
            <button type="button" role="menuitem" className="chip-option chip-option-clear" onClick={() => pick("any")}>
              Any channel
            </button>
          )}
        </div>
      )}
    </>
  );
}
