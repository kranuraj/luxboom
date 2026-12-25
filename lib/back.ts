import { useEffect, useRef } from "react";

const marker = () => (window.history.state as { lbOver?: string } | null)?.lbOver;

/** True when this page's place in the history is one where `name` was open (Back returned to it). */
export const wasOpen = (name: string) => marker() === name;

/**
 * Phones: Back (Android's button or gesture, the iPhone's edge swipe) closes an open panel instead of leaving
 * the page, as in any app. The open panel is a step of its own in the history; closing it another way takes
 * that step back. Going on from the panel to another page or tab must drop the mark first (a replaceState).
 */
export function useBackCloses(name: string, open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open || !window.matchMedia("(max-width: 759px)").matches) return;
    if (marker() !== name) window.history.pushState({ ...window.history.state, lbOver: name }, "", window.location.href);
    const pop = () => {
      if (marker() !== name) latest.current();
    };
    window.addEventListener("popstate", pop);
    return () => {
      window.removeEventListener("popstate", pop);
      if (marker() === name) window.history.back();
    };
  }, [name, open]);
}
