"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TableLoader } from "@/components/TableLoader";
import { createClient } from "@/lib/supabase/client";

type Pick = {
  day: string;
  kind: "theme" | "stock";
  lens: string;
  key: string;
  label: string;
  rank: number;
  context: Record<string, unknown> & { mood?: string | null; backfilled?: boolean; theme?: string; entry?: number; why?: string };
  r1: number | null;
  r3: number | null;
  r5: number | null;
  r10: number | null;
  r20: number | null;
  mfe: number | null;
  mae: number | null;
  done: boolean;
};

const HORIZONS = [1, 3, 5, 10, 20] as const;
type H = (typeof HORIZONS)[number];

const LENSES: Record<string, { label: string; kind: "theme" | "stock"; note: string }> = {
  strongest: { label: "Strongest", kind: "theme", note: "Top 5 by score" },
  rising: { label: "Rising", kind: "theme", note: "Top 5 by score gain over a week" },
  fit: { label: "Fit", kind: "theme", note: "Top 5 by stock fit" },
  move_w: { label: "Move (week)", kind: "theme", note: "Top 5 by 1-week return" },
  move_m: { label: "Move (month)", kind: "theme", note: "Top 5 by 1-month return" },
  ignition: { label: "Ignition", kind: "theme", note: "Every theme with Ignition on" },
  leader: { label: "Leader badge", kind: "theme", note: "Themes with the Leader badge" },
  thrust: { label: "Thrust badge", kind: "theme", note: "Themes with the Thrust badge" },
  accum: { label: "Accumulating", kind: "theme", note: "Themes with the Accumulating badge" },
  jumper: { label: "Rank jumper", kind: "theme", note: "Themes with the Rank jumper badge" },
  setup: { label: "Setups", kind: "stock", note: "Stocks in the Setups list" },
  early: { label: "Early", kind: "stock", note: "Stocks in the Early list" },
};

/** Below this many measured picks a lens's numbers are noise; shown faded. */
const MIN_N = 30;

const ret = (p: Pick, h: H) => p[`r${h}` as const];
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (v: number | null, sign = true) => (v === null ? "—" : `${sign && v > 0 ? "+" : ""}${v.toFixed(2)}%`);
const tone = (v: number | null) => (v === null ? "" : v > 0 ? "up" : v < 0 ? "down" : "");

type Score = { lens: string; n: number; avg: number | null; edge: number | null; beat: number | null; win: number | null };

/** Per lens: average return, the edge over that day's all-stocks baseline, and how often it beat it. */
function scorecard(picks: Pick[], kind: "theme" | "stock", h: H): Score[] {
  const base = new Map<string, number>();
  for (const p of picks) if (p.lens === "baseline" && p.kind === kind && ret(p, h) !== null) base.set(p.day, ret(p, h)!);
  const by = new Map<string, Pick[]>();
  for (const p of picks) if (p.kind === kind && p.lens !== "baseline" && ret(p, h) !== null) by.set(p.lens, [...(by.get(p.lens) ?? []), p]);
  const out: Score[] = [];
  for (const [lens, ps] of by) {
    const edges = ps.filter((p) => base.has(p.day)).map((p) => ret(p, h)! - base.get(p.day)!);
    out.push({
      lens,
      n: ps.length,
      avg: avg(ps.map((p) => ret(p, h)!)),
      edge: avg(edges),
      beat: edges.length ? (edges.filter((e) => e > 0).length / edges.length) * 100 : null,
      win: (ps.filter((p) => ret(p, h)! > 0).length / ps.length) * 100,
    });
  }
  const baseAvg = avg([...base.values()]);
  if (base.size) out.push({ lens: "baseline", n: base.size, avg: baseAvg, edge: 0, beat: null, win: null });
  return out.sort((a, b) => (b.edge ?? -99) - (a.edge ?? -99));
}

function demoPicks(): Pick[] {
  const rows: Pick[] = [];
  const moods = ["Fear", "Neutral", "Greed"];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  for (let d = 0; d < 45; d++) {
    const day = new Date(Date.UTC(2026, 8, 1 + Math.floor(d * 1.4))).toISOString().slice(0, 10);
    const mood = moods[d % 3];
    const age = 45 - d;
    const r = (bias: number) =>
      Object.fromEntries(HORIZONS.map((h) => [`r${h}`, h <= age ? +(bias * Math.sqrt(h) + rnd() * 3 * Math.sqrt(h)).toFixed(2) : null])) as Record<`r${H}`, number | null>;
    rows.push({ day, kind: "theme", lens: "baseline", key: "ALL", label: "All theme stocks", rank: 0, context: { mood }, ...r(0.1), mfe: null, mae: null, done: age > 20 });
    rows.push({ day, kind: "stock", lens: "baseline", key: "ALL", label: "All theme stocks", rank: 0, context: { mood }, ...r(0.1), mfe: null, mae: null, done: age > 20 });
    const lensBias: Record<string, number> = { strongest: 0.4, rising: 0.6, fit: 0.3, move_w: -0.1, move_m: 0.2, ignition: 0.8, setup: 0.7, early: 0.9 };
    for (const [lens, bias] of Object.entries(lensBias)) {
      const kind = LENSES[lens].kind;
      for (let i = 1; i <= (kind === "stock" ? 3 : 2); i++) {
        rows.push({
          day, kind, lens, key: `${lens}${i}`, label: kind === "stock" ? ["TATAPOWER", "BEL", "DIXON"][i - 1] : ["Defence", "Power", "Capital goods"][i],
          rank: i, context: { mood, theme: "Defence", entry: 100 + i * 37, why: lens === "early" ? "Accumulating" : undefined }, ...r(bias),
          mfe: kind === "stock" ? +(4 + rnd() * 6).toFixed(2) : null, mae: kind === "stock" ? +(-2 + rnd() * 3).toFixed(2) : null, done: age > 20,
        });
      }
    }
  }
  return rows.reverse();
}

/** Admin → Lab: how the Themes tab's picks did afterwards, lens by lens, against the average theme stock. */
export function AdminLab({ demo }: { demo: boolean }) {
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [h, setH] = useState<H>(5);
  const [mood, setMood] = useState<string>("all");

  const load = useCallback(async () => {
    setError(null);
    if (demo) {
      setPicks(demoPicks());
      return;
    }
    const all: Pick[] = [];
    const db = createClient();
    for (let from = 0; from < 50_000; from += 1000) {
      const { data, error: e } = await db
        .from("lab_picks")
        .select("day,kind,lens,key,label,rank,context,r1,r3,r5,r10,r20,mfe,mae,done")
        .order("day", { ascending: false })
        .order("id")
        .range(from, from + 999);
      if (e) {
        setError("The Lab isn't set up yet. Run supabase/lab.sql in Supabase; the next after-close scan starts recording.");
        setPicks([]);
        return;
      }
      all.push(...((data ?? []) as Pick[]).map((p) => ({ ...p, ...Object.fromEntries(HORIZONS.map((x) => [`r${x}`, p[`r${x}`] === null ? null : Number(p[`r${x}`])])) })));
      if (!data || data.length < 1000) break;
    }
    setPicks(all);
  }, [demo]);

  useEffect(() => {
    void load();
  }, [load]);

  const moods = useMemo(() => [...new Set((picks ?? []).map((p) => p.context?.mood).filter(Boolean) as string[])].sort(), [picks]);
  const shown = useMemo(() => (picks ?? []).filter((p) => mood === "all" || p.context?.mood === mood), [picks, mood]);
  const themes = useMemo(() => scorecard(shown, "theme", h), [shown, h]);
  const stocks = useMemo(() => scorecard(shown, "stock", h), [shown, h]);
  const days = useMemo(() => new Set((picks ?? []).map((p) => p.day)).size, [picks]);
  const latest = useMemo(() => {
    const d = (picks ?? []).find((p) => p.kind === "stock" && p.lens !== "baseline")?.day;
    return (picks ?? []).filter((p) => p.day === d && p.kind === "stock" && p.lens !== "baseline");
  }, [picks]);
  const backfilled = (picks ?? []).some((p) => p.context?.backfilled);

  return (
    <section className="admin-panel lab" aria-labelledby="lab-title">
      <div className="terms-admin-head">
        <div>
          <h2 id="lab-title">Lab</h2>
          <p className="admin-hint">
            A forward test of the Themes page. After every close the scan records what each lens picked, then tracks what
            happened over the next 1–20 sessions. <strong>Edge</strong> is the return over the average theme stock that
            same day; a lens worth trusting keeps a positive edge and beats the average more than half the time. Faded rows
            have fewer than {MIN_N} measured picks: too early to read.
          </p>
        </div>
        <button type="button" className="button" onClick={() => void load()}>
          <RefreshCw size={14} aria-hidden="true" /> Refresh
        </button>
      </div>

      {error && (
        <p className="notice" role="status">
          {error}
        </p>
      )}

      {picks === null ? (
        <TableLoader label="Loading the Lab" />
      ) : picks.length === 0 ? (
        !error && <p className="quiet">No picks recorded yet. The first after-close scan fills this in.</p>
      ) : (
        <>
          <p className="lab-meta">
            {days} trading days tracked{backfilled ? " (earlier days rebuilt from theme history for Strongest, Rising and Move)" : ""}.
          </p>
          <div className="admin-tools lab-tools">
            <div className="segmented" role="group" aria-label="Sessions after the pick">
              {HORIZONS.map((x) => (
                <button key={x} type="button" aria-pressed={h === x} onClick={() => setH(x)}>
                  {x}d
                </button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="Market mood on the day">
              {["all", ...moods].map((m) => (
                <button key={m} type="button" aria-pressed={mood === m} onClick={() => setMood(m)}>
                  {m === "all" ? "Any mood" : m}
                </button>
              ))}
            </div>
          </div>

          <Board title="Theme lenses" caption={`Theme baskets, ${h} sessions after the pick`} rows={themes} />
          <Board title="Stock lists" caption={`Setups and Early stocks, ${h} sessions after the pick`} rows={stocks} />

          {latest.length > 0 && (
            <>
              <h3 className="lab-sub">Latest stock picks · {latest[0].day}</h3>
              <div className="terms-log-scroll">
                <table className="terms-log lab-table">
                  <thead>
                    <tr>
                      <th scope="col">Stock</th>
                      <th scope="col">List</th>
                      <th scope="col">Theme</th>
                      <th scope="col" className="num">Entry</th>
                      {HORIZONS.map((x) => (
                        <th key={x} scope="col" className="num">{x}d</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {latest.map((p) => (
                      <tr key={`${p.lens}-${p.key}`}>
                        <td className="nowrap"><strong>{p.key}</strong></td>
                        <td className="nowrap">{LENSES[p.lens]?.label ?? p.lens}{p.context.why ? ` · ${p.context.why}` : ""}</td>
                        <td className="nowrap">{p.context.theme ?? "—"}</td>
                        <td className="num">{typeof p.context.entry === "number" ? p.context.entry.toFixed(2) : "—"}</td>
                        {HORIZONS.map((x) => (
                          <td key={x} className={`num ${tone(ret(p, x))}`}>{pct(ret(p, x))}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

function Board({ title, caption, rows }: { title: string; caption: string; rows: Score[] }) {
  if (!rows.length) return null;
  return (
    <>
      <h3 className="lab-sub">{title}</h3>
      <div className="terms-log-scroll">
        <table className="terms-log lab-table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Lens</th>
              <th scope="col" className="num">Picks</th>
              <th scope="col" className="num">Avg return</th>
              <th scope="col" className="num">Edge</th>
              <th scope="col" className="num">Beat avg</th>
              <th scope="col" className="num">Up</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.lens} className={r.lens === "baseline" ? "lab-base" : r.n < MIN_N ? "lab-thin" : undefined}>
                <td>
                  <strong>{r.lens === "baseline" ? "Average theme stock" : LENSES[r.lens]?.label ?? r.lens}</strong>
                  <span className="lab-note">{r.lens === "baseline" ? "The bar every lens must clear" : LENSES[r.lens]?.note}</span>
                </td>
                <td className="num">{r.n}</td>
                <td className={`num ${tone(r.avg)}`}>{pct(r.avg)}</td>
                <td className={`num ${r.lens === "baseline" ? "" : tone(r.edge)}`}>{r.lens === "baseline" ? "—" : pct(r.edge)}</td>
                <td className="num">{r.beat === null ? "—" : `${Math.round(r.beat)}%`}</td>
                <td className="num">{r.win === null ? "—" : `${Math.round(r.win)}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
