"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { AlarmClockPlus, Copy, Lock, LockOpen, Trash2 } from "lucide-react";
import { ColorPicker } from "./ColorPicker";
import { markSettingsChanged } from "@/lib/chart/settings-sync";
import { SHAPES, SIZED, type DrawStyle, type ToolId } from "./tools";

// The bar over a selected drawing, as on TradingView: colour, line width (1–4 px), line style, lock,
// clone and delete. Shapes: outline on/off with its colour, inside fill on/off with its colour.
// It always stays inside the chart, however it's dragged or the screen turns.

const POS_KEY = "lb_db_pos";
/** The lowest the bar's bottom edge may go: the end of the chart itself, above the footer line under it. */
const floorOf = (stage: HTMLElement) => {
  const top = stage.getBoundingClientRect().top;
  return (stage.querySelector(".ct-chart") ?? stage).getBoundingClientRect().bottom - top;
};
/** Where the bar was last dragged to, or null (never moved). */
function savedPos(): { x: number; y: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const p = JSON.parse(window.localStorage.getItem(POS_KEY) ?? "null");
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
  } catch {
    return null;
  }
}
const WEIGHTS = [
  { w: 300, label: "Small" },
  { w: 400, label: "Regular" },
  { w: 600, label: "Semi-bold" },
  { w: 700, label: "Bold" },
];
const SIZES = [10, 12, 14, 16, 20, 24, 28, 32, 40, 48];

type Props = {
  tool: ToolId;
  style: DrawStyle;
  onChange: (s: DrawStyle) => void;
  onDelete: () => void;
  onClone: () => void;
  locked: boolean;
  onLock: () => void;
  /** Lines and channels: make a price alert on this drawing. */
  onAlert?: () => void;
};

export function DrawingBar({ tool, style: s, onChange, onDelete, onClone, locked, onLock, onAlert }: Props) {
  const shape = SHAPES.has(tool);
  const text = tool === "lbText";
  const emoji = tool === "lbEmoji";
  const set = (patch: Partial<DrawStyle>) => onChange({ ...s, ...patch });
  const [open, setOpen] = useState<"width" | "dash" | "weight" | null>(null);

  // Dragged anywhere over the chart by its grip; the place is remembered (a share of the chart area).
  const ref = useRef<HTMLDivElement>(null);
  // Read before the first paint, so the bar opens in its place instead of jumping there.
  const [pos, setPos] = useState<{ x: number; y: number } | null>(savedPos);
  // Kept fully inside the chart: after any change of size (a phone turning, the bar growing) it's
  // pulled back in from whichever edge it went past.
  useLayoutEffect(() => {
    const fit = () => {
      const bar = ref.current;
      const stage = bar?.offsetParent as HTMLElement | null;
      if (!bar || !stage) return;
      const st = stage.getBoundingClientRect();
      const b = bar.getBoundingClientRect();
      const floor = floorOf(stage);
      const x = Math.min(Math.max(b.left - st.left, 4), Math.max(4, st.width - b.width - 4));
      const y = Math.min(Math.max(b.top - st.top, 4), Math.max(4, floor - b.height - 4));
      if (Math.abs(x - (b.left - st.left)) > 0.5 || Math.abs(y - (b.top - st.top)) > 0.5) {
        bar.style.left = `${x}px`;
        bar.style.top = `${y}px`;
        bar.style.transform = "none";
      }
    };
    fit();
    const stage = ref.current?.offsetParent as HTMLElement | null;
    const ro = new ResizeObserver(fit);
    if (stage) ro.observe(stage);
    if (ref.current) ro.observe(ref.current);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  });
  const drag = (e: React.PointerEvent) => {
    const bar = ref.current;
    const stage = bar?.offsetParent as HTMLElement | null;
    if (!bar || !stage) return;
    e.preventDefault();
    e.stopPropagation();
    const st = stage.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    const floor = floorOf(stage);
    const dx = e.clientX - b.left;
    const dy = e.clientY - b.top;
    let last = pos;
    const move = (ev: PointerEvent) => {
      const x = Math.min(Math.max(ev.clientX - dx - st.left, 4), Math.max(4, st.width - b.width - 4));
      const y = Math.min(Math.max(ev.clientY - dy - st.top, 4), Math.max(4, floor - b.height - 4));
      last = { x: x / st.width, y: y / st.height };
      bar.style.left = `${x}px`;
      bar.style.top = `${y}px`;
      bar.style.transform = "none";
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (!last) return;
      setPos(last);
      try {
        window.localStorage.setItem(POS_KEY, JSON.stringify(last));
      } catch {
        // private mode
      }
      markSettingsChanged();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div
      ref={ref}
      className="db"
      role="toolbar"
      aria-label="Drawing style"
      onMouseDown={(e) => e.stopPropagation()}
      style={pos ? { left: `${(pos.x * 100).toFixed(2)}%`, top: `${(pos.y * 100).toFixed(2)}%`, transform: "none" } : undefined}
    >
      <span className="db-grip" onPointerDown={drag} title="Drag to move" aria-hidden="true">
        <svg width="8" height="16" viewBox="0 0 8 16"><g fill="currentColor"><circle cx="2" cy="3" r="1.3" /><circle cx="6" cy="3" r="1.3" /><circle cx="2" cy="8" r="1.3" /><circle cx="6" cy="8" r="1.3" /><circle cx="2" cy="13" r="1.3" /><circle cx="6" cy="13" r="1.3" /></g></svg>
      </span>
      {!emoji && (
        <div className="db-group">
          {shape && <Toggle on={s.lineOn !== false} label="Outline" onClick={() => set({ lineOn: s.lineOn === false })} />}
          <ColorPicker label={shape ? "Outline" : text ? "Text" : "Line"} value={s.color} onChange={(color) => set({ color, ...(shape ? { lineOn: true } : {}) })} />
        </div>
      )}
      {shape && (
        <div className="db-group">
          <Toggle on={Boolean(s.fillOn)} label="Fill" onClick={() => set({ fillOn: !s.fillOn })} />
          <ColorPicker label="Fill" value={s.fill ?? "#2962ff33"} onChange={(f) => set({ fill: f, fillOn: true })} />
        </div>
      )}
      {!text && !emoji && (
        <div className="db-group db-menu">
          <button type="button" className="db-btn db-wide" aria-label="Line width" aria-haspopup="true" aria-expanded={open === "width"} title="Line width" onClick={() => setOpen(open === "width" ? null : "width")}>
            <span className="db-line" style={{ height: s.width }} aria-hidden="true" />
            {s.width}px
          </button>
          {open === "width" && (
            <div className="db-pop" role="menu">
              {[1, 2, 3, 4].map((w) => (
                <button key={w} type="button" role="menuitemradio" aria-checked={s.width === w} onClick={() => { set({ width: w }); setOpen(null); }}>
                  <span className="db-line" style={{ height: w }} aria-hidden="true" />
                  {w}px
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {!text && !emoji && (
        <div className="db-group db-menu">
          <button type="button" className="db-btn" aria-label="Line style" aria-haspopup="true" aria-expanded={open === "dash"} title="Line style" onClick={() => setOpen(open === "dash" ? null : "dash")}>
            <DashIcon dash={s.dash} />
          </button>
          {open === "dash" && (
            <div className="db-pop" role="menu">
              {(["solid", "dashed", "dotted"] as const).map((d) => (
                <button key={d} type="button" role="menuitemradio" aria-checked={s.dash === d} onClick={() => { set({ dash: d }); setOpen(null); }}>
                  <DashIcon dash={d} />
                  {d === "solid" ? "Line" : d === "dashed" ? "Dashed line" : "Dotted line"}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {text && (
        <div className="db-group db-menu">
          <button type="button" className="db-btn db-wide" aria-label="Font weight" aria-haspopup="true" aria-expanded={open === "weight"} title="Font weight" onClick={() => setOpen(open === "weight" ? null : "weight")}>
            <span style={{ fontWeight: s.weight ?? 400 }}>{WEIGHTS.find((w) => w.w === (s.weight ?? 400))?.label}</span>
          </button>
          {open === "weight" && (
            <div className="db-pop" role="menu">
              {WEIGHTS.map(({ w, label }) => (
                <button key={w} type="button" role="menuitemradio" aria-checked={(s.weight ?? 400) === w} onClick={() => { set({ weight: w }); setOpen(null); }}>
                  <span style={{ fontWeight: w }}>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {SIZED.has(tool) && !emoji && (
        <label className="db-group db-size" title="Size">
          <select value={s.size ?? (emoji ? 28 : 14)} onChange={(e) => set({ size: Number(e.target.value) })} aria-label="Size">
            {SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="db-group">
        {onAlert && (
          <button type="button" className="db-btn" aria-label="Add alert on drawing" title="Add alert" onClick={onAlert}>
            <AlarmClockPlus size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="db-btn" aria-label={locked ? "Unlock drawing" : "Lock drawing"} aria-pressed={locked} title={locked ? "Unlock" : "Lock"} onClick={onLock}>
          {locked ? <Lock size={16} strokeWidth={1.8} aria-hidden="true" /> : <LockOpen size={16} strokeWidth={1.8} aria-hidden="true" />}
        </button>
        <button type="button" className="db-btn" aria-label="Clone drawing" title="Clone" onClick={onClone}>
          <Copy size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button type="button" className="db-btn" aria-label="Delete drawing" title="Delete" onClick={onDelete}>
          <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" className="db-toggle" aria-checked={on} aria-label={label} title={`${label} ${on ? "on" : "off"}`} onClick={onClick}>
      <span aria-hidden="true" />
    </button>
  );
}

function DashIcon({ dash }: { dash: DrawStyle["dash"] }) {
  return (
    <svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true">
      <line x1="1" y1="5" x2="21" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray={dash === "dashed" ? "5 3" : dash === "dotted" ? "0.1 4" : undefined} />
    </svg>
  );
}
