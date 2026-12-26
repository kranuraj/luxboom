"use client";

import Link from "next/link";
import { BACK_KEY } from "@/components/ChartPicker";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { backToPage, replaceUrl } from "@/lib/back";
import { playIcon } from "@/lib/motion";
import "./glass.css";

/** The phone's sections (bottom bar). "setups" is Stocks: the five lists, switched at the top. */
export type PhoneSection = "today" | "setups" | "chart" | "themes" | "menu";

// The five icons fill the same 17 or so of their 24 units, so none looks bigger than its neighbours.

/** Today: a pulse line. */
export function TodayIcon({ size = 24, strokeWidth = 1.8 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 12.4h3.5l2.6-7.6 4.6 14.4 2.7-6.8h3.6" pathLength={1} />
    </svg>
  );
}

/** Stocks: a stack of trays (the lists). */
export function SetupsIcon({ size = 24, strokeWidth = 1.8 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 3.5h7M6.5 6.5h11" />
      <path d="M4.5 9.5h15l-1.2 9.1a2 2 0 0 1-2 1.9H7.7a2 2 0 0 1-2-1.9z" />
    </svg>
  );
}

/** Chart: a rounded square with a zigzag line, as in TradingView's app (outline). */
export function ChartIcon({ size = 24, strokeWidth = 1.8 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="4.5" />
      <path d="M7.6 13.4l2.7-2.7 3 3 3.1-3.1" pathLength={1} />
    </svg>
  );
}

/** Themes: four tiles. */
function ThemesIcon({ strokeWidth = 1.8 }: { strokeWidth?: number }) {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" aria-hidden="true">
      <rect x="4.2" y="4.2" width="6" height="6" rx="1.5" />
      <rect x="13.8" y="4.2" width="6" height="6" rx="1.5" />
      <rect x="13.8" y="13.8" width="6" height="6" rx="1.5" />
      <rect x="4.2" y="13.8" width="6" height="6" rx="1.5" />
    </svg>
  );
}

/** Menu: three lines. */
function MenuIcon({ strokeWidth = 1.8 }: { strokeWidth?: number }) {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" aria-hidden="true">
      <path d="M4.5 6h15" />
      <path d="M4.5 12h15" />
      <path d="M4.5 18h15" />
    </svg>
  );
}

const NONE: PhoneSection[] = [];

/** Load a page ahead in full, not just its outline. */
const FULL = { kind: "full" } as Parameters<ReturnType<typeof useRouter>["prefetch"]>[1];

/** The section a list address belongs to. */
function sectionOf(url: string): PhoneSection {
  const q = new URLSearchParams(url.split("?")[1] ?? "");
  const tab = q.get("tab");
  if (q.get("menu") || tab === "watch") return "menu";
  return !tab ? "today" : tab === "themes" ? "themes" : "setups";
}

/**
 * From a chart opened off a list in this same page: going back to that list steps back in history, so
 * the phone's Back button doesn't walk through every chart opened on the way.
 */
function backInstead(e: React.MouseEvent, id: PhoneSection) {
  try {
    const from = window.sessionStorage.getItem(BACK_KEY);
    const first = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.name ?? "";
    if (!from || first.includes("/chart/") || sectionOf(from) !== id || window.history.length < 2) return;
    window.sessionStorage.removeItem(BACK_KEY);
    e.preventDefault();
    backToPage();
  } catch {
    // the link opens the list as usual
  }
}

/**
 * Phones: the app's bottom bar, a pane of glass with one highlight that slides to the open section and
 * follows a finger drawn along the bar, opening the section it is let go on. Each item
 * is a button (`on`) or a link (`href`, from pages that aren't the screener, such as the chart).
 */
export function PhoneNav({
  section,
  showThemes,
  on,
  hrefs,
  leaving = NONE,
  again,
}: {
  section: PhoneSection | null;
  /** Members see Themes when the admin shows it to them. */
  showThemes: boolean;
  /** On the screener: what each item does. */
  on?: Partial<Record<PhoneSection, () => void>>;
  /** Elsewhere: where each item goes. */
  hrefs?: Partial<Record<PhoneSection, string>>;
  /** `on` items that open another page: they act on the finished tap, with the wait shown. */
  leaving?: PhoneSection[];
  /** The open section's item tapped again, where there is nothing to scroll (the chart goes to its latest candle). */
  again?: () => void;
}) {
  const router = useRouter();
  // Another page takes a moment to arrive: the tapped item lights up as the finger lands, and once the tap
  // is made a plain loading screen covers the old page. This bar goes away with the old page.
  const [tapped, setTapped] = useState<PhoneSection | null>(null);
  const [going, setGoing] = useState(false);
  const undo = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(undo.current), []);
  const settle = () => {
    setTapped(null);
    setGoing(false);
  };
  /** Another tap while a page is on its way: that page is called off (the router drops it for a newer step). */
  const callOff = () => {
    clearTimeout(undo.current);
    settle();
    document.documentElement.classList.remove("ct-going");
    replaceUrl(window.location.pathname + window.location.search);
  };
  // `url`: the list pages are light, so they start loading here.
  const press = (id: PhoneSection, url?: string) => {
    setTapped(id);
    if (url) router.prefetch(url, FULL);
    clearTimeout(undo.current);
    undo.current = setTimeout(settle, 700); // the finger slid off: no tap followed
  };
  /** As in any app: the open section's item, tapped again, goes to the top. True when that was the tap's work. */
  const toTop = (id: PhoneSection) => {
    if (section !== id) return false;
    const menu = document.querySelector<HTMLElement>(".pmenu");
    const box = menu ?? document.scrollingElement;
    if (!menu && again) again();
    else if (box && box.scrollTop > 4) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // From far down a long list: the last stretch only, so it is quick.
      if (box.scrollTop > window.innerHeight * 3) box.scrollTop = window.innerHeight * 3;
      box.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    } else return Boolean(menu);
    return true;
  };
  const leave = (id: PhoneSection) => {
    setTapped(id);
    setGoing(true);
    clearTimeout(undo.current);
    undo.current = setTimeout(settle, 8000); // no connection: back to the page as it was
  };
  // The pages this bar leads to are ready before they are asked for (light pages, without data; the
  // router keeps each for five minutes), so leaving never waits for the server.
  const ahead = hrefs ? Object.values(hrefs).join(" ") : "";
  useEffect(() => {
    if (!ahead || !window.matchMedia("(max-width: 759px)").matches) return;
    const t = setTimeout(() => ahead.split(" ").forEach((url) => router.prefetch(url, FULL)), 300);
    return () => clearTimeout(t);
  }, [ahead, router]);
  const items: { id: PhoneSection; label: string; icon: (active: boolean) => React.ReactNode }[] = [
    { id: "today", label: "Today", icon: (a) => <TodayIcon strokeWidth={a ? 2.2 : 1.8} /> },
    { id: "setups", label: "Stocks", icon: (a) => <SetupsIcon strokeWidth={a ? 2.2 : 1.8} /> },
    { id: "chart", label: "Chart", icon: (a) => <ChartIcon strokeWidth={a ? 2.2 : 1.8} /> },
    ...(showThemes ? [{ id: "themes" as const, label: "Themes", icon: (a: boolean) => <ThemesIcon strokeWidth={a ? 2.2 : 1.8} /> }] : []),
    { id: "menu", label: "Menu", icon: (a) => <MenuIcon strokeWidth={a ? 2.2 : 1.8} /> },
  ];
  const bar = useRef<HTMLElement>(null);
  const [under, setUnder] = useState<number | null>(null);
  const drag = useRef<{ x: number; moving: boolean; over: number } | null>(null);
  const dragged = useRef(false);
  const at = items.findIndex((i) => i.id === (tapped ?? section));
  const lift = () => {
    drag.current = null;
    setUnder(null);
    bar.current?.removeAttribute("data-held");
    bar.current?.style.removeProperty("--x");
  };
  const onDown = (e: React.PointerEvent) => {
    bar.current?.setAttribute("data-live", "");
    dragged.current = false;
    if (e.pointerType !== "mouse" && e.isPrimary) drag.current = { x: e.clientX, moving: false, over: -1 };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const nav = bar.current;
    if (!d || !nav || !e.isPrimary) return;
    if (!d.moving) {
      if (Math.abs(e.clientX - d.x) < 10) return;
      d.moving = true;
      nav.setAttribute("data-held", "");
      // A section that was only about to open waits for where the finger ends up.
      clearTimeout(undo.current);
      setTapped(null);
    }
    const r = nav.getBoundingClientRect();
    const one = (r.width - 8) / items.length;
    const x = Math.max(0, Math.min(r.width - 8 - one, e.clientX - r.left - 4 - one / 2));
    nav.style.setProperty("--x", `${x}px`);
    const over = Math.round(x / one);
    if (over === d.over) return;
    d.over = over;
    setUnder(over);
    playIcon(nav.querySelectorAll(".pnav-item > svg")[over], items[over].id);
  };
  const onUp = () => {
    const d = drag.current;
    lift();
    if (!d?.moving) return;
    dragged.current = true;
    setTimeout(() => (dragged.current = false), 400);
    // As a tap on that section; let go on the open one, nothing happens.
    if (items[d.over] && items[d.over].id !== section) bar.current?.querySelectorAll<HTMLElement>(".pnav-item")[d.over]?.click();
  };
  return (
    <>
    {going && (
      <div className="pnav-wait" role="status">
        <span className="sr-only">Loading</span>
      </div>
    )}
    <nav
      ref={bar}
      className="pnav"
      aria-label="Sections"
      style={{ "--n": items.length, "--i": at } as React.CSSProperties}
      onPointerDownCapture={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={lift}
      // The browser's own click after a drag belongs to where the finger landed, not where it was let go.
      onClickCapture={(e) => {
        bar.current?.setAttribute("data-live", "");
        if (!dragged.current || !e.nativeEvent.isTrusted) return;
        dragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {at >= 0 && <span className="pnav-lens" aria-hidden="true" />}
      {items.map(({ id, label, icon }, i) => {
        const active = (tapped ?? section) === id;
        const href = hrefs?.[id];
        const play = (e: React.SyntheticEvent) => {
          if (!active) playIcon(e.currentTarget.querySelector("svg"), id);
        };
        const common = { className: "pnav-item", "aria-label": label, title: label, "aria-current": active ? ("page" as const) : undefined, "data-under": under === i || undefined };
        return href ? (
          <Link
            key={id}
            href={href}
            prefetch={false}
            {...common}
            onPointerDown={(e) => {
              if (e.pointerType === "mouse") return;
              play(e);
              press(id, href);
            }}
            onPointerCancel={settle}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              if (going && section === id) {
                callOff();
                return e.preventDefault();
              }
              if (toTop(id)) {
                clearTimeout(undo.current);
                setTapped(null);
                return e.preventDefault();
              }
              play(e);
              leave(id);
              backInstead(e, id);
            }}
          >
            {icon(active)}
            <span className="pnav-label">{label}</span>
          </Link>
        ) : (
          <button
            key={id}
            type="button"
            {...common}
            // Touch: switch the moment the finger lands, as app tab bars do; the click is then a no-op.
            onPointerDown={(e) => {
              if (e.pointerType === "mouse" || section === id) return;
              play(e);
              if (leaving.includes(id)) return press(id);
              if (going) callOff();
              on?.[id]?.();
            }}
            onPointerCancel={leaving.includes(id) ? settle : undefined}
            onClick={(e) => {
              // Tapped again while its page is on the way: it is coming. Another section: that page is called off.
              if (going && leaving.includes(id)) return;
              if (going) callOff();
              else if (toTop(id)) return;
              play(e);
              if (leaving.includes(id)) leave(id);
              on?.[id]?.();
            }}
          >
            {icon(active)}
            <span className="pnav-label">{label}</span>
          </button>
        );
      })}
    </nav>
    </>
  );
}
