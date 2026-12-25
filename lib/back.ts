import { useEffect, useRef } from "react";

const marker = () => (window.history.state as { lbOver?: string } | null)?.lbOver;

/** The address, when it changed while a panel was open: the page keeps it once the panel's step is gone. */
let moved: string | null = null;
/** A closed panel's step is being taken back; the next panel waits for that before it adds its own. */
let leaving = false;
if (typeof window !== "undefined")
  window.addEventListener(
    "popstate",
    () => {
      leaving = false;
      if (!moved || marker()) return;
      const to = moved;
      moved = null;
      window.history.replaceState(null, "", to);
    },
    true, // before the page reads the address
  );

/** True when this page's place in the history is one where `name` was open (Back returned to it). */
export const wasOpen = (name: string) => marker() === name;

/** Changes the address in place; an open panel keeps its step. */
export function replaceUrl(url: string) {
  const over = marker();
  if (over) moved = url;
  window.history.replaceState(over ? { lbOver: over } : null, "", url);
}

/** An open panel's step becomes an ordinary one, so going on from it is not undone. True when there was one. */
export function dropOver() {
  if (!marker()) return false;
  window.history.replaceState(null, "", window.location.href);
  return true;
}

/** To the page before this one, past a panel left open. */
export const backToPage = () => window.history.go(marker() ? -2 : -1);

/**
 * Phones: Back (Android's button or gesture, the iPhone's edge swipe) closes an open panel instead of leaving
 * the page, as in any app. The open panel is a step of its own in the history; closing it another way takes
 * that step back. Going on from the panel to another page or tab must drop its step first (dropOver).
 */
export function useBackCloses(name: string, open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open || !window.matchMedia("(max-width: 759px)").matches) return;
    const pop = () => {
      if (marker() !== name) latest.current();
    };
    const start = () => {
      if (marker() !== name) {
        moved = null;
        window.history.pushState({ ...window.history.state, lbOver: name }, "", window.location.href);
      }
      window.addEventListener("popstate", pop);
    };
    if (leaving) window.addEventListener("popstate", start, { once: true });
    else start();
    return () => {
      window.removeEventListener("popstate", start);
      window.removeEventListener("popstate", pop);
      if (marker() !== name || leaving) return;
      leaving = true;
      setTimeout(() => (leaving = false), 1000);
      window.history.back();
    };
  }, [name, open]);
}
