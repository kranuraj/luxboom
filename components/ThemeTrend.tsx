"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { shortDate } from "@/lib/dates";
import { stillness, useSlide } from "@/lib/motion";
import { curve } from "@/lib/theme-stage";
import { pct, tone } from "@/lib/theme-words";
import type { Theme } from "@/lib/themes";

/** A theme's strength over the last sessions, as a small line. */
export function TrendSpark({ theme: t }: { theme: Theme }) {
  const v = (t.trail ?? []).flatMap((p) => (p.v == null ? [] : [p.v]));
  if (v.length < 2) return <span className="theme-dash">–</span>;
  // At least 20 points tall, so a flat line looks flat.
  const mid = (Math.max(...v) + Math.min(...v)) / 2;
  const half = Math.max(10, (Math.max(...v) - Math.min(...v)) / 2);
  return (
    <svg className="trend-spark" data-state={t.state} viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label={`Strength from ${v[0]} to ${v.at(-1)} over ${v.length} sessions`}>
      <path d={curve(v.map((x, i) => ({ x: (i / (v.length - 1)) * 100, y: 15 - ((x - mid) / half) * 13 })))} />
    </svg>
  );
}

type Mode = "strength" | "nifty" | "rank";
type Point = { when: string; v: number };

/** The opened theme's chart: slide along it and the figure follows. */
export function ThemeChart({ theme: t, total }: { theme: Theme; total: number }) {
  const modes = useMemo(() => {
    const trail = t.trail ?? [];
    const weeks = t.rankHistory ?? [];
    const out: { mode: Mode; label: string; what: string; points: Point[] }[] = [
      { mode: "strength", label: "Strength", what: `of 100 in strength`, points: trail.flatMap((p) => (p.v == null ? [] : [{ when: shortDate(p.d), v: p.v }])) },
      { mode: "nifty", label: "vs Nifty", what: "against Nifty 50 over 1 month", points: trail.map((p) => ({ when: shortDate(p.d), v: p.x })) },
      {
        mode: "rank",
        label: "Rank",
        what: `of ${total} themes`,
        points: weeks.flatMap((r, i) => (r == null ? [] : [{ when: i === weeks.length - 1 ? "now" : `${weeks.length - 1 - i} week${weeks.length - 1 - i === 1 ? "" : "s"} ago`, v: r }])),
      },
    ];
    return out.filter((m) => m.points.length > 1);
  }, [t, total]);
  const [mode, setMode] = useState<Mode>("strength");
  const [at, setAt] = useState<number | null>(null);
  const switcher = useRef<HTMLDivElement>(null);
  useSlide(switcher);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const fill = useId();
  const now = modes.find((m) => m.mode === mode) ?? modes[0];
  if (!now) return null;

  const H = 190;
  const v = now.points.map((p) => p.v);
  const flip = now.mode === "rank"; // first place on top
  let [low, high] = [Math.min(...v), Math.max(...v)];
  if (now.mode === "nifty") [low, high] = [Math.min(low, 0), Math.max(high, 0)];
  const room = Math.max(high - low, now.mode === "nifty" ? 2 : 10) * 0.14;
  [low, high] = [low - room, high + room];
  const x = (i: number) => 6 + (i / (v.length - 1)) * Math.max(1, w - 12);
  const y = (n: number) => 8 + (flip ? (n - low) / (high - low) : 1 - (n - low) / (high - low)) * (H - 16);
  const line = curve(v.map((n, i) => ({ x: x(i), y: y(n) })));
  const i = Math.min(at ?? v.length - 1, v.length - 1);
  const figure = (n: number) => (now.mode === "nifty" ? pct(n, 1) : now.mode === "rank" ? `#${n}` : String(n));
  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(v.length - 1, Math.round(((e.clientX - r.left - 6) / Math.max(1, r.width - 12)) * (v.length - 1)))));
  };

  return (
    <figure className="theme-figure" data-state={t.state} style={{ margin: 0 }}>
      <div className="theme-chart-top">
        <figcaption>
          <p className={`theme-chart-now ${now.mode === "nifty" ? `tone-${tone(v[i])}` : ""}`}>{figure(v[i])}</p>
          <p className="theme-chart-when">
            {now.what}, {i === v.length - 1 ? "now" : now.points[i].when}
          </p>
        </figcaption>
        <div className="segmented theme-chart-modes" role="group" aria-label="Chart of" ref={switcher}>
          {modes.map((m) => (
            <button key={m.mode} type="button" aria-pressed={m.mode === now.mode} onClick={() => setMode(m.mode)}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="theme-chart" ref={box} onPointerMove={scrub} onPointerDown={scrub} onPointerLeave={() => setAt(null)}>
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label={`${now.label}: from ${figure(v[0])}, ${now.points[0].when}, to ${figure(v.at(-1)!)} now`}>
            <defs>
              <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--state)" stopOpacity="0.24" />
                <stop offset="1" stopColor="var(--state)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {now.mode === "nifty" && <line className="zero" x1={0} x2={w} y1={y(0)} y2={y(0)} />}
            <path className="area" d={`${line}L${x(v.length - 1)},${H}L${x(0)},${H}Z`} fill={`url(#${fill})`} />
            <path key={now.mode} className="line" d={line} pathLength={1} />
            {at != null && <line className="rule" x1={x(i)} x2={x(i)} y1={0} y2={H} />}
            <circle className="knob" cx={x(i)} cy={y(v[i])} r={6} />
          </svg>
        )}
      </div>
    </figure>
  );
}

/** Grows open and folds away. What is already open when the page loads is simply there. */
export function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(open);
  const el = useRef<HTMLDivElement>(null);
  const was = useRef(open);
  if (open && !shown) setShown(true);
  useLayoutEffect(() => {
    if (was.current === open) return;
    was.current = open;
    const box = el.current;
    if (!box || stillness()) {
      if (!open) setShown(false);
      return;
    }
    const tall = `${box.scrollHeight}px`;
    const steps = [
      { height: "0px", opacity: 0 },
      { height: tall, opacity: 1 },
    ];
    const run = box.animate(open ? steps : steps.reverse(), { duration: open ? 420 : 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: open ? "none" : "forwards" }); // closed, it stays closed until it is taken away
    if (!open) run.onfinish = () => setShown(false);
    return () => run.cancel();
  }, [open]);
  if (!shown) return null;
  return (
    <div className="theme-reveal" ref={el} inert={!open}>
      {children}
    </div>
  );
}
