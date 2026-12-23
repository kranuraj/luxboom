"use client";

import Link from "next/link";
import {
  Columns2,
  Columns3,
  LayoutGrid,
  Rows3,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { miniCharts } from "@/app/chart/actions";
import { openAsNewTabLink, openChartWindow, pickChart } from "@/components/ChartPicker";
import { WatchStar } from "@/components/WatchStar";
import { isDemo } from "@/lib/config";
import { rememberListFrom } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { MINI_BATCH, type MiniChart } from "@/lib/chart/mini";

export type MiniItem = {
  exchange: string;
  symbol: string;
  name?: string;
  note?: string;
};
export type ViewMode = "table" | "grid";

// ── Table / Grid: every visit starts on the table (lighter); a grid picked stays for this visit only,
//    and goes back to the table after an hour away. ──

const VIEW_KEY = "lb:screener-view";
const VIEW_EVENT = "lb:screener-view";
const VIEW_TTL_MS = 60 * 60 * 1000;

export function useViewMode(): [ViewMode, (v: ViewMode) => void] {
  const [view, setView] = useState<ViewMode>("table");
  useEffect(() => {
    try {
      window.localStorage.removeItem(VIEW_KEY); // the old, permanent choice
      // A chart opened in a new tab goes back to the view it was opened from.
      const [v, at] = (window.sessionStorage.getItem(VIEW_KEY) ?? window.localStorage.getItem(`${VIEW_KEY}-last`) ?? "").split(
        "|",
      );
      if (v === "grid" && Date.now() - Number(at) < VIEW_TTL_MS) {
        setView("grid");
        window.sessionStorage.setItem(VIEW_KEY, `grid|${Date.now()}`); // still in use: the hour starts again
      }
    } catch {
      // storage blocked: the table
    }
    const on = (e: Event) => setView((e as CustomEvent<ViewMode>).detail);
    window.addEventListener(VIEW_EVENT, on);
    return () => window.removeEventListener(VIEW_EVENT, on);
  }, []);
  const set = (v: ViewMode) => {
    try {
      window.sessionStorage.setItem(VIEW_KEY, `${v}|${Date.now()}`);
      window.localStorage.setItem(`${VIEW_KEY}-last`, `${v}|${Date.now()}`);
    } catch {
      // not remembered
    }
    window.dispatchEvent(new CustomEvent<ViewMode>(VIEW_EVENT, { detail: v }));
  };
  return [view, set];
}

const COLS_KEY = "lb:grid-cols";
const COLS_EVENT = "lb:grid-cols";

/** Desktop: 2 or 3 charts in a row (phones always show 1). */
export function useGridCols(): [2 | 3, (n: 2 | 3) => void] {
  const [cols, setCols] = useState<2 | 3>(3);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(COLS_KEY) === "2") setCols(2);
    } catch {
      // storage blocked: 3
    }
    const on = (e: Event) => setCols((e as CustomEvent<2 | 3>).detail);
    window.addEventListener(COLS_EVENT, on);
    return () => window.removeEventListener(COLS_EVENT, on);
  }, []);
  const set = (n: 2 | 3) => {
    try {
      window.localStorage.setItem(COLS_KEY, String(n));
    } catch {
      // not remembered
    }
    window.dispatchEvent(new CustomEvent<2 | 3>(COLS_EVENT, { detail: n }));
  };
  return [cols, set];
}

// ── What the small charts show: each member's own choice, on this device ──
export type MiniPrefs = { ema: boolean; aura: boolean };
const PREFS_KEY = "lb_mini_prefs";
const PREFS_EVENT = "lb:mini-prefs";
const DEFAULT_PREFS: MiniPrefs = { ema: true, aura: true };
function readPrefs(): MiniPrefs {
  try {
    return {
      ...DEFAULT_PREFS,
      ...(JSON.parse(
        window.localStorage.getItem(PREFS_KEY) ?? "{}",
      ) as Partial<MiniPrefs>),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}
export function useMiniPrefs(): [MiniPrefs, (p: MiniPrefs) => void] {
  const [prefs, setPrefs] = useState<MiniPrefs>(DEFAULT_PREFS);
  useEffect(() => {
    setPrefs(readPrefs());
    const on = (e: Event) => setPrefs((e as CustomEvent<MiniPrefs>).detail);
    window.addEventListener(PREFS_EVENT, on);
    return () => window.removeEventListener(PREFS_EVENT, on);
  }, []);
  const set = (p: MiniPrefs) => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(p));
    } catch {
      // not remembered
    }
    window.dispatchEvent(
      new CustomEvent<MiniPrefs>(PREFS_EVENT, { detail: p }),
    );
  };
  return [prefs, set];
}

/** Grid view: what the small charts show (EMAs, LuxSuper channel). */
function MiniSettings() {
  const [prefs, setPrefs] = useMiniPrefs();
  const [open, setOpen] = useState<{ top: number; right: number } | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !box.current?.contains(e.target as Node) &&
            !pop.current?.contains(e.target as Node)
      )
        setOpen(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    const shut = () => setOpen(null);
    window.addEventListener("resize", shut);
    return () => {
      window.removeEventListener("resize", shut);
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <span className="mini-settings" ref={box}>
      <button
        type="button"
        className="mini-settings-btn"
        aria-expanded={!!open}
        aria-label="What the charts show"
        title="What the charts show"
        onClick={(e) => {
          // Fixed on the page, so the filter row's sideways scrolling (phones) never clips it.
          const r = e.currentTarget.getBoundingClientRect();
          setOpen(
            open
              ? null
              : {
                  top: r.bottom + 6,
                  right: Math.max(8, window.innerWidth - r.right),
                },
          );
        }}
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <span
            ref={pop}
            className="mini-settings-pop"
            role="group"
            aria-label="Small charts show"
            style={{ top: open.top, right: open.right }}
          >
            <label>
              <input
                type="checkbox"
                checked={prefs.ema}
                onChange={(e) => setPrefs({ ...prefs, ema: e.target.checked })}
              />{" "}
              EMAs
            </label>
            <label>
              <input
                type="checkbox"
                checked={prefs.aura}
                onChange={(e) => setPrefs({ ...prefs, aura: e.target.checked })}
              />{" "}
              LuxSuper channel
            </label>
          </span>,
          document.body,
        )}
    </span>
  );
}

export function ViewToggle({
  view,
  onChange,
}: {
  view: ViewMode;
  onChange: (v: ViewMode) => void;
}) {
  const [cols, setCols] = useGridCols();
  const desktop = () => window.matchMedia("(min-width: 900px)").matches;
  // Charts: a tap shows them; on a computer each further tap switches 3 ↔ 2 in a row (phones: always 1).
  const GridIcon = cols === 2 ? Columns2 : Columns3;
  return (
    <>
      <span className="view-toggle" role="group" aria-label="Show as">
        <button
          type="button"
          aria-pressed={view === "table"}
          onClick={() => onChange("table")}
          title="Table"
        >
          <Rows3 size={16} aria-hidden="true" />
          <span className="sr-only">Table</span>
        </button>
        <button
          type="button"
          aria-pressed={view === "grid"}
          onClick={() =>
            view === "grid"
              ? desktop() && setCols(cols === 3 ? 2 : 3)
              : onChange("grid")
          }
          title={`Charts, ${cols} in a row (tap again to switch)`}
        >
          <GridIcon size={16} aria-hidden="true" className="vt-cols" />
          <LayoutGrid size={16} aria-hidden="true" className="vt-phone" />
          <span className="sr-only">Charts, {cols} in a row</span>
        </button>
      </span>
      {view === "grid" && <MiniSettings />}
    </>
  );
}

// ── Loading: only cards near the screen, a few stocks per request ──

type Result = MiniChart | "none" | "limited" | "off";
const results = new Map<string, Result>();
const waiting = new Map<string, Set<(r: Result) => void>>();
let queue: { key: string; exchange: string; symbol: string; tf: string }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let inFlight = 0;
const keyOf = (ex: string, sym: string, tf: string) => `${ex}:${sym}:${tf}`;

function settle(key: string, r: Result) {
  if (r !== "limited") results.set(key, r);
  waiting.get(key)?.forEach((f) => f(r));
  waiting.delete(key);
  while (results.size > 400)
    results.delete(results.keys().next().value as string);
}

function flush() {
  timer = null;
  while (queue.length && inFlight < 3) {
    const head = queue[0];
    const batch = queue
      .filter((q) => q.exchange === head.exchange && q.tf === head.tf)
      .slice(0, MINI_BATCH);
    queue = queue.filter((q) => !batch.includes(q));
    inFlight++;
    const q = new URLSearchParams({ ex: head.exchange, tf: head.tf, s: batch.map((b) => b.symbol).join(",") });
    fetch(`/chart/minis?${q}`, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`minis ${r.status}`);
        return r.json() as Promise<Awaited<ReturnType<typeof miniCharts>>>;
      })
      .then((res) => {
        if (!res.ok)
          return batch.forEach((b) =>
            settle(b.key, res.reason === "bad" ? "none" : res.reason),
          );
        const got = new Map(res.charts.map((c) => [c.symbol, c]));
        batch.forEach((b) => settle(b.key, got.get(b.symbol) ?? "none"));
      })
      .catch(() => batch.forEach((b) => settle(b.key, "none")))
      .finally(() => {
        inFlight--;
        if (queue.length && !timer) timer = setTimeout(flush, 0);
      });
  }
}

function request(
  exchange: string,
  symbol: string,
  tf: string,
  done: (r: Result) => void,
) {
  const key = keyOf(exchange, symbol, tf);
  const hit = results.get(key);
  if (hit) return (done(hit), () => undefined);
  const set = waiting.get(key) ?? new Set();
  set.add(done);
  if (!waiting.has(key)) {
    waiting.set(key, set);
    queue.push({ key, exchange, symbol, tf });
    if (!timer) timer = setTimeout(flush, 30);
  }
  return () => {
    set.delete(done);
    // Scrolled past before it was asked for: not needed any more.
    if (!set.size) {
      waiting.delete(key);
      queue = queue.filter((q) => q.key !== key);
    }
  };
}

// ── Drawing ──

const EMA = ["#808080", "#5C9DF6", "#66BB6B", "#F77C80"];

function draw(
  cv: HTMLCanvasElement,
  m: MiniChart,
  rsBg = false,
  prefs: MiniPrefs = DEFAULT_PREFS,
) {
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (!w || !h) return;
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const g = cv.getContext("2d");
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const css = getComputedStyle(cv);
  const dark = css.getPropertyValue("--mini-dark").trim() === "1";
  // LuxBoom's candle colours, as on the chart (palette.ts vol): volume high / normal / low, up or down.
  const VOL: Record<string, string> = {
    Hu: dark ? "#4f7cf5" : "#1948CD",
    Hd: dark ? "#d8414d" : "#B22833",
    Nu: "#66BB6B",
    Nd: "#F85260",
    Lu: dark ? "#3e6e45" : "#A5D6A7",
    Ld: dark ? "#9a6a2a" : "#FFB74D",
  };
  const purple = dark ? "#c45ad6" : "#9C27B0"; // the chart's breakout purple (palette.ts)
  const breakoutBars = new Set(m.breakouts.map(([i]) => i));
  const n = m.c.length;
  if (!n) return;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    lo = Math.min(lo, m.l[i]);
    hi = Math.max(hi, m.h[i]);
  }
  const pad = (hi - lo) * 0.08 || 1;
  lo -= pad;
  hi += pad;
  const right = 4;
  const step = (w - right) / n;
  const x = (i: number) => i * step + step / 2;
  const y = (v: number) => h - ((v - lo) / (hi - lo)) * h;
  const body = Math.max(1, step * 0.7);
  // RS tab: LuxRS's green background behind the candles on the same days, in the chart's colour.
  if (rsBg && m.bg) {
    g.fillStyle = dark ? "rgba(166,234,166,0.10)" : "rgba(166,234,166,0.20)";
    for (let i = 0; i < n; i++) {
      if (m.bg[i] !== "1") continue;
      let j = i;
      while (j + 1 < n && m.bg[j + 1] === "1") j++;
      g.fillRect(i * step, 0, (j - i + 1) * step, h);
      i = j;
    }
  }
  // LuxSuper's channel, as on the chart: a soft purple band with thin edges.
  if (prefs.aura && m.sh && m.sl) {
    const { sh, sl } = m;
    const runs: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      if (sh[i] == null || sl[i] == null) continue;
      let j = i;
      while (j + 1 < n && sh[j + 1] != null && sl[j + 1] != null) j++;
      runs.push([i, j]);
      i = j;
    }
    for (const [a, b] of runs) {
      g.beginPath();
      for (let i = a; i <= b; i++)
        g[i === a ? "moveTo" : "lineTo"](x(i), y(sh[i]!));
      for (let i = b; i >= a; i--) g.lineTo(x(i), y(sl[i]!));
      g.closePath();
      g.fillStyle = dark ? "#7c4dff1f" : "#7c4dff14";
      g.fill();
      g.strokeStyle = dark ? "#7c4dff59" : "#7c4dff40";
      g.lineWidth = 1;
      for (const s of [sh, sl]) {
        g.beginPath();
        for (let i = a; i <= b; i++)
          g[i === a ? "moveTo" : "lineTo"](x(i), y(s[i]!));
        g.stroke();
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const rise = m.c[i] >= m.o[i];
    const key = m.vol?.[i];
    g.fillStyle = g.strokeStyle = breakoutBars.has(i)
      ? purple
      : key
        ? VOL[key]
        : rise
          ? VOL.Nu
          : VOL.Nd;
    g.lineWidth = 1;
    const cx = Math.round(x(i)) + 0.5;
    g.beginPath();
    g.moveTo(cx, y(m.h[i]));
    g.lineTo(cx, y(m.l[i]));
    g.stroke();
    const top = y(Math.max(m.o[i], m.c[i]));
    g.fillRect(
      cx - body / 2,
      top,
      body,
      Math.max(1, y(Math.min(m.o[i], m.c[i])) - top),
    );
  }
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  if (prefs.ema)
    m.ema.forEach((s, k) => {
      g.strokeStyle = EMA[k];
      g.lineWidth = 1.2;
      g.beginPath();
      let on = false;
      s.forEach((v, i) => {
        if (v == null) return (on = false);
        if (on) g.lineTo(x(i), y(v));
        else (g.moveTo(x(i), y(v)), (on = true));
      });
      g.stroke();
    });
  g.restore();
  const dot = (i: number, v: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x(i), y(v), 2.6, 0, Math.PI * 2);
    g.fill();
  };
  m.green.forEach(([i, d, v]) =>
    dot(i, v, d ? (dark ? "#3fa648" : "#227728") : "#81C784"),
  );
  m.red.forEach(([i, d, v]) => dot(i, v, d ? "#F85260" : "#FBA1A4"));
  g.fillStyle = purple;
  m.breakouts.forEach(([i, v]) => {
    const cx = x(i);
    const cy = y(v);
    g.beginPath();
    g.moveTo(cx, cy - 4);
    g.lineTo(cx + 4, cy);
    g.lineTo(cx, cy + 4);
    g.lineTo(cx - 4, cy);
    g.closePath();
    g.fill();
  });
}

/** Desktop: the full LuxChart in a new window. Phones: the usual chart picker. */
function openChart(
  e: React.MouseEvent,
  exchange: string,
  symbol: string,
  tf: "D" | "W",
) {
  if (!window.matchMedia("(min-width: 900px)").matches)
    return pickChart(e, exchange, symbol, tf);
  if (
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey
  )
    return;
  rememberListFrom(e.currentTarget as Element, exchange, symbol);
  const url = chartUrl(exchange, symbol, tf);
  if (openAsNewTabLink(e, url)) return;
  e.preventDefault();
  e.stopPropagation();
  openChartWindow(url);
}

function MiniCard({
  item,
  tf,
  rsBg,
}: {
  item: MiniItem;
  tf: "D" | "W";
  rsBg?: boolean;
}) {
  const [prefs] = useMiniPrefs();
  const box = useRef<HTMLLIElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [res, setRes] = useState<Result | null>(
    () => results.get(keyOf(item.exchange, item.symbol, tf)) ?? null,
  );

  useEffect(() => {
    if (res) return;
    const el = box.current;
    if (!el) return;
    let cancel: (() => void) | null = null;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !cancel)
          cancel = request(item.exchange, item.symbol, tf, setRes);
        else if (!e.isIntersecting && cancel) (cancel(), (cancel = null));
      },
      // Well ahead of the screen (about 4–6 cards on a phone), so they are ready by the time they scroll in
      // and arrive in fuller batches (fewer requests).
      { rootMargin: "1200px 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancel?.();
    };
  }, [res, item.exchange, item.symbol, tf]);

  useEffect(() => {
    const c = cv.current;
    if (!c || !res || typeof res === "string") return;
    const paint = () => draw(c, res, rsBg, prefs);
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    // Theme switches (the page's own switch and the system's).
    const mo = new MutationObserver(paint);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", paint);
    return () => {
      ro.disconnect();
      mo.disconnect();
      mq.removeEventListener("change", paint);
    };
  }, [res, prefs]); // eslint-disable-line react-hooks/exhaustive-deps

  const href = chartUrl(item.exchange, item.symbol, tf);
  const last = res && typeof res !== "string" ? res : null;
  const chg =
    last && last.c.length > 1
      ? (last.c[last.c.length - 1] / last.c[last.c.length - 2] - 1) * 100
      : null;
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
    <li
      ref={box}
      className="mini-card"
      onClick={(e) => openChart(e, item.exchange, item.symbol, tf)}
    >
      <div className="mini-head">
        <Link
          className="symbol"
          href={href}
          prefetch={false}
          onClick={(e) => openChart(e, item.exchange, item.symbol, tf)}
        >
          {item.symbol}
        </Link>
        <WatchStar demo={isDemo} exchange={item.exchange} symbol={item.symbol} />
        {item.note && <span className="mini-note">{item.note}</span>}
        {last && (
          <span className="mini-price">
            {last.c[last.c.length - 1].toLocaleString("en-IN", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
            {chg != null && (
              <span className={chg >= 0 ? "up" : "down"}>
                {" "}
                {chg >= 0 ? "+" : ""}
                {chg.toFixed(2)}%
              </span>
            )}
          </span>
        )}
      </div>
      {item.name && item.name !== item.symbol && (
        <div className="mini-name">{item.name}</div>
      )}
      <div className="mini-plot">
        {last ? (
          <canvas
            ref={cv}
            aria-label={`${item.symbol} chart with LuxBoom`}
            role="img"
          />
        ) : res === "limited" ? (
          <p className="mini-msg">Chart limit reached for this hour.</p>
        ) : res === "off" ? (
          <p className="mini-msg">Charts are switched off for now.</p>
        ) : res === "none" ? (
          <p className="mini-msg">No chart yet.</p>
        ) : (
          <span className="mini-wait" aria-label="Loading" />
        )}
      </div>
    </li>
  );
}

/** The screener's stocks as small charts with LuxBoom; each loads when it scrolls near the screen. */
export function MiniChartGrid({
  items,
  tf,
  label,
  rsBg,
}: {
  items: MiniItem[];
  tf: "D" | "W";
  label: string;
  /** Shade LuxRS's green background days (RS tab). */ rsBg?: boolean;
}) {
  // One card per stock (a stock can appear on several days).
  const seen = new Set<string>();
  const unique = items.filter((i) => {
    const k = `${i.exchange}:${i.symbol}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
  const [cols] = useGridCols();
  return (
    <ul className="mini-grid" data-cols={cols} aria-label={label}>
      {unique.map((i) => (
        <MiniCard
          key={`${i.exchange}:${i.symbol}:${tf}`}
          item={i}
          tf={tf}
          rsBg={rsBg}
        />
      ))}
    </ul>
  );
}
