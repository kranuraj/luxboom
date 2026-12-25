"use client";

import "./market-details.css";
import { Check, ChevronRight, Minus } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AdrPill } from "@/components/AdrPill";
import { pickChart } from "@/components/ChartPicker";
import { RsiPill } from "@/components/RsiPill";
import { chartUrl } from "@/lib/chart/url";
import { shortDate } from "@/lib/dates";
import { moodOf } from "@/lib/mood";
import { MOOD_FACTORS, STATE_LABEL, type MarketHealth, type Setup, type Theme, type ThemeFeed, type ThemeState, type ThemeStock } from "@/lib/themes";
import { fetchMoodHistory, type MoodPoint } from "@/lib/themes-query";

const VIEWS = ["Health", "Mood", "Themes"] as const;
type View = (typeof VIEWS)[number];

const n = (v: number) => v.toLocaleString("en-IN");
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : undefined);

/** Behind the market's verdict on Today, one part at a time: the five checks, the mood, and the themes. */
export function MarketDetails({ feed, setups, demo, onTheme }: { feed: ThemeFeed; setups: Setup[]; demo: boolean; onTheme: (id: number) => void }) {
  const [view, setView] = useState<View>("Health");
  const id = useId();
  const tabs = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = (VIEWS.indexOf(view) + step + VIEWS.length) % VIEWS.length;
    setView(VIEWS[at]);
    tabs.current?.querySelectorAll("button")[at].focus();
  };
  return (
    <div className="md">
      <div className="md-tabs" role="tablist" aria-label="Behind the market" ref={tabs} onKeyDown={onKey} style={{ "--at": VIEWS.indexOf(view) } as CSSProperties}>
        {VIEWS.map((v) => (
          <button key={v} type="button" role="tab" id={`${id}${v}`} aria-controls={`${id}view`} aria-selected={v === view} tabIndex={v === view ? 0 : -1} onClick={() => setView(v)}>
            {v}
          </button>
        ))}
      </div>
      <div className="md-view" key={view} role="tabpanel" id={`${id}view`} aria-labelledby={`${id}${view}`}>
        {view === "Health" ? <Health feed={feed} /> : view === "Mood" ? <Mood feed={feed} demo={demo} /> : <Themes feed={feed} setups={setups} onTheme={onTheme} />}
      </div>
    </div>
  );
}

function Group({ title, note, className = "", children }: { title: string; note?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`md-group ${className}`} aria-label={title}>
      <h3>{title}</h3>
      {note && <p className="md-note">{note}</p>}
      {children}
    </section>
  );
}

/* ---------- Health: is the whole market helping breakouts? (scanner/health.py) ---------- */

function Health({ feed }: { feed: ThemeFeed }) {
  const h = feed.market?.health;
  return (
    <div className="md-cols">
      {h && <Checks health={h} asOf={feed.asOf} />}
      <Breadth feed={feed} />
    </div>
  );
}

function Checks({ health: h, asOf }: { health: MarketHealth; asOf: string }) {
  const last = h.days.length - 1;
  const net = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
  const pair = (a: number[], b: number[], words: [string, string]) => (
    <>
      <strong>{n(a[last])}</strong> {words[0]} · <strong>{n(b[last])}</strong> {words[1]}
    </>
  );
  const against = (a: number[], b: number[], words: [string, string]) => (
    <Trend
      values={net(a, b)}
      base={0}
      label={`${words[0]} less ${words[1]}, ${h.days.length} sessions; ahead on ${net(a, b).filter((v) => v > 0).length}`}
      titles={h.days.map((d, i) => `${shortDate(d)}: ${n(a[i])} ${words[0]}, ${n(b[i])} ${words[1]}`)}
    />
  );
  return (
    <Group title="Five checks" note={`All NSE stocks, ${shortDate(h.days[last] ?? asOf)}`} className="md-wide">
      <ul className="md-rows">
        <CheckRow good={h.checks.highs} title="New highs" says={pair(h.hi, h.lo, ["highs", "lows"])}>
          {against(h.hi, h.lo, ["highs", "lows"])}
        </CheckRow>
        <CheckRow good={h.checks.moves} title="Up vs down" says={pair(h.up, h.dn, ["up", "down"])}>
          {against(h.up, h.dn, ["up", "down"])}
        </CheckRow>
        <CheckRow good={h.checks.big} title="Big moves, 4%+" says={pair(h.up4, h.dn4, ["up", "down"])}>
          {against(h.up4, h.dn4, ["up 4%+", "down 4%+"])}
        </CheckRow>
        <CheckRow good={h.checks.above50} title="Above 50 EMA" says={<><strong>{h.a50[last] ?? "—"}%</strong> of stocks</>}>
          <Trend
            values={h.a50}
            base={50}
            label={`From ${h.a50[0]}% to ${h.a50[last]}% over ${h.days.length} sessions`}
            titles={h.days.map((d, i) => `${shortDate(d)}: ${h.a50[i] ?? "—"}%`)}
          />
        </CheckRow>
      </ul>
      <Stages health={h} />
      <p className="md-foot">
        A tick means the good side is ahead: over the last 5 sessions for the first three, now for the others. Lines cover {h.days.length} sessions
        {h.stages.length > 0 && `, stages ${h.stages.length} weeks`}.
      </p>
    </Group>
  );
}

function Mark({ good }: { good: boolean }) {
  const Icon = good ? Check : Minus;
  return (
    <span className="md-mark" data-good={good ? "" : undefined}>
      <Icon size={14} strokeWidth={3} aria-hidden="true" />
      <span className="sr-only">{good ? "Good: " : "Weak: "}</span>
    </span>
  );
}

function CheckRow({ good, title, says, children }: { good: boolean; title: string; says: ReactNode; children: ReactNode }) {
  return (
    <li className="md-row md-check">
      <Mark good={good} />
      <span className="md-who">
        <span className="md-title">{title}</span>
        <span className="md-says">{says}</span>
      </span>
      {children}
    </li>
  );
}

/** A line over the sessions, green above its base and red below, ending in a dot. */
function Trend({ values, base, label, titles }: { values: (number | null)[]; base: number; label: string; titles: string[] }) {
  const id = useId();
  const known = values.filter((v) => v != null);
  if (known.length < 2) return <span className="md-trend" />;
  const hi = Math.max(base, ...known);
  const lo = Math.min(base, ...known);
  const y = (v: number) => 3 + ((hi - v) / (hi - lo || 1)) * 34;
  const step = 100 / (values.length - 1);
  const points = values.map((v, i) => [i * step, v] as const).filter((p): p is readonly [number, number] => p[1] != null);
  const line = points.map(([x, v], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y(v).toFixed(2)}`).join("");
  const [endX, endV] = points[points.length - 1];
  const at = y(base) / 40;
  return (
    <span className="md-trend">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={label}>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="40">
          <stop offset={at} className="up" />
          <stop offset={at} className="down" />
        </linearGradient>
        <path d={`${line}V${y(base)}H${points[0][0]}Z`} fill={`url(#${id})`} className="fill" />
        <line x1="0" x2="100" y1={y(base)} y2={y(base)} />
        <path d={line} stroke={`url(#${id})`} className="line" />
        {titles.map((t, i) => (
          <rect key={i} x={(i - 0.5) * step} width={step} y="0" height="40" fill="transparent">
            <title>{t}</title>
          </rect>
        ))}
      </svg>
      <span className={`md-dot ${endV >= base ? "up" : "down"}`} style={{ left: `${endX}%`, top: `${(y(endV) / 40) * 100}%` }} />
    </span>
  );
}

const STAGES = ["Basing", "Rising", "Topping", "Falling"];
/** Drawn from the bottom up, rising first. */
const ORDER = [1, 0, 2, 3];

/** One column a week: the share of stocks in each stage, and this week's shares below. */
function Stages({ health: h }: { health: MarketHealth }) {
  const now = h.stages.at(-1);
  const all = now?.reduce((a, b) => a + b, 0) ?? 0;
  if (!now || !all) return null;
  const share = (v: number, sum = all) => Math.round((v / sum) * 100);
  return (
    <div className="md-stages">
      <div className="md-row">
        <Mark good={h.checks.stages ?? false} />
        <span className="md-who">
          <span className="md-title">Stages, weekly</span>
          <span className="md-says">
            <strong>{share(now[1])}%</strong> rising · <strong>{share(now[3])}%</strong> falling
          </span>
        </span>
      </div>
      <div className="md-weeks" role="img" aria-label={`Share of stocks in each stage over ${h.weeks.length} weeks`}>
        {h.stages.map((week, i) => {
          const sum = week.reduce((a, b) => a + b, 0) || 1;
          return (
            <span key={h.weeks[i]} title={`Week to ${shortDate(h.weeks[i])}: ${STAGES.map((s, k) => `${s} ${share(week[k], sum)}%`).join(", ")}`}>
              {ORDER.map((k) => (
                <i key={k} className={`s${k + 1}`} style={{ flexGrow: week[k] / sum }} />
              ))}
            </span>
          );
        })}
      </div>
      <ul className="md-key">
        {ORDER.map((k) => (
          <li key={k}>
            <i className={`s${k + 1}`} />
            {STAGES[k]} <strong>{share(now[k])}%</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Breadth({ feed }: { feed: ThemeFeed }) {
  const m = feed.market;
  const seen = new Map<string, ThemeStock>();
  for (const t of feed.themes) for (const s of t.stocks) seen.set(s.symbol, s);
  const stocks = [...seen.values()];
  const up = stocks.filter((s) => (s.ret.d ?? 0) > 0).length;
  const down = stocks.filter((s) => (s.ret.d ?? 0) < 0).length;
  const highs = stocks.filter((s) => s.newHigh).length;
  const bars: [string, number | null | undefined][] = [
    ["Above 50 EMA", m?.above50],
    ["Above 200 EMA", m?.above200],
    ["Theme stocks up today", up + down ? Math.round((up / (up + down)) * 100) : null],
  ];
  return (
    <Group title="Breadth" note={m ? `${n(m.stocks)} NSE stocks` : "Theme stocks"}>
      <ul className="md-bars">
        {bars.map(([label, v]) => v != null && <Bar key={label} label={label} value={v} says={`${v}%`} level={v >= 60 ? "good" : v >= 40 ? "mid" : "bad"} />)}
      </ul>
      <dl className="md-trio">
        <div><dt>Up</dt><dd>{n(up)}</dd></div>
        <div><dt>Down</dt><dd>{n(down)}</dd></div>
        <div><dt>At 52W high</dt><dd>{n(highs)}</dd></div>
      </dl>
      <p className="md-foot">Counts are of stocks in themes, today.</p>
    </Group>
  );
}

function Bar({ label, value, says, level, detail }: { label: string; value: number; says: string; level: string; detail?: string }) {
  return (
    <li>
      <span className="md-title">{label}</span>
      <strong>{says}</strong>
      <span className="md-bar" aria-hidden="true">
        <span className={level} style={{ width: `${value}%` }} />
      </span>
      {detail && <span className="md-says">{detail}</span>}
    </li>
  );
}

/* ---------- Mood ---------- */

function Mood({ feed, demo }: { feed: ThemeFeed; demo: boolean }) {
  const m = feed.market;
  const mood = moodOf(feed);
  const nifty = feed.nifty?.ret?.d ?? null;
  const factors = m?.mood?.factors;
  const ema = !m
    ? null
    : m.niftyAbove50 && m.niftyAbove200
      ? "Above 50 and 200 EMA"
      : m.niftyAbove200
        ? "Below 50, above 200 EMA"
        : m.niftyAbove50
          ? "Above 50, below 200 EMA"
          : "Below 50 and 200 EMA";
  return (
    <div className="md-cols md-even">
      <div>
        <Group title="Market mood" note={`${shortDate(feed.asOf)}, ${feed.status === "confirmed" ? "after the close" : "intraday"}`}>
          {mood && <Dial score={mood.score} label={mood.label} />}
          <div className="md-row">
            <span className="md-who">
              <span className="md-title">Nifty 50 today</span>
              {ema && <span className="md-says">{ema}</span>}
            </span>
            <strong className={`md-end ${tone(nifty ?? 0) ?? ""}`}>{nifty == null ? "—" : `${nifty > 0 ? "+" : nifty < 0 ? "−" : ""}${Math.abs(nifty).toFixed(2)}%`}</strong>
          </div>
        </Group>
        <MoodTrend demo={demo} asOf={feed.asOf} />
      </div>
      {factors && (
        <Group title="What's driving it" note="Each out of 100">
          <ul className="md-bars">
            {MOOD_FACTORS.map(([k, label]) => {
              const f = factors[k];
              return f && <Bar key={k} label={label} value={f.score} says={String(f.score)} level={f.score >= 50 ? "good" : f.score >= 30 ? "mid" : "bad"} detail={f.detail} />;
            })}
          </ul>
        </Group>
      )}
    </div>
  );
}

/** A ¾ ring from red (fear) to green (greed), a knob at the score, the score inside. */
function Dial({ score, label }: { score: number; label: string }) {
  const turn = -135 + (Math.max(0, Math.min(100, score)) / 100) * 270;
  return (
    <div className="md-dial" role="img" aria-label={`Market mood ${score} of 100, ${label}`}>
      <span className="md-arc" />
      <span className="md-knob" style={{ transform: `rotate(${turn}deg)` }} />
      <span className="md-score">
        <strong>{score}</strong>
        <span>{label}</span>
      </span>
      <span className="md-fear">Fear</span>
      <span className="md-greed">Greed</span>
    </div>
  );
}

function MoodTrend({ demo, asOf }: { demo: boolean; asOf: string }) {
  const [points, setPoints] = useState<MoodPoint[] | null>(null);
  useEffect(() => {
    let live = true;
    fetchMoodHistory(demo).then((p) => live && setPoints(p), () => live && setPoints([]));
    return () => {
      live = false;
    };
  }, [demo, asOf]);
  const first = points?.[0];
  const last = points?.at(-1);
  return (
    <Group title="Mood trend" note={`Last ${points?.length || 14} sessions`}>
      {!points ? (
        <div className="md-line" />
      ) : points.length < 2 ? (
        <p className="md-foot">Builds up after a few scans.</p>
      ) : (
        <>
          <div className="md-line">
            <Trend
              values={points.map((p) => p.score)}
              base={50}
              label={`Mood from ${first!.score} to ${last!.score} over ${points.length} sessions`}
              titles={points.map((p) => `${shortDate(p.day)}: ${p.score}`)}
            />
          </div>
          <p className="md-ends">
            <span>{shortDate(first!.day)} <strong>{first!.score}</strong></span>
            <span>{shortDate(last!.day)} <strong>{last!.score}</strong></span>
          </p>
          <p className="md-foot">Green is above 50, the greedy half.</p>
        </>
      )}
    </Group>
  );
}

/* ---------- Themes ---------- */

const STATES: ThemeState[] = ["leading", "emerging", "fading", "lagging"];

function Themes({ feed, setups, onTheme }: { feed: ThemeFeed; setups: Setup[]; onTheme: (id: number) => void }) {
  const count = (s: ThemeState) => feed.themes.filter((t) => t.state === s).length;
  const moved = feed.themes.filter((t) => t.scoreW != null).map((t) => ({ t, d: t.score - t.scoreW! }));
  const up = moved.filter((m) => m.d > 0).sort((a, b) => b.d - a.d).slice(0, 3);
  const down = moved.filter((m) => m.d < 0).sort((a, b) => a.d - b.d).slice(0, 3);
  return (
    <>
      <Group title="Where themes stand" note={`${count("leading") + count("emerging")} of ${feed.themes.length} leading or emerging`}>
        <dl className="md-states">
          {STATES.map((s) => (
            <div key={s} className={s}>
              <dt>{STATE_LABEL[s]}</dt>
              <dd>{count(s)}</dd>
            </div>
          ))}
        </dl>
      </Group>
      <div className="md-cols md-even">
        <Group title="Theme movers" note="Score now, and its change in a week">
          <Movers title="Rising" list={up} onTheme={onTheme} />
          <Movers title="Falling" list={down} onTheme={onTheme} />
        </Group>
        <Group title="Top setups" note="Green Dot, no breakout yet. With ADR and RSI">
          {setups.length === 0 ? (
            <p className="md-foot">No setups today.</p>
          ) : (
            <ul className="md-rows">
              {setups.slice(0, 5).map(({ stock: s, theme: t }) => (
                <li key={s.symbol}>
                  <Link className="md-row md-tap" href={chartUrl("NSE", s.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", s.symbol)}>
                    <span className="md-who">
                      <span className="md-title">{s.symbol}</span>
                      <span className="md-says">{t.name}</span>
                    </span>
                    <span className="md-pills">
                      <AdrPill value={s.adr ?? null} />
                      <RsiPill value={s.rsi} />
                    </span>
                    <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Group>
      </div>
    </>
  );
}

function Movers({ title, list, onTheme }: { title: string; list: { t: Theme; d: number }[]; onTheme: (id: number) => void }) {
  return (
    <>
      <h4>{title}</h4>
      {list.length === 0 ? (
        <p className="md-foot">None</p>
      ) : (
        <ul className="md-rows">
          {list.map(({ t, d }) => (
            <li key={t.id}>
              <button type="button" className="md-row md-tap" onClick={() => onTheme(t.id)}>
                <span className="md-title">{t.name}</span>
                <span className="md-now">{t.score}</span>
                <strong className={`md-end ${tone(d)}`}>{signed(d)}</strong>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
