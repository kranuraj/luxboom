"use client";

import "./market-health.css";
import { Check, ChevronDown, X } from "lucide-react";
import { useState } from "react";
import { shortDate } from "@/lib/dates";
import type { MarketHealth as Health } from "@/lib/themes";

const W = 240;
const H = 44;
const STAGES = ["Basing", "Rising", "Topping", "Falling"];
const n = (v: number) => v.toLocaleString("en-IN");

/** Is the whole market helping breakouts? Five yes / no checks, each with its history (scanner/health.py). */
export function MarketHealth({ health: h, asOf }: { health: Health; asOf: string }) {
  // Open on computers; on phones one line, so the themes stay near the top.
  const [open, setOpen] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 760px)").matches);
  const total = Object.keys(h.checks).length;
  return (
    <details className={`market-health ${h.verdict.toLowerCase()}`} open={open} onToggle={(e) => setOpen(e.currentTarget.open)} aria-label="Market health">
      <summary className="mh-summary">
        <span className="mh-title">Market health</span>
        <span className="mh-verdict">{h.verdict}</span>
        <span className="mh-count">
          {h.good} of {total} good
        </span>
        <ChevronDown className="mh-chevron" size={16} strokeWidth={2} aria-hidden="true" />
      </summary>
      <HealthDetails health={h} asOf={asOf} />
    </details>
  );
}

/** The five checks with their history. */
export function HealthDetails({ health: h, asOf }: { health: Health; asOf: string }) {
  const last = h.days.length - 1;
  const stages = h.stages.at(-1);
  const all = stages?.reduce((a, b) => a + b, 0) ?? 0;
  const share = (v: number) => Math.round((v / all) * 100);
  return (
    <>
      <div className="mh-grid">
        <Tile good={h.checks.highs} title="52W highs vs lows">
          <Pair a={h.hi[last]} b={h.lo[last]} words={["highs", "lows"]} />
          <Bars days={h.days} a={h.hi} b={h.lo} words={["highs", "lows"]} />
        </Tile>
        <Tile good={h.checks.moves} title="Stocks up vs down">
          <Pair a={h.up[last]} b={h.dn[last]} words={["up", "down"]} />
          <Bars days={h.days} a={h.up} b={h.dn} words={["up", "down"]} />
        </Tile>
        <Tile good={h.checks.big} title="Up 4%+ vs down 4%+">
          <Pair a={h.up4[last]} b={h.dn4[last]} words={["up", "down"]} />
          <Bars days={h.days} a={h.up4} b={h.dn4} words={["up 4%+", "down 4%+"]} />
        </Tile>
        <Tile good={h.checks.above50} title="Above their 50 EMA">
          <p className="mh-value">
            <strong className={h.checks.above50 ? "up" : "down"}>{h.a50[last] ?? "—"}%</strong> <span>of stocks</span>
          </p>
          <Line days={h.days} values={h.a50} />
        </Tile>
        {stages && all > 0 && (
          <Tile good={h.checks.stages ?? false} title="Stages (weekly)">
            <p className="mh-value">
              <strong className="up">{share(stages[1])}%</strong> rising / <strong className="down">{share(stages[3])}%</strong> falling
            </p>
            <Stages weeks={h.weeks} stages={h.stages} />
            <p className="mh-key">
              {[0, 2].map((i) => (
                <span key={i} className={`s${i + 1}`}>
                  {STAGES[i]} {share(stages[i])}%
                </span>
              ))}
            </p>
          </Tile>
        )}
      </div>
      <p className="mh-foot">
        {shortDate(h.days[last] ?? asOf)}, all NSE stocks. A tick means the good side is ahead: over the last 5 sessions for the first three, now for the last two.
        Charts show {h.days.length} sessions, stages {h.stages.length} weeks.
      </p>
    </>
  );
}

function Tile({ good, title, children }: { good: boolean; title: string; children: React.ReactNode }) {
  const Icon = good ? Check : X;
  return (
    <section className="mh-tile">
      <h3>
        <span className={good ? "mh-mark good" : "mh-mark bad"}>
          <Icon size={11} strokeWidth={3} aria-hidden="true" />
          <span className="sr-only">{good ? "Good: " : "Weak: "}</span>
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Pair({ a, b, words }: { a: number; b: number; words: [string, string] }) {
  return (
    <p className="mh-value">
      <strong className="up">{n(a)}</strong> {words[0]} / <strong className="down">{n(b)}</strong> {words[1]}
    </p>
  );
}

/** One bar a session: the difference, up in green or down in red. */
function Bars({ days, a, b, words }: { days: string[]; a: number[]; b: number[]; words: [string, string] }) {
  const net = a.map((v, i) => v - b[i]);
  const top = Math.max(1, ...net);
  const low = Math.min(-1, ...net);
  const y = (v: number) => ((top - v) / (top - low)) * H;
  const step = W / days.length;
  return (
    <svg className="mh-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${words[0]} less ${words[1]}, ${days.length} sessions; ahead on ${net.filter((v) => v > 0).length}`}>
      {net.map((v, i) => (
        <rect key={days[i]} x={i * step + step * 0.12} width={step * 0.76} y={Math.min(y(0), y(v))} height={Math.max(0.6, Math.abs(y(v) - y(0)))} className={v >= 0 ? "up" : "down"}>
          <title>{`${shortDate(days[i])}: ${n(a[i])} ${words[0]}, ${n(b[i])} ${words[1]}`}</title>
        </rect>
      ))}
    </svg>
  );
}

function Line({ days, values }: { days: string[]; values: (number | null)[] }) {
  const step = W / Math.max(1, values.length - 1);
  const points = values.map((v, i) => [i * step, H - ((v ?? 0) / 100) * H, v] as const).filter(([, , v]) => v != null);
  return (
    <svg className="mh-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`From ${values[0]}% to ${values.at(-1)}% over ${days.length} sessions`}>
      <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="mid" />
      <path d={points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} className="line" />
    </svg>
  );
}

/** One column a week: the share of stocks in each stage, rising at the bottom. */
function Stages({ weeks, stages }: { weeks: string[]; stages: number[][] }) {
  const step = W / weeks.length;
  return (
    <svg className="mh-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Share of stocks in each stage over ${weeks.length} weeks`}>
      {stages.map((week, i) => {
        const sum = week.reduce((a, b) => a + b, 0) || 1;
        let from = H;
        return (
          <g key={weeks[i]}>
            <title>{`Week to ${shortDate(weeks[i])}: ${STAGES.map((s, k) => `${s} ${Math.round((week[k] / sum) * 100)}%`).join(", ")}`}</title>
            {[1, 0, 2, 3].map((k) => {
              const height = (week[k] / sum) * H;
              from -= height;
              return <rect key={k} x={i * step + step * 0.08} width={step * 0.84} y={from} height={height} className={`s${k + 1}`} />;
            })}
          </g>
        );
      })}
    </svg>
  );
}
