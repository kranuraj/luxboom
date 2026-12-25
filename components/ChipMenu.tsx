"use client";

import { Check, ChevronDown } from "lucide-react";
import { type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";

/** Under the chip, or above it when the screen (or a phone's bottom bar) ends before the menu would. */
function placeAt(r: DOMRect, count: number): CSSProperties {
  const left = Math.max(8, Math.min(r.left, window.innerWidth - 160 - 8));
  const tall = count * 40 + 20;
  const bar = window.innerWidth < 760 ? 72 : 0;
  const under = window.innerHeight - bar - r.bottom;
  return under < tall && r.top > under ? { bottom: window.innerHeight - r.top + 6, left, transformOrigin: "bottom left" } : { top: r.bottom + 6, left };
}

/**
 * A filter chip with a menu (as Channel and Daily / Weekly): shows "Label" when nothing is picked and
 * "Label: Choice" (dark) when something is. The menu floats above the page so scrolling chip rows can't clip it.
 */
export function ChipMenu<T extends string | number>({
  label,
  value,
  options,
  onChange,
  title,
}: {
  label: string;
  value: T;
  /** [value, text]; the first is "any" (shown as just the label). */
  options: [T, string][];
  onChange: (v: T) => void;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<CSSProperties>({ top: 0, left: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const any = options[0][0];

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
    const from = button.current?.getBoundingClientRect().top ?? 0;
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("resize", shut);
    // The chip row sliding the chip into view on a phone tap is not a page scroll; keep the menu open then.
    const scrolled = (e: Event) => {
      const t = e.target;
      if (t instanceof Element && t.contains(button.current)) {
        const r = button.current?.getBoundingClientRect();
        if (r) setPos(placeAt(r, options.length));
        return;
      }
      // The tail of a scroll from before the tap: the chip hasn't moved since.
      const top = button.current?.getBoundingClientRect().top;
      if (top !== undefined && Math.abs(top - from) < 4) return;
      shut();
    };
    window.addEventListener("scroll", scrolled, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("resize", shut);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open]);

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

  const current = options.find(([v]) => v === value);
  const picked = value !== any;
  return (
    <>
      <button
        ref={button}
        type="button"
        className="chip chip-menu"
        data-active={picked}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${current?.[1] ?? "Any"}`}
        title={title}
        onClick={() => {
          const r = button.current?.getBoundingClientRect();
          if (r) setPos(placeAt(r, options.length));
          setOpen((o) => !o);
        }}
      >
        {picked ? `${label}: ${current?.[1]}` : label}
        <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div ref={menu} className="chip-popover" role="menu" aria-label={label} tabIndex={-1} style={pos} onKeyDown={onMenuKey}>
          {options.map(([v, text]) => (
            <button
              key={String(v)}
              type="button"
              role="menuitemradio"
              aria-checked={value === v}
              className="chip-option"
              tabIndex={-1}
              onClick={() => {
                onChange(v);
                setOpen(false);
                button.current?.focus();
              }}
            >
              <span className="chip-option-label">{text}</span>
              {value === v && <Check size={14} strokeWidth={2} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
