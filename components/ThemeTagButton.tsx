"use client";

import { STATE_HINT, STATE_LABEL } from "@/lib/themes";
import type { ThemeTag } from "@/lib/theme-tags";
import "./theme-tags.css";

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
          aria-label={`${t.name}${more ? ` +${more}` : ""} theme: see its stocks`}
          onClick={(e) => {
            // The row behind opens the chart.
            e.stopPropagation();
            onOpen(t.id);
          }}
        >
          {t.name}
          {more > 0 && <span className="theme-more"> +{more}</span>}
        </button>
      ))}
    </span>
  );
}
