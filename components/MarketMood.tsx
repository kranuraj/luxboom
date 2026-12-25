"use client";

import { useEffect, useRef } from "react";
import { MarketSide } from "@/components/MarketSide";
import { shortDate } from "@/lib/dates";
import { moodOf } from "@/lib/mood";
import { MOOD_FACTORS, type Setup, type ThemeFeed } from "@/lib/themes";
import "./market-mood.css";

const pct = (n: number | null) => (n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`);

/** Behind the market's verdict on Today: the mood with what drives it, and four small cards. */
export function MarketMood({ feed, setups, demo }: { feed: ThemeFeed; setups: Setup[]; demo: boolean }) {
  return (
    <div className="mood-row">
      <Mood feed={feed} />
      <MarketSide feed={feed} setups={setups} demo={demo} />
    </div>
  );
}

/** A ¾ ring from red (fear) to green (greed), a soft inner disc, a tapered pointer, the score inside. */
function MoodGauge({ score, label }: { score: number; label: string }) {
  // 0 sits at the bottom-left end of the ring, 100 at the bottom-right: 270° of travel.
  const turn = -135 + (Math.max(0, Math.min(100, score)) / 100) * 270;
  return (
    <div className="mood-gauge" role="img" aria-label={`Market mood ${score} of 100, ${label}`}>
      <div className="mood-ring" />
      {/* Rounded ends on the ring. */}
      <span className="mood-cap start" />
      <span className="mood-cap end" />
      <div className="mood-disc">
        <div className="mood-pointer" style={{ transform: `rotate(${turn}deg)` }}>
          <span />
        </div>
        <div className="mood-readout">
          <strong>{score}</strong>
          <span>{label}</span>
        </div>
      </div>
      <span className="mood-end fear">Fear</span>
      <span className="mood-end greed">Greed</span>
    </div>
  );
}

function Mood({ feed }: { feed: ThemeFeed }) {
  const m = feed.market;
  const scored = m?.mood ?? null;
  const mood = moodOf(feed);
  const nifty = feed.nifty?.ret?.d ?? null;
  const strong = feed.themes.filter((t) => t.state === "leading" || t.state === "emerging").length;
  // Computers have room beside it: show "What's driving it" opened.
  const driversRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (driversRef.current && window.matchMedia("(min-width: 760px)").matches) driversRef.current.open = true;
  }, []);
  const ema = !m
    ? null
    : m.niftyAbove50 && m.niftyAbove200
      ? "above 50 & 200 EMA"
      : m.niftyAbove200
        ? "below 50, above 200 EMA"
        : m.niftyAbove50
          ? "above 50, below 200 EMA"
          : "below 50 & 200 EMA";
  return (
    <section className={`market-mood ${mood?.key ?? ""}`} aria-label="Market mood">
      <h3 className="mood-title">Market mood</h3>
      <div className="mood-body">
        {mood && <MoodGauge score={mood.score} label={mood.label} />}
        <div className="mood-text">
          <ul className="mood-facts">
            <li>
              Nifty 50 today <strong className={`tone-${!nifty ? "flat" : nifty > 0 ? "up" : "down"}`}>{pct(nifty)}</strong>
              {ema ? <span className="mood-ema"> · {ema}</span> : null}
            </li>
            {m?.above50 != null && (
              <li>
                Breadth <strong>{m.above50}%</strong> &gt; 50<span className="mood-long"> EMA</span>
                {m.above200 != null ? <> · <strong>{m.above200}%</strong> &gt; 200</> : null}
              </li>
            )}
            <li>
              Themes{" "}
              <span className="mood-long">
                <strong>{strong}</strong> of {feed.themes.length} leading or emerging
              </span>
              <span className="mood-short">
                <strong>{strong}</strong>/{feed.themes.length} leading/emerging
              </span>
            </li>
          </ul>
          <p className="mood-asof">
            {shortDate(feed.asOf)}, {feed.status === "confirmed" ? "after the close" : "intraday"}
          </p>
          {scored && (
            <details className="mood-drivers" ref={driversRef}>
              <summary>What&apos;s driving it</summary>
              <ul>
                {MOOD_FACTORS.filter(([k]) => scored.factors[k]).map(([k, label]) => {
                  const f = scored.factors[k]!;
                  return (
                    <li key={k}>
                      <span className="mood-driver-name">{label}</span>
                      <span className="mood-driver-bar" aria-hidden="true">
                        <span style={{ width: `${f.score}%` }} className={f.score >= 70 ? "xgreed" : f.score >= 50 ? "greed" : f.score >= 30 ? "fear" : "xfear"} />
                      </span>
                      <span className="mood-driver-score">{f.score}</span>
                      <span className="mood-driver-detail">{f.detail}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}

