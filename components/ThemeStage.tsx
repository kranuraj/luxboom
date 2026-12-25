"use client";

import { ArrowRight, Expand, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { shortDate } from "@/lib/dates";
import { useKept } from "@/lib/kept";
import { useSlide } from "@/lib/motion";
import { labelled, scaleOf, smoothed } from "@/lib/theme-map";
import { apart, bigMove, byMove, curve, ENDS, gridSpots, heatOf, type Spot } from "@/lib/theme-stage";
import { STATE_LABEL, type Theme, type ThemeFeed, type ThemePeriod, type ThemeState, type TrailPoint } from "@/lib/themes";
import "./theme-stage.css";

type View = "moves" | "map" | "strength";
const VIEWS: [View, string][] = [
  ["moves", "Moves"],
  ["map", "Map"],
  ["strength", "Strength"],
];
const STATES: ThemeState[] = ["emerging", "leading", "fading", "lagging"];
const LINES = 5; // the strongest, in colour until one is touched
const STEP_MS = 420;
const PAD = 16;

const pct = (n: number | null | undefined, places = 2) => (n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}%`);
const tone = (n: number | null | undefined) => (n == null || n === 0 ? "flat" : n > 0 ? "up" : "down");
const stateAt = (p: TrailPoint): ThemeState => p.s ?? (p.x > 0 ? (p.y >= 0 ? "leading" : "fading") : p.y > 0 ? "emerging" : "lagging");

type Props = {
  feed: ThemeFeed;
  period: ThemePeriod;
  /** "today", "over 1 week"… */
  words: string;
  onOpen: (id: number) => void;
  onFullMap: () => void;
};

/**
 * Every theme on one stage. Each is a single object that moves between three views: a grid of the
 * period's moves, the rotation map, and strength over the last sessions.
 */
export function ThemeStage({ feed, period, words, onOpen, onFullMap }: Props) {
  const themes = feed.themes;
  const [view, setView] = useKept<View>("themes.view", "moves", { ok: (v) => VIEWS.some(([x]) => x === v) });
  const [all, setAll] = useKept("themes.stage.all", false);
  const [hover, setHover] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [at, setAt] = useState<number | null>(null); // the session under the pointer (Strength)
  const [chosenDay, setDay] = useState<number | null>(null); // Map
  const [playing, setPlaying] = useState(false);
  const [stop, setStop] = useState(0); // the one tile the Tab key reaches
  const switcher = useRef<HTMLDivElement>(null);
  useSlide(switcher);

  // ── Size ──
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const phone = w < 640;

  // ── Sessions ──
  const days = useMemo(() => [...new Set(themes.flatMap((t) => (t.trail ?? []).map((p) => p.d)))].sort(), [themes]);
  const last = Math.max(0, days.length - 1);
  const day = Math.min(chosenDay ?? last, last);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setDay((d) => Math.min((d ?? last) + 1, last)), STEP_MS);
    return () => window.clearInterval(timer);
  }, [playing, last]);
  const running = playing && day < last;
  const trails = useMemo(() => new Map(themes.map((t) => [t.id, new Map((t.trail ?? []).map((p) => [p.d, p]))])), [themes]);
  const on = (t: Theme, i: number) => trails.get(t.id)?.get(days[i]);

  // ── Moves ──
  const moves = useMemo(() => byMove(themes, (t) => t.ret[period]), [themes, period]);
  const cut = phone && !all && moves.length > ENDS * 2 + 4;
  const tiles = cut ? [...moves.slice(0, ENDS), ...moves.slice(-ENDS)] : moves;
  const big = useMemo(() => bigMove(themes.map((t) => t.ret[period])), [themes, period]);

  // ── Strength ──
  const strongest = useMemo(() => [...themes].filter((t) => (t.trail?.filter((p) => p.v != null).length ?? 0) > 1).sort((a, b) => a.rank - b.rank), [themes]);
  const plotW = Math.max(1, w - (phone ? 104 : 168));
  const H = phone ? 340 : 430;
  const sx = (i: number) => PAD / 2 + (i / Math.max(1, last)) * (plotW - PAD);
  const sy = (v: number) => PAD + (1 - v / 100) * (H - PAD * 2 - 18);

  // ── Where everything stands ──
  const scale = useMemo(() => scaleOf(themes.flatMap((t) => t.trail ?? [])), [themes]);
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  const mx = (x: number) => w / 2 + clamp(x / scale.x) * (w / 2 - PAD);
  const my = (y: number) => H / 2 - clamp(y / scale.y) * (H / 2 - PAD);
  const spots = new Map<number, Spot>();
  let height = H;
  if (view === "moves") {
    const grid = gridSpots(tiles.length, w, phone);
    height = grid.height;
    tiles.forEach((t, i) => spots.set(t.id, grid.spots[i]));
  } else {
    const size = view === "map" ? (phone ? 11 : 14) : 9;
    for (const t of view === "map" ? themes : strongest) {
      const p = on(t, view === "map" ? day : last);
      if (!p || (view === "strength" && p.v == null)) continue;
      const [x, y] = view === "map" ? [mx(p.x), my(p.y)] : [sx(last), sy(p.v!)];
      spots.set(t.id, { x: x - size / 2, y: y - size / 2, w: size, h: size });
    }
  }

  const focus = hover ?? picked;
  const focused = themes.find((t) => t.id === focus && spots.has(t.id));
  const order = view === "moves" ? tiles : strongest.length ? strongest : themes;

  const choose = (v: View) => {
    setView(v);
    setHover(null);
    setPicked(null);
    setAt(null);
    setPlaying(false);
    setDay(null);
  };
  /** A mouse has already seen the figures on the way: it opens the theme. A finger sees them first. */
  const press = (id: number, touch: boolean) => {
    if (touch && picked !== id) setPicked(id);
    else onOpen(id);
  };
  const touch = useRef(false);

  // Nearest line under the pointer, and the session it is over.
  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    if (view === "map") {
      let near: number | null = null;
      let gap = 24;
      for (const [id, s] of spots) {
        const d = Math.hypot(s.x + s.w / 2 - x, s.y + s.h / 2 - y);
        if (d < gap) [near, gap] = [id, d];
      }
      return { near, i: null };
    }
    const i = Math.max(0, Math.min(last, Math.round(((x - PAD / 2) / (plotW - PAD)) * last)));
    let near: number | null = null;
    let gap = Infinity;
    for (const t of strongest) {
      const v = on(t, i)?.v;
      if (v == null) continue;
      const d = Math.abs(sy(v) - y);
      if (d < gap) [near, gap] = [t.id, d];
    }
    return { near, i };
  };
  const loose = view !== "moves"; // the whole stage answers, not only the dots
  const move = (e: PointerEvent<HTMLDivElement>) => {
    touch.current = e.pointerType !== "mouse";
    if (!loose || !w) return;
    const { near, i } = scrub(e);
    setAt(i);
    if (touch.current) setPicked(near);
    else setHover(near);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || !(e.target instanceof HTMLElement) || !e.target.classList.contains("st-item")) return;
    e.preventDefault();
    const next = (stop + step + order.length) % order.length;
    setStop(next);
    box.current?.querySelector<HTMLElement>(`[data-id="${order[next].id}"]`)?.focus();
  };

  const labels =
    view === "map" && w
      ? labelled(
          themes
            .filter((t) => spots.has(t.id))
            .sort((a, b) => Number(b.id === focus) - Number(a.id === focus) || Math.hypot(on(b, day)!.x / scale.x, on(b, day)!.y / scale.y) - Math.hypot(on(a, day)!.x / scale.x, on(a, day)!.y / scale.y))
            .map((t) => ({ id: t.id, text: t.name, x: mx(on(t, day)!.x), y: my(on(t, day)!.y) })),
          w,
          H,
        )
      : [];

  const path = (t: Theme) => curve(days.flatMap((d, i) => (trails.get(t.id)?.get(d)?.v == null ? [] : [{ x: sx(i), y: sy(trails.get(t.id)!.get(d)!.v!) }])));
  // Lines only change with the data or the size, not with every move of the pointer.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const paths = useMemo(() => (view === "strength" && w ? strongest.map((t) => ({ t, d: path(t) })) : []), [view, w, strongest, days]);
  const lit = view === "strength" ? (focused ? [focused] : strongest.slice(0, LINES)) : [];
  const litY = apart(lit.map((t) => sy(on(t, last)?.v ?? 0)), 19, PAD, H - 34);
  const seen = view === "strength" ? (at ?? last) : day;
  const tail = view === "map" && focused ? days.slice(Math.max(0, day - 9), day + 1).flatMap((d) => trails.get(focused.id)?.get(d) ?? []) : [];

  return (
    <section className="stage" aria-label="All themes at a glance">
      <div className="st-top">
        <Readout feed={feed} theme={focused ?? null} view={view} words={words} period={period} point={focused ? on(focused, seen) : undefined} date={view !== "moves" && seen !== last ? days[seen] : null}>
          {picked != null && focused?.id === picked && hover == null && (
            <button type="button" className="st-open" onClick={() => onOpen(picked)}>
              Open <ArrowRight size={14} strokeWidth={2.25} aria-hidden="true" />
            </button>
          )}
        </Readout>
        <div className="segmented st-views" role="group" aria-label="View" ref={switcher}>
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => choose(v)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the buttons inside carry the actions; this only follows the pointer and the arrow keys */}
      <div
        ref={box}
        className="st-box"
        data-view={view}
        data-focus={focused ? "" : undefined}
        data-moving={running || undefined}
        style={{ height: w ? height : 430 }}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => {
          setHover(null);
          setAt(null);
        }}
        onClick={(e) => {
          if (loose && !touch.current && hover != null && !(e.target as HTMLElement).closest(".st-item")) onOpen(hover);
        }}
        onKeyDown={onKey}
      >
        {w > 0 && view === "map" && (
          <svg className="st-back" width={w} height={H} aria-hidden="true">
            {STATES.map((s) => {
              const right = s === "leading" || s === "fading";
              const top = s === "leading" || s === "emerging";
              return (
                <g key={s} data-state={s}>
                  <rect className="st-quarter" x={right ? w / 2 : 0} y={top ? 0 : H / 2} width={w / 2} height={H / 2} />
                  <text className="st-corner" x={right ? w - 14 : 14} y={top ? 24 : H - 14} textAnchor={right ? "end" : "start"}>
                    {STATE_LABEL[s]}
                  </text>
                </g>
              );
            })}
            <path className="st-axis" d={`M${w / 2},0V${H}M0,${H / 2}H${w}`} />
            {tail.length > 1 && <path className="st-tail" data-state={stateAt(tail.at(-1)!)} d={`M${smoothed(tail).map((p) => `${mx(p.x).toFixed(1)},${my(p.y).toFixed(1)}`).join("L")}`} />}
            {labels.map((l) => (
              <text key={l.id} className="st-label" data-dim={(focused && l.id !== focused.id) || undefined} x={l.x} y={l.y} textAnchor={l.end ? "end" : "start"}>
                {l.text}
              </text>
            ))}
          </svg>
        )}

        {w > 0 && view === "strength" && (
          <svg className="st-back" width={w} height={H} aria-hidden="true">
            {[0, 25, 50, 75, 100].map((v) => (
              <line key={v} className="st-grid" x1={0} x2={plotW} y1={sy(v)} y2={sy(v)} />
            ))}
            {paths.map(({ t, d }) => {
              const rank = lit.findIndex((x) => x.id === t.id);
              return rank < 0 ? <path key={t.id} className="st-line" d={d} /> : null;
            })}
            {paths.map(({ t, d }) => {
              const rank = lit.findIndex((x) => x.id === t.id);
              return rank < 0 ? null : <path key={t.id} className="st-line lit" data-state={t.state} d={d} pathLength={1} style={{ animationDelay: `${focused ? 0 : 120 + rank * 90}ms` }} />;
            })}
            {at != null && focused && on(focused, at)?.v != null && (
              <g data-state={focused.state}>
                <line className="st-cross" x1={sx(at)} x2={sx(at)} y1={PAD} y2={H - 30} />
                <circle className="st-point" cx={sx(at)} cy={sy(on(focused, at)!.v!)} r={5.5} />
              </g>
            )}
            {lit.map((t, i) => (
              <text key={t.id} className="st-name" data-state={t.state} x={plotW + 6} y={litY[i] + 4}>
                {t.name.length > (phone ? 13 : 20) ? `${t.name.slice(0, phone ? 12 : 19).trimEnd()}…` : t.name}
              </text>
            ))}
            {[50, 100].map((v) => (
              <text key={v} className="st-day st-value" x={0} y={sy(v) - 5}>
                {v}
              </text>
            ))}
            {days.length > 1 &&
              [0, Math.round(last / 2), last].map((i, k) => (
                <text key={i} className="st-day" x={sx(i)} y={H - 6} textAnchor={k === 0 ? "start" : k === 1 ? "middle" : "end"}>
                  {shortDate(days[i])}
                </text>
              ))}
          </svg>
        )}

        {w > 0 &&
          order.concat(themes.filter((t) => !order.includes(t))).map((t, i) => {
            const spot = spots.get(t.id);
            const s = spot ?? { x: w / 2, y: height / 2, w: 0, h: 0 };
            const p = view === "map" ? on(t, day) : undefined;
            const ret = t.ret[period];
            return (
              <button
                key={t.id}
                type="button"
                className="st-item"
                data-id={t.id}
                data-state={p ? stateAt(p) : t.state}
                data-heat={view === "moves" ? heatOf(ret, big) : undefined}
                data-off={!spot || undefined}
                data-here={t.id === focus || undefined}
                data-quiet={(view === "strength" && !lit.some((x) => x.id === t.id)) || undefined}
                tabIndex={spot && i === Math.min(stop, order.length - 1) ? 0 : -1}
                aria-hidden={!spot || undefined}
                aria-label={`${t.name}, ${pct(ret)} ${words}, ${STATE_LABEL[t.state]}, strength ${t.score}`}
                style={{ transform: `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`, width: s.w, height: s.h, "--i": i } as CSSProperties}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHover(t.id)}
                onPointerLeave={() => view === "moves" && setHover(null)}
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && setHover(t.id)}
                onBlur={() => setHover(null)}
                onClick={(e) => press(t.id, e.detail > 0 && touch.current)}
              >
                <span className="st-face">
                  <span className="st-tile">
                    <span className="st-tile-name" data-long={t.name.split(" ").some((x) => x.length > 10) || undefined}>{t.name}</span>
                    <span className="st-tile-move">{pct(ret)}</span>
                  </span>
                </span>
              </button>
            );
          })}
      </div>

      <div className="st-foot">
        {view === "moves" &&
          (phone && moves.length > ENDS * 2 + 4 ? (
            <button type="button" className="st-more" onClick={() => setAll(!all)}>
              {all ? `Show the ${ENDS} best and weakest` : `Best and weakest ${ENDS}. Show all ${moves.length}`}
            </button>
          ) : (
            <span className="st-hint">Best to weakest {words}. A stronger colour is a bigger move.</span>
          ))}
        {view === "map" && (
          <>
            <div className="map-play st-play">
              <button
                type="button"
                className="icon-button"
                aria-label={running ? "Pause" : "Play the last sessions"}
                onClick={() => {
                  if (running) return setPlaying(false);
                  if (day >= last) setDay(0);
                  setPlaying(true);
                }}
              >
                {running ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
              </button>
              <input
                type="range"
                min={0}
                max={last}
                value={day}
                aria-label="Session"
                aria-valuetext={days[day] ? shortDate(days[day]) : ""}
                onChange={(e) => {
                  setPlaying(false);
                  setDay(Number(e.target.value));
                }}
              />
              <span className="map-day">{days[day] ? shortDate(days[day]) : ""}</span>
            </div>
            <button type="button" className="st-more" onClick={onFullMap} aria-haspopup="dialog">
              <Expand size={14} strokeWidth={2} aria-hidden="true" />
              Full map
            </button>
          </>
        )}
        {view === "strength" && <span className="st-hint">Strength over {days.length} sessions. Slide across to follow one.</span>}
      </div>
      {view === "map" && <p className="st-axes">Right: ahead of Nifty, 1 month. Up: gaining strength.</p>}
    </section>
  );
}

/** The figures of whatever is touched, always in the same place; the overall picture when nothing is. */
function Readout({ feed, theme: t, view, words, period, point, date, children }: { feed: ThemeFeed; theme: Theme | null; view: View; words: string; period: ThemePeriod; point?: TrailPoint; date: string | null; children: ReactNode }) {
  if (t) {
    const state = view !== "moves" && point ? stateAt(point) : t.state;
    return (
      <div className="st-read">
        <p className="st-title">
          {t.name}
          {children}
        </p>
        <p className="st-sub">
          <span className="st-dot" data-state={state} aria-hidden="true" />
          <span>{STATE_LABEL[state]}</span>
          {view === "moves" ? (
            <strong className={`tone-${tone(t.ret[period])}`}>{pct(t.ret[period])}</strong>
          ) : (
            <span>
              vs Nifty 1M <strong className={`tone-${tone(point?.x)}`}>{pct(point?.x, 1)}</strong>
            </span>
          )}
          <span>
            Strength <strong>{point?.v ?? t.score}</strong>
          </span>
          {date && <span>{shortDate(date)}</span>}
        </p>
      </div>
    );
  }
  const up = feed.themes.filter((x) => (x.ret[period] ?? 0) > 0).length;
  const count = (s: ThemeState) => feed.themes.filter((x) => x.state === s).length;
  const nifty = feed.nifty?.ret?.[period];
  return (
    <div className="st-read">
      <p className="st-title">
        {view === "moves" ? `${up} of ${feed.themes.length} themes are up` : view === "map" ? `${count("leading")} leading, ${count("emerging")} emerging` : `The ${LINES} strongest`}
      </p>
      <p className="st-sub">
        {view === "moves" ? (
          <span>
            Nifty 50 {words} <strong className={`tone-${tone(nifty)}`}>{pct(nifty)}</strong>
          </span>
        ) : view === "map" ? (
          <span>Themes usually travel clockwise. Press play.</span>
        ) : (
          <span>{shortDate(feed.asOf)}, among {feed.themes.length} themes</span>
        )}
      </p>
    </div>
  );
}
