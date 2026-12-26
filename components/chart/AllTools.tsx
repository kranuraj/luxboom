"use client";

import { Star } from "lucide-react";
import { useEffect, useRef } from "react";
import { ToolIcon } from "./icons";
import type { Tool, ToolId } from "./tools";

/** The left bar's ••• panel: every drawing tool by group, with search; a star keeps a tool in the bar. */
export function AllTools({
  groups,
  tools,
  query,
  onQuery,
  pins,
  onPin,
  active,
  ready,
  onPick,
  onMenu,
  press,
  onClose,
}: {
  groups: { name: string; ids: ToolId[] }[];
  tools: Tool[];
  query: string;
  onQuery: (q: string) => void;
  pins: ToolId[];
  onPin: (id: ToolId) => void;
  active: ToolId | null;
  /** The chart library's extra tools have loaded. */
  ready: boolean;
  onPick: (id: ToolId) => void;
  /** Right-click, or hold on a touch screen: the tool's own menu. */
  onMenu: (e: React.MouseEvent, id: ToolId) => void;
  press: (id: ToolId) => React.HTMLAttributes<HTMLButtonElement>;
  onClose: () => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  // Ready to type with a keyboard; on a touch screen this would open the on-screen one.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) box.current?.focus({ preventScroll: true });
  }, []);
  const q = query.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ name: g.name, tools: g.ids.map((id) => tools.find((t) => t.id === id)).filter((t): t is Tool => Boolean(t && (!q || t.label.toLowerCase().includes(q)))) }))
    .filter((g) => g.tools.length > 0);
  const first = shown[0]?.tools.find((t) => ready || !t.pro);
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape closes it from anywhere inside
    <div
      className="ct-pop ct-rail-pop ct-all ct-menu-wrap"
      role="dialog"
      aria-label="All drawing tools"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <input
        ref={box}
        className="ct-all-search"
        type="search"
        placeholder="Search tools"
        aria-label="Search drawing tools"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && q && first) onPick(first.id);
        }}
      />
      {shown.map((g) => (
        <section key={g.name} aria-label={g.name}>
          <h3>{g.name}</h3>
          <div className="ct-all-grid">
            {g.tools.map((t) => {
              const pinned = pins.includes(t.id);
              return (
                <div key={t.id} className="ct-all-row" data-on={active === t.id ? "" : undefined}>
                  <button type="button" className="ct-all-pick" data-menu-ok="" aria-keyshortcuts={t.key} aria-pressed={active === t.id} disabled={t.pro && !ready} {...press(t.id)} onContextMenu={(e) => onMenu(e, t.id)} onClick={() => onPick(t.id)}>
                    <ToolIcon id={t.id} />
                    <span>{t.label}</span>
                    {t.key && <kbd className="ct-key" aria-hidden="true">{t.key}</kbd>}
                  </button>
                  <button
                    type="button"
                    className="ct-all-star"
                    aria-pressed={pinned}
                    aria-label={`Keep ${t.label} in the left bar`}
                    title={pinned ? "Remove from the left bar" : "Keep in the left bar"}
                    onClick={() => onPin(t.id)}
                  >
                    <Star size={16} strokeWidth={1.8} fill={pinned ? "currentColor" : "none"} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {shown.length === 0 && <p className="ct-all-none">No tools match.</p>}
    </div>
  );
}
