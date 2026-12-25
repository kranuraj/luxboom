"use client";

import { ArrowRight, Pause, Play, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent as PointerEv } from "react";
import { shortDate } from "@/lib/dates";
import { useKept } from "@/lib/kept";
import { labelled, scaleOf, smoothed } from "@/lib/theme-map";
import { STATE_HINT, STATE_LABEL, type Theme, type ThemeFeed, type ThemeState, type TrailPoint } from "@/lib/themes";
import { useModalFocus } from "@/lib/use-modal-focus";

// Clockwise from the top left, the way themes usually travel.
const STATES: ThemeState[] = ["emerging", "leading", "fading", "lagging"];
const TAIL = 10; // sessions of path behind a theme
const RISERS = 5; // paths shown before anything is picked
const STEP_MS = 450;
const PAD = 14;

const signed = (n: number, places = 0) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}`;
const stateAt = (p: TrailPoint): ThemeState => p.s ?? (p.x > 0 ? (p.y >= 0 ? "leading" : "fading") : p.y > 0 ? "emerging" : "lagging");

type Props = {
  open: boolean;
  onClose: () => void;
  feed: ThemeFeed;
  /** Opens a theme in the list. */
  onPick: (id: number) => void;
};

/** Theme rotation map: ahead of or behind Nifty across, gaining or losing strength up, with each theme's path. */
export function MapDrawer({ open, onClose, feed, onPick }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(open, panel);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <div className="drawer timeline-drawer" data-open={open} aria-hidden={!open} inert={!open}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel timeline-panel" role="dialog" aria-modal="true" aria-labelledby="map-title" ref={panel}>
        <div className="drawer-head">
          <div>
            <h2 id="map-title">Theme rotation map</h2>
            <p className="rotation-sub">Which themes are gaining and which are tiring. They usually travel clockwise, Emerging → Leading → Fading → Lagging</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {open && <RotationMap feed={feed} onPick={onPick} />}
      </div>
    </div>
  );
}

function RotationMap({ feed, onPick }: Pick<Props, "feed" | "onPick">) {
  const [only, setOnly] = useKept<ThemeState | "all">("map.state", "all");
  const [picked, setPicked] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  const themes = useMemo(() => feed.themes.filter((t) => (t.trail?.length ?? 0) > 1), [feed]);
  const days = useMemo(() => [...new Set(themes.flatMap((t) => t.trail!.map((p) => p.d)))].sort(), [themes]);
  const [chosenDay, setDay] = useState<number | null>(null);
  const last = days.length - 1;
  const day = Math.min(chosenDay ?? last, last);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setDay((d) => Math.min((d ?? last) + 1, last)), STEP_MS);
    return () => window.clearInterval(timer);
  }, [playing, last]);
  const running = playing && day < last;

  // The map's size in pixels, so its text stays readable on a phone.
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const h = w < 560 ? 360 : 440;

  const scale = useMemo(() => scaleOf(themes.flatMap((t) => t.trail!)), [themes]);
  const px = (x: number) => w / 2 + Math.max(-1, Math.min(1, x / scale.x)) * (w / 2 - PAD);
  const py = (y: number) => h / 2 - Math.max(-1, Math.min(1, y / scale.y)) * (h / 2 - PAD);

  const spots = themes.flatMap((theme) => {
    const upTo = theme.trail!.filter((p) => p.d <= days[day]);
    const now = upTo.at(-1);
    return now && now.d === days[day] ? [{ theme, now, state: stateAt(now), tail: upTo.slice(-TAIL) }] : [];
  });
  const count = (s: ThemeState) => spots.filter((p) => p.state === s).length;
  const shown = spots.filter((p) => only === "all" || p.state === only || p.theme.id === picked);
  const byRise = [...shown].sort((a, b) => b.now.y - a.now.y || b.now.x - a.now.x);
  const focus = hover ?? picked;
  const focused = shown.find((p) => p.theme.id === focus);
  const chosen = shown.find((p) => p.theme.id === picked);
  const paths = focused ? [focused] : byRise.slice(0, RISERS);
  const strong = new Set(paths.map((p) => p.theme.id));

  // Names where there's room: the picked theme first, then the paths shown, then the furthest from the middle.
  const far = (p: (typeof shown)[number]) => Math.hypot(p.now.x / scale.x, p.now.y / scale.y);
  const labels = w
    ? labelled(
        [...shown]
          .sort((a, b) => Number(strong.has(b.theme.id)) - Number(strong.has(a.theme.id)) || far(b) - far(a))
          .map((p) => ({ id: p.theme.id, text: p.theme.name, x: px(p.now.x), y: py(p.now.y) })),
        w,
        h,
      )
    : [];

  // A tap or the pointer takes the nearest theme, so small dots are easy to hit.
  const nearest = (e: PointerEv<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) => {
    const at = e.currentTarget.getBoundingClientRect();
    let best: number | null = null;
    let gap = 26;
    for (const p of shown) {
      const d = Math.hypot(px(p.now.x) - (e.clientX - at.left), py(p.now.y) - (e.clientY - at.top));
      if (d < gap) [best, gap] = [p.theme.id, d];
    }
    return best;
  };

  const pickRow = (id: number) => {
    setPicked(id === picked ? null : id);
    if (id !== picked) box.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  if (themes.length === 0) return <p className="rotation-empty">The map appears after the next scan.</p>;

  return (
    <>
      <div className="timeline-controls">
        <div className="chips map-states" role="group" aria-label="Show">
          <button type="button" className="chip" aria-pressed={only === "all"} onClick={() => setOnly("all")}>
            All
          </button>
          {STATES.map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={only === s} title={STATE_HINT[s]} onClick={() => setOnly(only === s ? "all" : s)}>
              <span className={`map-key ${s}`} aria-hidden="true" />
              {STATE_LABEL[s]} {count(s)}
            </button>
          ))}
        </div>
      </div>

      <div className="map-box" ref={box} style={{ height: h }}>
        {w > 0 && (
          <svg
            width={w}
            height={h}
            role="img"
            aria-label={`Rotation map on ${shortDate(days[day])}: ${STATES.map((s) => `${count(s)} ${STATE_LABEL[s]}`).join(", ")}`}
            onPointerMove={(e) => e.pointerType === "mouse" && setHover(nearest(e))}
            onPointerLeave={() => setHover(null)}
            onClick={(e) => {
              const id = nearest(e);
              setPicked(id === picked ? null : id);
            }}
            style={{ cursor: hover == null ? "default" : "pointer" }}
          >
            {STATES.map((s) => {
              const right = s === "leading" || s === "fading";
              const top = s === "leading" || s === "emerging";
              return (
                <g key={s} className={`map-quarter ${s}`}>
                  <rect x={right ? w / 2 : 0} y={top ? 0 : h / 2} width={w / 2} height={h / 2} />
                  <text x={right ? w - 10 : 10} y={top ? 18 : h - 10} textAnchor={right ? "end" : "start"}>
                    {STATE_LABEL[s]}
                  </text>
                </g>
              );
            })}
            <line className="map-axis" x1={w / 2} x2={w / 2} y1={0} y2={h} />
            <line className="map-axis" x1={0} x2={w} y1={h / 2} y2={h / 2} />
            {paths.map((p) => (
              <polyline
                key={p.theme.id}
                className={`map-path ${p.state}`}
                points={smoothed(p.tail)
                  .map((q) => `${px(q.x).toFixed(1)},${py(q.y).toFixed(1)}`)
                  .join(" ")}
              />
            ))}
            {shown.map((p) => (
              <circle
                key={p.theme.id}
                className={`map-dot ${p.state}`}
                data-dim={focused ? !strong.has(p.theme.id) : undefined}
                data-picked={p.theme.id === picked || undefined}
                cx={px(p.now.x)}
                cy={py(p.now.y)}
                r={strong.has(p.theme.id) ? 6 : 4.5}
              />
            ))}
            {labels.map((l) => (
              <text key={l.id} className="map-label" data-dim={focused ? !strong.has(l.id) : undefined} x={l.x} y={l.y} textAnchor={l.end ? "end" : "start"}>
                {l.text}
              </text>
            ))}
          </svg>
        )}
      </div>
      <p className="map-axes" aria-hidden="true">
        <span>← Behind Nifty (1 month)</span>
        <span>↑ Gaining strength this week</span>
        <span>Ahead of Nifty →</span>
      </p>

      <div className="map-play">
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
          aria-valuetext={shortDate(days[day])}
          onChange={(e) => {
            setPlaying(false);
            setDay(Number(e.target.value));
          }}
        />
        <span className="map-day">{shortDate(days[day])}</span>
      </div>

      {chosen && (
        <div className="map-picked" role="status">
          <span>
            <strong>{chosen.theme.name}</strong> <span className={`map-key ${chosen.state}`} aria-hidden="true" /> {STATE_LABEL[chosen.state]}
          </span>
          <span>{signed(chosen.now.x, 1)}% vs Nifty, 1 month</span>
          <span>Strength {chosen.now.v != null && `${chosen.now.v}, `}{signed(chosen.now.y)} this week</span>
          <button type="button" className="button" onClick={() => onPick(chosen.theme.id)}>
            Open theme <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      <table className="map-table">
        <caption className="sr-only">Themes on the map, biggest gain in strength first</caption>
        <thead>
          <tr>
            <th scope="col">Theme</th>
            <th scope="col">vs Nifty 1M</th>
            <th scope="col">Strength 1W</th>
          </tr>
        </thead>
        <tbody>
          {byRise.map(({ theme, now, state }) => (
            <tr key={theme.id} data-picked={theme.id === picked || undefined}>
              <td>
                <button type="button" aria-pressed={theme.id === picked} title={STATE_LABEL[state]} onClick={() => pickRow(theme.id)}>
                  <span className={`map-key ${state}`} aria-hidden="true" />
                  {theme.name}
                  <span className="sr-only">, {STATE_LABEL[state]}</span>
                </button>
              </td>
              <td>{signed(now.x, 1)}%</td>
              <td>{signed(now.y)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && <p className="rotation-empty">No theme is {only === "all" ? "on the map" : STATE_LABEL[only as ThemeState]} on this day.</p>}

      <p className="rotation-foot">
        Right of the middle, a theme is ahead of Nifty over 1 month; above it, its strength (0–100 against the other themes) rose over the week. Lines show the
        path over up to {TAIL} sessions, lightly smoothed: the {RISERS} fastest risers until you pick a theme. Themes far off the scale sit at the edge. For
        study, not a recommendation.
      </p>
    </>
  );
}
