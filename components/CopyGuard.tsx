"use client";

import { useEffect, useMemo, useState } from "react";
import { reportGuard } from "@/app/actions";

type Props = {
  /** On for members; admins and the demo are left alone. */
  active: boolean;
  /** Shown faintly across the page, so a leaked screenshot names the account it came from. */
  label: string;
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
 * Members can't select, copy, right-click, drag, save or print the page; attempts go to the
 * security log. A faint watermark carries their username. Determined users can still get round
 * a web page's limits; this stops casual copying and makes leaks traceable.
 */
export function CopyGuard({ active, label }: Props) {
  const [devtools, setDevtools] = useState(false);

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
    const onMenu = stop("right-click");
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

    // Developer tools docked to the window shrink the page well below the window's size.
    // Only on desktop browsers, where this check is reliable.
    const desktop = window.matchMedia("(pointer: fine)").matches;
    const check = () => {
      if (!desktop) return;
      const open = window.outerWidth - window.innerWidth > 200 || window.outerHeight - window.innerHeight > 240;
      setDevtools(open);
      if (open) report("devtools");
    };
    const timer = window.setInterval(check, 1500);

    document.addEventListener("copy", onCopy, true);
    document.addEventListener("cut", onCut, true);
    document.addEventListener("contextmenu", onMenu, true);
    document.addEventListener("dragstart", onDrag, true);
    document.addEventListener("selectstart", onSelect, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("beforeprint", onPrint);
    document.addEventListener("keyup", onShot, true);
    document.addEventListener("keydown", onShot, true);
    window.addEventListener("resize", check);
    check();

    return () => {
      root.classList.remove("guarded");
      window.clearInterval(timer);
      document.removeEventListener("copy", onCopy, true);
      document.removeEventListener("cut", onCut, true);
      document.removeEventListener("contextmenu", onMenu, true);
      document.removeEventListener("dragstart", onDrag, true);
      document.removeEventListener("selectstart", onSelect, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("beforeprint", onPrint);
      document.removeEventListener("keyup", onShot, true);
      document.removeEventListener("keydown", onShot, true);
      window.removeEventListener("resize", check);
    };
  }, [active]);

  // The watermark: the username and date, tiled at a slant, nearly invisible on screen.
  const pattern = useMemo(() => {
    const text = `${label} · ${new Date().toISOString().slice(0, 10)}`.replace(/[<>&"]/g, "");
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='180'><text x='10' y='100' transform='rotate(-24 160 90)' font-family='sans-serif' font-size='14' fill='black'>${text}</text></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  }, [label]);

  if (!active) return null;
  return (
    <>
      <div className="guard-watermark" aria-hidden="true" style={{ backgroundImage: pattern }} />
      {devtools && (
        <div className="guard-devtools" role="alertdialog" aria-modal="true" aria-label="Developer tools are open">
          <p>Close the developer tools to keep using LuxBoom.</p>
        </div>
      )}
    </>
  );
}
