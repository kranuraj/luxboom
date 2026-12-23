"use client";

import { Check, Copy, Download, Flame, Share2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useKept } from "@/lib/kept";
import { shortDate } from "@/lib/dates";
import { STATE_HINT, STATE_LABEL, type Theme, type ThemeFeed, type ThemeState, type TrailPoint } from "@/lib/themes";
import { useModalFocus } from "@/lib/use-modal-focus";
import { SortToggle } from "@/components/SortToggle";

// Bar colours per state: a tint with a strong accent, like phases on a project timeline.
const TONE: Record<ThemeState, { fill: string; edge: string; ink: string }> = {
  emerging: { fill: "#f3e3f6", edge: "#9c27b0", ink: "#7b1f8c" },
  leading: { fill: "#dcefdd", edge: "#227728", ink: "#1d6522" },
  fading: { fill: "#fdf0c8", edge: "#c98a12", ink: "#7f5400" },
  lagging: { fill: "#eceef2", edge: "#a3a9b4", ink: "#5b6270" },
};

const STATES: ThemeState[] = ["emerging", "leading", "fading", "lagging"];

type Sort = "rising" | "strongest" | "turned";
type Filter = "all" | "rising" | "ignition";

const SORTS: [Sort, string][] = [
  ["rising", "Rising"],
  ["strongest", "Strongest"],
  ["turned", "Recently turned"],
];

const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["rising", "Leading & Emerging"],
  ["ignition", "Ignition"],
];

export type Segment = { state: ThemeState; start: number; end: number };

/** A day's state: stored by the scanner, or worked out from the point (older readings). */
function stateOf(p: TrailPoint): ThemeState {
  if (p.s) return p.s;
  if (p.x > 0) return p.y >= 0 ? "leading" : "fading";
  return p.y > 0 ? "emerging" : "lagging";
}

/**
 * Runs of the same state, as bars. A one-day blip between two runs is folded into the run before
 * it, so the timeline shows phases rather than flicker. The last day always shows as it is.
 */
export function segmentsOf(trail: TrailPoint[]): Segment[] {
  const merge = (list: Segment[]) =>
    list.reduce<Segment[]>((out, s) => {
      const prev = out[out.length - 1];
      if (prev && prev.state === s.state) prev.end = s.end;
      else out.push({ ...s });
      return out;
    }, []);
  let segs = merge(trail.map((p, i) => ({ state: stateOf(p), start: i, end: i })));
  segs = segs.map((s, i) =>
    i > 0 && i < segs.length - 1 && s.end === s.start ? { ...s, state: segs[i - 1].state } : s,
  );
  return merge(segs);
}

const change = (t: Theme) => (t.scoreW == null ? 0 : t.score - t.scoreW);

type Props = {
  open: boolean;
  onClose: () => void;
  feed: ThemeFeed;
  /** Share images are for the admin, like the screener's. */
  canShare: boolean;
  /** Tapping a theme opens it in the list. */
  onPick: (id: number) => void;
};

export function TimelineDrawer({ open, onClose, feed, canShare, onPick }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useKept<Sort>("timeline.sort", "rising");
  // Flips any sort: strongest first (default) or weakest first.
  const [reversed, setReversed] = useKept("timeline.reversed", false);
  const [filter, setFilter] = useKept<Filter>("timeline.filter", "all");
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

  const rows = useMemo(() => {
    const list = feed.themes
      .filter((t) => (t.trail?.length ?? 0) > 1)
      .filter((t) => filter === "all" || (filter === "rising" ? t.state === "leading" || t.state === "emerging" : t.ignition?.on))
      .map((t) => ({ theme: t, segs: segmentsOf(t.trail ?? []) }));
    const lastStart = (r: (typeof list)[number]) => r.segs[r.segs.length - 1]?.start ?? 0;
    const upbeat = (t: Theme) => (t.state === "emerging" || t.state === "leading" ? 1 : 0);
    if (sort === "rising") list.sort((a, b) => change(b.theme) - change(a.theme) || a.theme.rank - b.theme.rank);
    else if (sort === "strongest") list.sort((a, b) => a.theme.rank - b.theme.rank);
    else list.sort((a, b) => upbeat(b.theme) - upbeat(a.theme) || lastStart(b) - lastStart(a) || change(b.theme) - change(a.theme));
    return reversed ? list.reverse() : list;
  }, [feed, sort, filter, reversed]);

  const days = useMemo(() => {
    const longest = feed.themes.reduce<TrailPoint[]>((best, t) => ((t.trail?.length ?? 0) > best.length ? (t.trail ?? []) : best), []);
    return longest.map((p) => p.d);
  }, [feed]);

  return (
    <div className="drawer timeline-drawer" data-open={open} aria-hidden={!open} inert={!open}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel timeline-panel" role="dialog" aria-modal="true" aria-labelledby="timeline-title" ref={panel}>
        <div className="drawer-head">
          <div>
            <h2 id="timeline-title">Theme timeline</h2>
            <p className="rotation-sub">
              Each theme&apos;s state over the last {days.length} sessions, and its change in strength this week
            </p>
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {open && (
          <>
            <div className="timeline-controls">
              <div className="chips" role="group" aria-label="Sort by">
                <SortToggle reversed={reversed} onToggle={() => setReversed((r) => !r)} />
                {SORTS.map(([value, label]) => (
                  <button key={value} type="button" className="chip" aria-pressed={sort === value} onClick={() => setSort(value)}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="chips timeline-filter" role="group" aria-label="Show">
                {FILTERS.map(([value, label]) => (
                  <button key={value} type="button" className="chip" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <ul className="timeline-legend" aria-label="States">
              {STATES.map((s) => (
                <li key={s} title={STATE_HINT[s]}>
                  <span className="timeline-swatch" style={{ background: TONE[s].fill, borderColor: TONE[s].edge }} />
                  {STATE_LABEL[s]}
                </li>
              ))}
              <li>
                <span className="timeline-milestone-key" aria-hidden="true" />
                Turned up
              </li>
              <li>
                <Flame size={12} strokeWidth={2.25} className="timeline-flame-key" aria-hidden="true" />
                Ignition
              </li>
            </ul>

            {rows.length === 0 ? (
              <p className="rotation-empty">
                {feed.themes.some((t) => (t.trail?.length ?? 0) > 1) ? "No theme matches this filter." : "The timeline appears after the next scan."}
              </p>
            ) : (
              <Timeline rows={rows} days={days} onPick={onPick} />
            )}

            {canShare && rows.length > 0 && <ShareActions rows={rows} days={days} asOf={feed.asOf} />}

            <p className="rotation-foot">
              Bars show each theme&apos;s state day by day (one-day blips are folded into the bar around them). ◆ marks the day a
              theme turned Emerging or Leading. Strength is 0–100 against the other themes, a week ago → today. For study, not a
              recommendation.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

type Row = { theme: Theme; segs: Segment[] };

function Timeline({ rows, days, onPick }: { rows: Row[]; days: string[]; onPick: (id: number) => void }) {
  const n = days.length;
  const at = (i: number) => `${(i / n) * 100}%`;
  const span = (s: Segment) => `${((s.end - s.start + 1) / n) * 100}%`;
  const ticks = days.map((d, i) => ({ d, i })).filter(({ i }) => i % 5 === 0);

  return (
    <div className="timeline-scroll">
      <div className="timeline" role="table" aria-label={`Theme timeline, ${rows.length} themes`}>
        <div className="timeline-row timeline-head" role="row">
          <span className="timeline-name" role="columnheader">
            Theme
          </span>
          <span className="timeline-track" role="columnheader" aria-label={`Last ${n} sessions`}>
            {ticks.map(({ d, i }) => (
              <span key={d} className="timeline-tick" style={{ left: at(i) }}>
                {shortDate(d)}
              </span>
            ))}
            <span className="timeline-tick today" style={{ right: 0 }}>
              Today
            </span>
          </span>
          <span className="timeline-strength" role="columnheader">
            Strength
          </span>
        </div>

        {rows.map(({ theme: t, segs }) => {
          const trail = t.trail ?? [];
          const fire = t.ignition?.on && t.ignition.since ? trail.findIndex((p) => p.d === t.ignition!.since) : -1;
          const diff = change(t);
          const now = segs[segs.length - 1];
          return (
            <div key={t.id} className="timeline-row" role="row">
              <span className="timeline-name" role="rowheader">
                <button type="button" onClick={() => onPick(t.id)} title={`Open ${t.name} in the list`}>
                  {t.name}
                </button>
              </span>
              <span className="timeline-track" role="cell">
                {ticks.map(({ i }) => (
                  <span key={i} className="timeline-grid" style={{ left: at(i) }} aria-hidden="true" />
                ))}
                {segs.map((s) => {
                  const tone = TONE[s.state];
                  const len = s.end - s.start + 1;
                  const label = `${STATE_LABEL[s.state]} · ${len}d`;
                  const from = trail[s.start]?.d;
                  const to = trail[s.end]?.d;
                  return (
                    <span
                      key={s.start}
                      className="timeline-bar"
                      style={{ left: at(s.start), width: span(s), background: tone.fill, borderLeftColor: tone.edge, color: tone.ink }}
                      title={`${STATE_LABEL[s.state]} from ${from ? shortDate(from) : "?"} to ${to ? shortDate(to) : "?"} (${len} sessions)`}
                    >
                      {len >= 4 && <span className="timeline-bar-label">{len >= 6 ? label : STATE_LABEL[s.state]}</span>}
                    </span>
                  );
                })}
                {segs.map((s) =>
                  s.start > 0 && (s.state === "emerging" || s.state === "leading") ? (
                    <span
                      key={`m${s.start}`}
                      className="timeline-milestone"
                      style={{ left: at(s.start), background: TONE[s.state].edge }}
                      title={`Turned ${STATE_LABEL[s.state]} on ${shortDate(trail[s.start].d)}`}
                    />
                  ) : null,
                )}
                {fire >= 0 && (
                  <span className="timeline-fire" style={{ left: `calc(${at(fire)} + ${50 / n}%)` }} title={`Ignition from ${shortDate(t.ignition!.since!)}`}>
                    <Flame size={13} strokeWidth={2.25} aria-hidden="true" />
                  </span>
                )}
                <span className="sr-only">
                  {segs.map((s) => `${STATE_LABEL[s.state]} for ${s.end - s.start + 1} sessions`).join(", then ")}. Now {STATE_LABEL[now.state]}.
                  {fire >= 0 ? " Ignition." : ""}
                </span>
              </span>
              <span className="timeline-strength" role="cell">
                <span className="timeline-score">
                  <span className="timeline-score-was">{t.scoreW ?? "–"}</span>
                  <span aria-hidden="true"> → </span>
                  <strong>{t.score}</strong>
                </span>
                <span className={diff > 0 ? "timeline-change up" : diff < 0 ? "timeline-change down" : "timeline-change flat"}>
                  {diff > 0 ? "▲" : diff < 0 ? "▼" : "–"}
                  {diff !== 0 && Math.abs(diff)}
                  <span className="sr-only"> strength points this week</span>
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Share image: the timeline drawn on a canvas with the LuxBoom header and disclaimer. */
async function timelineImage(rows: Row[], days: string[], asOf: string): Promise<Blob> {
  await document.fonts.ready;
  const sans = getComputedStyle(document.body).fontFamily || "Helvetica, Arial, sans-serif";
  const W = 1200;
  const top = 250;
  const rowH = 46;
  const H = top + rows.length * rowH + 110;
  const nameW = 250;
  const strengthW = 170;
  const trackX = 48 + nameW;
  const trackW = W - trackX - strengthW - 48;
  const n = days.length;
  const x = (i: number) => trackX + (i / n) * trackW;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Header with the LuxBoom mark.
  ctx.fillStyle = "#227728";
  ctx.beginPath();
  ctx.arc(76, 70, 24, 0, Math.PI * 2);
  ctx.fill();
  const diamond = (r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(76, 70 - r);
    ctx.lineTo(76 + r, 70);
    ctx.lineTo(76, 70 + r);
    ctx.lineTo(76 - r, 70);
    ctx.closePath();
    ctx.fill();
  };
  diamond(15, "#ffffff");
  diamond(11, "#9c27b0");
  ctx.fillStyle = "#0e1116";
  ctx.font = `700 32px ${sans}`;
  ctx.fillText("LuxBoom", 112, 81);
  ctx.font = `700 44px ${sans}`;
  ctx.fillText("Theme timeline", 48, 160);
  ctx.fillStyle = "#626a78";
  ctx.font = `500 22px ${sans}`;
  ctx.fillText(`NSE themes · last ${n} sessions · as of ${shortDate(asOf)}`, 48, 198);

  // Axis.
  ctx.font = `600 16px ${sans}`;
  ctx.fillStyle = "#626a78";
  for (let i = 0; i < n; i += 5) ctx.fillText(shortDate(days[i]), x(i), top - 14);
  ctx.textAlign = "right";
  ctx.fillText("Today", trackX + trackW, top - 14);
  ctx.fillText("Strength", W - 48, top - 14);
  ctx.textAlign = "left";

  const round = (rx: number, ry: number, rw: number, rh: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, r);
    ctx.fill();
  };

  rows.forEach(({ theme: t, segs }, r) => {
    const y = top + r * rowH;
    if (r % 2 === 1) {
      ctx.fillStyle = "#fafbfc";
      ctx.fillRect(40, y, W - 80, rowH);
    }
    ctx.fillStyle = "#0e1116";
    ctx.font = `600 19px ${sans}`;
    ctx.fillText(t.name, 48, y + 29, nameW - 16);
    for (let i = 0; i < n; i += 5) {
      ctx.fillStyle = "#eceef2";
      ctx.fillRect(x(i), y + 6, 1, rowH - 12);
    }
    for (const s of segs) {
      const tone = TONE[s.state];
      const bx = x(s.start) + 1;
      const bw = ((s.end - s.start + 1) / n) * trackW - 2;
      ctx.fillStyle = tone.fill;
      round(bx, y + 10, bw, rowH - 20, 6);
      ctx.fillStyle = tone.edge;
      round(bx, y + 10, 4, rowH - 20, 2);
      if (s.end - s.start + 1 >= 5) {
        ctx.fillStyle = tone.ink;
        ctx.font = `600 14px ${sans}`;
        ctx.fillText(STATE_LABEL[s.state], bx + 10, y + 28, bw - 14);
      }
    }
    // Milestones on top of the bars: a diamond on the bar's upper edge where the theme turned up.
    for (const s of segs) {
      if (s.start > 0 && (s.state === "emerging" || s.state === "leading")) {
        const mx = x(s.start);
        const my = y + 9;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(mx, my - 8);
        ctx.lineTo(mx + 8, my);
        ctx.lineTo(mx, my + 8);
        ctx.lineTo(mx - 8, my);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = TONE[s.state].edge;
        ctx.beginPath();
        ctx.moveTo(mx, my - 6);
        ctx.lineTo(mx + 6, my);
        ctx.lineTo(mx, my + 6);
        ctx.lineTo(mx - 6, my);
        ctx.closePath();
        ctx.fill();
      }
    }
    const diff = change(t);
    ctx.textAlign = "right";
    ctx.font = `700 19px ${sans}`;
    ctx.fillStyle = diff > 0 ? "#227728" : diff < 0 ? "#b22833" : "#626a78";
    ctx.fillText(`${diff > 0 ? "▲" : diff < 0 ? "▼" : ""}${diff === 0 ? "–" : Math.abs(diff)}`, W - 48, y + 29);
    ctx.fillStyle = "#3d4452";
    ctx.font = `500 17px ${sans}`;
    ctx.fillText(`${t.scoreW ?? "–"} → ${t.score}`, W - 110, y + 29);
    ctx.textAlign = "left";
  });

  // Today line.
  ctx.fillStyle = "#0e1116";
  ctx.fillRect(trackX + trackW, top - 6, 2, rows.length * rowH + 6);

  ctx.fillStyle = "#626a78";
  ctx.font = `500 18px ${sans}`;
  ctx.fillText("Educational example only. Not investment advice or a recommendation. Not registered with SEBI.", 48, H - 44);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
}

function ShareActions({ rows, days, asOf }: { rows: Row[]; days: string[]; asOf: string }) {
  const [status, setStatus] = useState<"idle" | "working" | "copied" | "error">("idle");
  const fileName = `luxboom-theme-timeline-${asOf}.png`;

  const download = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const run = async (action: "share" | "copy" | "download") => {
    setStatus("working");
    try {
      const blob = await timelineImage(rows, days, asOf);
      if (action === "share") {
        const file = new File([blob], fileName, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => undefined);
        else download(blob);
        setStatus("idle");
      } else if (action === "copy") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setStatus("copied");
        window.setTimeout(() => setStatus("idle"), 2000);
      } else {
        download(blob);
        setStatus("idle");
      }
    } catch {
      setStatus("error");
    }
  };

  const canCopy = typeof window !== "undefined" && "ClipboardItem" in window;
  const busy = status === "working";
  return (
    <div className="rotation-share">
      <button type="button" className="button primary" onClick={() => run("share")} disabled={busy}>
        <Share2 size={16} strokeWidth={1.75} aria-hidden="true" />
        {busy ? "Making image…" : "Share image"}
      </button>
      {canCopy && (
        <button type="button" className="button" onClick={() => run("copy")} disabled={busy}>
          {status === "copied" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          <span aria-live="polite">{status === "copied" ? "Copied" : "Copy"}</span>
        </button>
      )}
      <button type="button" className="button" onClick={() => run("download")} disabled={busy}>
        <Download size={16} strokeWidth={1.75} aria-hidden="true" />
        Download
      </button>
      {status === "error" && (
        <p className="form-msg error" role="alert">
          Couldn&apos;t make the image. Try Download instead.
        </p>
      )}
    </div>
  );
}
