"use client";

import { STATE_HINT, STATE_LABEL, type ThemeState } from "@/lib/themes";
import type { ThemeTag } from "@/lib/theme-tags";
import "./theme-tags.css";

/** The state as a shape too, for anyone who can't tell the colours apart: up, turning up, turning down, down. */
const WAY: Record<ThemeState, string> = {
  leading: "M4 7V1M1.5 3.5 4 1l2.5 2.5",
  emerging: "M1.5 6.5l5-5M2.5 1.5h4v4",
  fading: "M1.5 1.5l5 5M2.5 6.5h4v-4",
  lagging: "M4 1v6M1.5 4.5 4 7l2.5-2.5",
};

/** A stock's themes beside its name: the main one, and "+1" when it is in more. Opens the theme's stocks. */
export function ThemeTagButton({ tags, onOpen, all = false }: { tags: ThemeTag[] | undefined; onOpen: (id: number) => void; all?: boolean }) {
  if (!tags?.length) return null;
  const shown = all ? tags : tags.slice(0, 1);
  const more = tags.length - shown.length;
  return (
    <span className="theme-tags">
      {shown.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`stock-theme-tag state-${t.state}`}
          title={`${t.name} · ${STATE_LABEL[t.state]}: ${STATE_HINT[t.state]}${more ? `\nAlso in ${tags.slice(1).map((x) => x.name).join(", ")}` : ""}`}
          aria-label={`${t.name}${more ? ` +${more}` : ""} theme, ${STATE_LABEL[t.state]}: see its stocks`}
          onClick={(e) => {
            // The row behind opens the chart.
            e.stopPropagation();
            onOpen(t.id);
          }}
        >
          <svg className="theme-way" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
            <path d={WAY[t.state]} />
          </svg>
          {t.name}
          {more > 0 && <span className="theme-more"> +{more}</span>}
        </button>
      ))}
    </span>
  );
}
