import { type RefObject, useLayoutEffect, useRef } from "react";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)"; // --ease-out

export const stillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A small pop, for something just switched on (the watch list star). */
export function pop(el: Element | null | undefined): void {
  if (!el || stillness()) return;
  el.animate([{ transform: "scale(0.8)" }, { transform: "scale(1.3)", offset: 0.4 }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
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
