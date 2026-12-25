"use client";

import { Ban, Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { NO_THEMES, type ThemePick, type ThemeTag } from "@/lib/theme-tags";

const WIDTH = 270;

/** "Themes": pick themes to show, or to leave out. Stays open while picking several. */
export function ThemeFilter({ themes, pick, onChange }: { themes: ThemeTag[]; pick: ThemePick; onChange: (p: ThemePick) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  const place = () => {
    const r = button.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - WIDTH - 8)) });
  };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    // The list behind gets shorter with each pick, which can scroll the page: follow the button.
    const follow = (e: Event) => {
      if (!(e.target instanceof Node && pop.current?.contains(e.target))) place();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", follow, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", follow, true);
    };
  }, [open]);

  const count = pick.inc.length + pick.exc.length;
  const only = count === 1 ? themes.find((t) => t.id === (pick.inc[0] ?? pick.exc[0])) : undefined;
  const label = only ? `Themes: ${pick.exc.length ? "not " : ""}${only.name}` : count ? `Themes: ${count}` : "Themes";
  const without = (l: number[], id: number) => l.filter((x) => x !== id);
  const flip = (id: number, side: "inc" | "exc") => {
    const other = side === "inc" ? "exc" : "inc";
    const next = pick[side].includes(id) ? without(pick[side], id) : [...pick[side], id];
    onChange({ ...pick, [side]: next, [other]: without(pick[other], id) });
  };
  const term = q.trim().toUpperCase();
  const shown = themes.filter((t) => !term || t.name.toUpperCase().includes(term));

  return (
    <>
      <button
        ref={button}
        type="button"
        className="chip chip-menu"
        data-active={count > 0}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Show only some themes, or leave some out"
        onClick={() => {
          place();
          setQ("");
          setOpen((o) => !o);
        }}
      >
        <span className="theme-pick-label">{label}</span>
        <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div ref={pop} className="chip-popover theme-pick" role="dialog" aria-label="Filter by theme" style={{ top: pos.top, left: pos.left, maxHeight: `min(420px, calc(100dvh - ${Math.round(pos.top)}px - 84px))` }}>
          <label className="theme-pick-search">
            <Search size={14} strokeWidth={2} aria-hidden="true" />
            <span className="sr-only">Find a theme</span>
            <input type="search" autoComplete="off" placeholder="Find a theme" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <p className="theme-pick-hint">
            Tick to show only those. <Ban size={11} strokeWidth={2.5} aria-label="The crossed circle" /> leaves one out.
          </p>
          <ul>
            {shown.map((t) => {
              const inc = pick.inc.includes(t.id);
              const exc = pick.exc.includes(t.id);
              return (
                <li key={t.id} data-exc={exc || undefined}>
                  <button type="button" className="chip-option" aria-pressed={inc} onClick={() => flip(t.id, "inc")}>
                    <span className="theme-pick-box" aria-hidden="true">{inc && <Check size={12} strokeWidth={3} />}</span>
                    <span className="chip-option-label">{t.name}</span>
                  </button>
                  <button type="button" className="theme-pick-not" aria-pressed={exc} aria-label={`Leave out ${t.name}`} title={exc ? "Left out" : "Leave out"} onClick={() => flip(t.id, "exc")}>
                    <Ban size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
            {shown.length === 0 && <li className="theme-pick-none">No theme with that name</li>}
          </ul>
          <button type="button" className="theme-pick-clear" disabled={count === 0} onClick={() => onChange(NO_THEMES)}>
            Clear
          </button>
        </div>
      )}
    </>
  );
}
