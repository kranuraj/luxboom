import { type RefObject, useLayoutEffect, useRef } from "react";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)"; // --ease-out

export const stillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A small pop, for something just switched on (the watch list star). */
export function pop(el: Element | null | undefined): void {
  if (!el || stillness()) return;
  el.animate([{ transform: "scale(0.8)" }, { transform: "scale(1.3)", offset: 0.4 }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
}

/**
 * The phone bar's icons, each moving once in its own way as its section is picked: the cards rise out of
 * the tray, the pulse and the chart line draw themselves, the theme tiles spread out, the menu's lines grow in turn.
 */
export function playIcon(svg: Element | null | undefined, id: string): void {
  if (!svg || stillness()) return;
  const parts = [...svg.children];
  if (id === "setups") parts[0]?.animate([{ transform: "translateY(6px)", opacity: 0 }, { transform: "translateY(-1.5px)", opacity: 1, offset: 0.6 }, { transform: "none", opacity: 1 }], { duration: 380, easing: "ease-out" });
  // The line's length counts as 1 (pathLength).
  if (id === "chart" || id === "today") parts.at(-1)?.animate([{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], { duration: 450, easing: "ease-in-out" });
  if (id === "themes") parts.forEach((tile, i) => tile.animate([{ transform: "scale(0.5)" }, { transform: "scale(1.08)", offset: 0.6 }, { transform: "none" }], { duration: 320, delay: i * 40, easing: "ease-out", fill: "backwards" }));
  if (id === "menu") parts.forEach((line, i) => line.animate([{ transform: "scaleX(0.2)" }, { transform: "none" }], { duration: 260, delay: i * 50, easing: EASE, fill: "backwards" }));
}

const ON = '[aria-selected="true"], [aria-pressed="true"], [aria-checked="true"]';

/**
 * Slides the highlight (the chosen button's ::before or ::after) from the last choice to the new one.
 * Looks at the row after every draw, as some rows appear later than the page. Only after a tap, click or key: a choice restored while the page loads is simply there.
 */
export function useSlide(row: RefObject<HTMLElement | null>, pseudo: "::before" | "::after" = "::before"): void {
  const last = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const now = row.current?.querySelector<HTMLElement>(ON) ?? null;
    const was = last.current;
    last.current = now;
    if (!now || !was || was === now || !was.isConnected || !was.offsetWidth || !now.offsetWidth) return;
    if (was.offsetTop !== now.offsetTop || navigator.userActivation?.isActive === false || stillness()) return;
    now.animate(
      [
        { left: `${was.offsetLeft - now.offsetLeft}px`, width: `${was.offsetWidth}px` },
        { left: "0px", width: `${now.offsetWidth}px` },
      ],
      { duration: 200, easing: EASE, pseudoElement: pseudo },
    );
  });
}

/**
 * Rows glide to their new places when their order changes after a tap (`order`: the ids, joined).
 * Only those on or near the screen move; the rest are simply there.
 */
export function useGlide(list: RefObject<HTMLElement | null>, order: string): void {
  const tops = useRef(new Map<string, number>());
  const last = useRef(order);
  useLayoutEffect(() => {
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    const was = tops.current;
    const now = new Map(rows.map((r) => [r.id, r.offsetTop]));
    const changed = last.current !== order;
    last.current = order;
    tops.current = now;
    if (!changed || !was.size || !list.current || navigator.userActivation?.isActive === false || stillness()) return;
    const top = list.current.getBoundingClientRect().top;
    const near = (y: number) => top + y > -200 && top + y < window.innerHeight + 200;
    for (const r of rows) {
      const from = was.get(r.id);
      const to = now.get(r.id)!;
      if (from === undefined) {
        if (near(to)) r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
      } else if (from !== to && near(to)) {
        // A row from far away starts just off the screen, so nothing streaks past.
        const shift = Math.max(-420, Math.min(420, from - to));
        r.animate([{ transform: `translateY(${shift}px)` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      }
    }
  });
}
