"use client";

import { useEffect } from "react";
import { reportGuard } from "@/app/actions";

type Props = {
  /** On for members; admins and the demo are left alone. */
  active: boolean;
};

// Keys that copy, select everything, save, print or open the page source / developer tools.
function blockedKey(e: KeyboardEvent): string | null {
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (e.key === "F12") return "devtools";
  if (mod && e.shiftKey && (k === "i" || k === "j" || k === "c")) return "devtools";
  if (e.metaKey && e.altKey && (k === "i" || k === "j" || k === "c" || k === "u")) return "devtools";
  if (!mod) return null;
  if (k === "c") return "copy";
  if (k === "x") return "cut";
  if (k === "a") return "select-all";
  if (k === "s") return "save";
  if (k === "p") return "print";
  if (k === "u") return "view-source";
  return null;
}

// Typing in a box (search, forms) keeps working normally.
function inField(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el?.closest?.("input, textarea, select, [contenteditable='true']"));
}

/**
 * Members can't select, copy, drag, save or print the page; attempts go to the
 * security log. Determined users can still get round
 * a web page's limits; this stops casual copying and makes leaks traceable.
 */
export function CopyGuard({ active }: Props) {

  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    root.classList.add("guarded");

    const sent = new Map<string, number>();
    // One report per kind every 30 seconds from this tab; the server caps it again.
    const report = (kind: string) => {
      const now = Date.now();
      if ((sent.get(kind) ?? 0) > now - 30_000) return;
      sent.set(kind, now);
      void reportGuard(kind).catch(() => {});
    };

    const stop = (kind: string) => (e: Event) => {
      if (inField(e.target)) return;
      e.preventDefault();
      report(kind);
    };
    const onCopy = stop("copy");
    const onCut = stop("cut");
    // Right-click is allowed (the page holds only finished results). Elements with their own menu
    // (data-menu-ok, e.g. the chart) still show theirs instead of the browser's.
    const onMenu = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.("[data-menu-ok]")) e.preventDefault();
    };
    const onDrag = stop("drag");
    const onSelect = (e: Event) => {
      if (!inField(e.target)) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      const kind = blockedKey(e);
      if (!kind) return;
      // Copy, cut and select-all still work inside the search box and forms.
      if ((kind === "copy" || kind === "cut" || kind === "select-all") && inField(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      report(kind);
    };
    const onPrint = () => report("print");
    // Screenshots: only the Windows Print Screen key (on key up; Windows takes the key down) and,
    // when the browser passes them on, the Mac shortcuts. Phones and snipping tools can't be seen.
    const onShot = (e: KeyboardEvent) => {
      const mac = e.metaKey && e.shiftKey && ["3", "4", "5", "6"].includes(e.key);
      if (e.key !== "PrintScreen" && !mac) return;
      report("screenshot");
      // Wipe the copied screenshot where the browser allows it (most don't).
      if (e.key === "PrintScreen") void navigator.clipboard?.writeText("").catch(() => {});
    };

    // No guessing whether developer tools are open from the window's size: page zoom, display scaling and
    // browser side panels (Edge sidebar, Copilot, Chrome's side panel) look the same, and members were
    // locked out by mistake. The F12 / Ctrl+Shift+I shortcuts are still blocked above.

    document.addEventListener("copy", onCopy, true);
    document.addEventListener("cut", onCut, true);
    document.addEventListener("contextmenu", onMenu, true);
    document.addEventListener("dragstart", onDrag, true);
    document.addEventListener("selectstart", onSelect, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("beforeprint", onPrint);
    document.addEventListener("keyup", onShot, true);
    document.addEventListener("keydown", onShot, true);

    return () => {
      root.classList.remove("guarded");
      document.removeEventListener("copy", onCopy, true);
      document.removeEventListener("cut", onCut, true);
      document.removeEventListener("contextmenu", onMenu, true);
      document.removeEventListener("dragstart", onDrag, true);
      document.removeEventListener("selectstart", onSelect, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("beforeprint", onPrint);
      document.removeEventListener("keyup", onShot, true);
      document.removeEventListener("keydown", onShot, true);
    };
  }, [active]);

  // No on-screen watermark (removed at the owner's request: it made the pages look messy).
  return null;
}
