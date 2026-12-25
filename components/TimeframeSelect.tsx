"use client";

import { Check, ChevronDown } from "lucide-react";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";
import type { Timeframe } from "@/lib/types";

const OPTIONS: [Timeframe, string][] = [
  ["D", "Daily"],
  ["W", "Weekly"],
];

/** Daily / Weekly candles for the signal and RS tabs. */
export function TimeframeSelect({ value, onChange }: { value: Timeframe; onChange: (tf: Timeframe) => void }) {
  return <ChipSelect name="Timeframe" title="Candle timeframe for the signals" options={OPTIONS} value={value} onChange={onChange} />;
}

type SelectProps<T extends string> = {
  /** What is being chosen, for screen readers ("Timeframe: Daily"). */
  name: string;
  title: string;
  /** The first is the usual one: anything else lights the chip up. */
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
};

/**
 * Pick one: a chip with a menu, the same as the Channel filter. The menu floats above the page (fixed position) so the scrolling chip row on phones can't clip it.
 */
export function ChipSelect<T extends string>({ name, title, options, value, onChange }: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const place = () => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const width = 140;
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

  const pick = (v: T) => {
    onChange(v);
    setOpen(false);
    button.current?.focus();
  };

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

  const label = options.find(([v]) => v === value)?.[1] ?? options[0][1];
  return (
    <>
      <button
        ref={button}
        type="button"
        className="chip chip-menu"
        data-active={value !== options[0][0]}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${name}: ${label}`}
        title={title}
        onClick={() => {
          place();
          setOpen((o) => !o);
        }}
      >
        {label}
        <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div ref={menu} className="chip-popover" role="menu" aria-label={name} tabIndex={-1} style={{ top: pos.top, left: pos.left }} onKeyDown={onMenuKey}>
          {options.map(([v, text]) => (
            <button key={v} type="button" role="menuitemradio" aria-checked={value === v} className="chip-option" tabIndex={-1} onClick={() => pick(v)}>
              <span className="chip-option-label">{text}</span>
              {value === v && <Check size={14} strokeWidth={2} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
