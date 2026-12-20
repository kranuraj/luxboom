"use client";

import { ChartCandlestick, ExternalLink } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isDemo, type ChartLink } from "@/lib/config";
import { rememberListFrom } from "@/lib/chart/list";
import { chartUrl, tradingViewUrl } from "@/lib/chart/url";

type Pick = { exchange: string; symbol: string; tf: "D" | "W"; x: number; y: number };

const EVENT = "lb:chart-pick";

// The admin's choice (Settings → Charts); both until the settings have loaded.
let links: ChartLink[] = ["lux", "tv"];
export function setChartLinks(next: ChartLink[]) {
  links = next.length ? next : ["lux", "tv"];
}

/** The member's own choice (Profile → Charts), kept on this device: LuxChart unless they pick TradingView. */
export type ChartChoiceValue = "lux" | "tv";
const CHOICE_KEY = "lb_chart_open";
export function readChartChoice(): ChartChoiceValue {
  try {
    return window.localStorage.getItem(CHOICE_KEY) === "tv" ? "tv" : "lux";
  } catch {
    return "lux";
  }
}
export function writeChartChoice(v: ChartChoiceValue) {
  try {
    window.localStorage.setItem(CHOICE_KEY, v);
  } catch {
    // private mode
  }
}

/**
 * Opens a stock's chart. With both charts on, asks which one; with one on, opens it straight away
 * (in a new tab). Ctrl / Cmd / middle click keep the link's normal behaviour.
 */
/** The list a phone chart was opened from (so the bottom bar can go back to it, see PhoneNav). */
export const BACK_KEY = "lb_back_to";

// The app's own page change (set by ChartPicker, mounted once in the layout).
let go: ((url: string) => void) | null = null;

/**
 * A new tab on computers. Phones and the installed app open LuxChart in the same page: a new tab there
 * loaded the whole site again for every chart, and the tabs piled up behind the app.
 */
const isPhone = () => window.matchMedia("(max-width: 720px), (display-mode: standalone) and (pointer: coarse)").matches;

/**
 * Computers, a click on a link to this very chart: the link itself opens it in a new tab, as a
 * right-click → "Open in new tab" would. Browsers never block that, while a scripted window.open can be
 * stopped by a pop-up blocker (clicks then did nothing). True when the link will open it.
 */
export function openAsNewTabLink(e: React.MouseEvent, url: string): boolean {
  const a = e.currentTarget;
  if (!(a instanceof HTMLAnchorElement) || isPhone() || !url.startsWith("/")) return false;
  if (new URL(a.href, window.location.href).pathname !== new URL(url, window.location.href).pathname) return false;
  // Next.js leaves a link with a target to the browser.
  a.target = "_blank";
  a.rel = "noopener";
  a.href = url;
  e.stopPropagation();
  return true;
}

export function openChartWindow(url: string) {
  if (isPhone() && go && url.startsWith("/")) {
    try {
      window.sessionStorage.setItem(BACK_KEY, window.location.pathname + window.location.search);
    } catch {
      // private mode: the bottom bar then opens the list afresh
    }
    // A plain screen at once, so the tap answers straight away (cleared when the chart page shows).
    document.documentElement.classList.add("ct-going");
    window.setTimeout(() => document.documentElement.classList.remove("ct-going"), 8000);
    go(url);
  }
  else window.open(url, "_blank", "noopener");
}

export function pickChart(e: React.MouseEvent, exchange: string, symbol: string, tf: "D" | "W" = "D") {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  // The stocks around this one, for LuxChart's next / previous.
  rememberListFrom(e.currentTarget as Element, exchange, symbol);
  // The member's own choice opens straight away; only TradingView is left when the admin has switched
  // LuxChart off for everyone (Admin → Settings → Charts).
  const choice: ChartChoiceValue = links.length === 1 && links[0] === "tv" ? "tv" : readChartChoice();
  const url = choice === "lux" ? chartUrl(exchange, symbol, tf) : tradingViewUrl(exchange, symbol);
  if (choice === "lux" && openAsNewTabLink(e, url)) return;
  e.preventDefault();
  e.stopPropagation();
  openChartWindow(url);
}

/** Mounted once in the root layout. */
export function ChartPicker() {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => document.documentElement.classList.remove("ct-going"), [path]);
  useEffect(() => {
    go = (url) => router.push(url);
    // Phones: start fetching a chart as the finger lands on a stock, before the tap ends.
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      const a = (e.target as Element | null)?.closest?.("a.symbol");
      const href = a?.getAttribute("href");
      if (href?.startsWith("/chart/") && readChartChoice() === "lux") router.prefetch(href);
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      go = null;
      document.removeEventListener("pointerdown", onDown);
    };
  }, [router]);
  const [pick, setPick] = useState<Pick | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPick = (e: Event) => {
      setPos(null);
      setPick((e as CustomEvent<Pick>).detail);
    };
    window.addEventListener(EVENT, onPick);
    // Demo build only: lets the tests play the admin's Settings → Charts choice.
    const onTest = (e: Event) => setChartLinks((e as CustomEvent<ChartLink[]>).detail);
    if (isDemo) window.addEventListener("lb:test-chart-links", onTest);
    return () => {
      window.removeEventListener(EVENT, onPick);
      window.removeEventListener("lb:test-chart-links", onTest);
    };
  }, []);

  // Just below the tapped name (above it when there's no room), kept fully on screen.
  useLayoutEffect(() => {
    const el = box.current;
    if (!pick || !el) return;
    const { width, height } = el.getBoundingClientRect();
    const m = 10;
    const left = Math.max(m, Math.min(pick.x - 24, window.innerWidth - width - m));
    const below = pick.y + 14;
    const top = below + height + m <= window.innerHeight ? below : Math.max(m, pick.y - height - 14);
    setPos({ left, top });
  }, [pick]);

  useEffect(() => {
    if (!pick) return;
    box.current?.querySelector("a")?.focus({ preventScroll: true });
    const close = () => setPick(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", close, { capture: true, passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
    };
  }, [pick]);

  if (!pick) return null;
  return (
    <div
      ref={box}
      className="chart-pick"
      role="dialog"
      aria-label={`Open ${pick.symbol}`}
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
    >
      <p className="chart-pick-title">Open {pick.symbol} in</p>
      <a href={chartUrl(pick.exchange, pick.symbol, pick.tf)} target="_blank" rel="noopener" onClick={() => setPick(null)}>
        <ChartCandlestick size={18} strokeWidth={1.9} aria-hidden="true" />
        <span>LuxChart</span>
      </a>
      <a href={tradingViewUrl(pick.exchange, pick.symbol)} target="_blank" rel="noopener noreferrer" onClick={() => setPick(null)}>
        <ExternalLink size={18} strokeWidth={1.9} aria-hidden="true" />
        <span>TradingView</span>
      </a>
    </div>
  );
}
