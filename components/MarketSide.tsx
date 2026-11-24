"use client";

import Link from "next/link";
import { chartUrl } from "@/lib/chart/url";
import { pickChart } from "@/components/ChartPicker";
import { useEffect, useState } from "react";
import { AdrPill } from "@/components/AdrPill";
import { RsiPill } from "@/components/RsiPill";
import { shortDate } from "@/lib/dates";
import { STATE_LABEL, type Theme, type ThemeFeed, type ThemeState, type ThemeStock } from "@/lib/themes";
import { fetchMoodHistory, type MoodPoint } from "@/lib/themes-query";

type Setup = { stock: ThemeStock; theme: Theme };

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;

/**
 * Computers only: four small cards beside the market mood (movers, mood trend, top setups, breadth),
 * filling the space the mood card leaves on the right.
 */
export function MarketSide({ feed, setups, demo }: { feed: ThemeFeed; setups: Setup[]; demo: boolean }) {
  return (
    <div className="market-side" aria-label="Market overview">
      <Movers themes={feed.themes} />
      <MoodTrend demo={demo} asOf={feed.asOf} />
      <TopSetups setups={setups} />
      <Breadth feed={feed} />
    </div>
  );
}

function Movers({ themes }: { themes: Theme[] }) {
  const moved = themes.filter((t) => t.scoreW != null).map((t) => ({ t, d: t.score - t.scoreW! }));
  const up = [...moved].sort((a, b) => b.d - a.d).filter((m) => m.d > 0).slice(0, 3);
  const down = [...moved].sort((a, b) => a.d - b.d).filter((m) => m.d < 0).slice(0, 3);
  const row = ({ t, d }: { t: Theme; d: number }) => (
    <li key={t.id}>
      <span className="ms-name">{t.name}</span>
      <span className="ms-score">{t.score}</span>
      <span className={d > 0 ? "ms-delta up" : "ms-delta down"}>{signed(d)}</span>
    </li>
  );
  return (
    <div className="ms-card">
      <h3 id="ms-movers">Theme movers <span>score vs a week ago</span></h3>
      <div className="ms-movers">
        <div>
          <p className="ms-label up">Rising</p>
          <ul className="ms-list">{up.length ? up.map(row) : <li className="ms-none">None</li>}</ul>
        </div>
        <div>
          <p className="ms-label down">Falling</p>
          <ul className="ms-list">{down.length ? down.map(row) : <li className="ms-none">None</li>}</ul>
        </div>
      </div>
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
  const W = 260;
  const H = 84;
  const x = (i: number) => (points && points.length > 1 ? (i / (points.length - 1)) * (W - 8) + 4 : W / 2);
  const y = (s: number) => H - 4 - (s / 100) * (H - 8);
  const path = (points ?? []).map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(" ");
  const last = points?.at(-1);
  const first = points?.[0];
  return (
    <div className="ms-card">
      <h3 id="ms-mood">
        Mood trend <span>last {points?.length || 14} sessions</span>
      </h3>
      {!points ? (
        <div className="skeleton-row" />
      ) : points.length < 2 ? (
        <p className="ms-none">Builds up after a few scans.</p>
      ) : (
        <>
          <svg className="ms-mood-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Mood from ${first!.score} to ${last!.score} over ${points.length} sessions`}>
            <rect x="0" y={y(100)} width={W} height={y(70) - y(100)} className="band xgreed" />
            <rect x="0" y={y(70)} width={W} height={y(50) - y(70)} className="band greed" />
            <rect x="0" y={y(50)} width={W} height={y(30) - y(50)} className="band fear" />
            <rect x="0" y={y(30)} width={W} height={y(0) - y(30)} className="band xfear" />
            <path d={path} className="line" />
            <circle cx={x(points.length - 1)} cy={y(last!.score)} r="3.5" className="dot" />
          </svg>
          <p className="ms-foot">
            {shortDate(first!.day)} <strong>{first!.score}</strong> → {shortDate(last!.day)} <strong>{last!.score}</strong>
          </p>
        </>
      )}
    </div>
  );
}

function TopSetups({ setups }: { setups: Setup[] }) {
  const top = setups.slice(0, 5);
  return (
    <div className="ms-card">
      <h3 id="ms-setups">
        Top setups <span>GD, no breakout yet</span>
      </h3>
      {top.length === 0 ? (
        <p className="ms-none">No setups today.</p>
      ) : (
        <ul className="ms-list ms-setups">
          {top.map(({ stock: s, theme: t }) => (
            <li key={s.symbol}>
              <Link className="ms-name" href={chartUrl("NSE", s.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", s.symbol)}>
                <strong>{s.symbol}</strong>
                <span>{t.name}</span>
              </Link>
              <AdrPill value={s.adr ?? null} />
              <RsiPill value={s.rsi} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Breadth({ feed }: { feed: ThemeFeed }) {
  const m = feed.market;
  const seen = new Map<string, ThemeStock>();
  for (const t of feed.themes) for (const s of t.stocks) seen.set(s.symbol, s);
  const stocks = [...seen.values()];
  const adv = stocks.filter((s) => (s.ret.d ?? 0) > 0).length;
  const dec = stocks.filter((s) => (s.ret.d ?? 0) < 0).length;
  const highs = stocks.filter((s) => s.newHigh).length;
  const states: ThemeState[] = ["leading", "emerging", "fading", "lagging"];
  const bar = (label: string, v: number | null | undefined) =>
    v == null ? null : (
      <li>
        <span className="ms-bar-label">{label}</span>
        <span className="ms-bar" aria-hidden="true">
          <span style={{ width: `${v}%` }} className={v >= 60 ? "good" : v >= 40 ? "mid" : "bad"} />
        </span>
        <strong>{v}%</strong>
      </li>
    );
  const advPct = adv + dec ? Math.round((adv / (adv + dec)) * 100) : null;
  return (
    <div className="ms-card">
      <h3 id="ms-breadth">
        Breadth <span>{m ? `${m.stocks} NSE stocks` : "theme stocks"}</span>
      </h3>
      <ul className="ms-bars">
        {bar("Above 50 EMA", m?.above50)}
        {bar("Above 200 EMA", m?.above200)}
        {bar("Theme stocks up", advPct)}
      </ul>
      <p className="ms-foot">
        <strong>{adv}</strong> up · <strong>{dec}</strong> down · <strong>{highs}</strong> at 52-week highs
      </p>
      <p className="ms-states">
        {states.map((s) => (
          <span key={s} className={`ms-state state-${s}`}>
            {STATE_LABEL[s]} {feed.themes.filter((t) => t.state === s).length}
          </span>
        ))}
      </p>
    </div>
  );
}
