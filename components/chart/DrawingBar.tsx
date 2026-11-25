"use client";

import { Lock, LockOpen, Trash2 } from "lucide-react";
import { ColorPicker, WidthPicker } from "./ColorPicker";
import { SHAPES, SIZED, type Dash, type DrawStyle, type ToolId } from "./tools";

// The floating toolbar over a selected drawing, as on TradingView: line (or outline) colour,
// thickness and style; for shapes an outline and a fill, each switchable, the fill with its own
// opacity; for text its colour, size and background; then lock and delete.

const DASHES: { id: Dash; label: string }[] = [
  { id: "solid", label: "Solid line" },
  { id: "dashed", label: "Dashed line" },
  { id: "dotted", label: "Dotted line" },
];
const SIZES = [10, 12, 14, 16, 20, 24, 28, 32, 40, 48];

type Props = {
  tool: ToolId;
  style: DrawStyle;
  locked: boolean;
  onChange: (s: DrawStyle) => void;
  onLock: () => void;
  onDelete: () => void;
};

export function DrawingBar({ tool, style: s, locked, onChange, onLock, onDelete }: Props) {
  const shape = SHAPES.has(tool);
  const text = tool === "lbText";
  const emoji = tool === "lbEmoji";
  const set = (patch: Partial<DrawStyle>) => onChange({ ...s, ...patch });
  const fill = s.fill ?? "#2962ff33";

  return (
    <div className="db" role="toolbar" aria-label="Drawing style" onMouseDown={(e) => e.stopPropagation()}>
      {!emoji && (
        <div className="db-group">
          {shape && <Toggle on={s.lineOn !== false} label="Outline" onClick={() => set({ lineOn: s.lineOn === false })} />}
          <ColorPicker label={shape ? "Outline" : text ? "Text" : "Line"} value={s.color} onChange={(color) => set({ color, ...(shape ? { lineOn: true } : {}) })} />
        </div>
      )}
      {(shape || text) && (
        <div className="db-group">
          <Toggle on={Boolean(s.fillOn)} label={text ? "Background" : "Fill"} onClick={() => set({ fillOn: !s.fillOn })} />
          <ColorPicker label={text ? "Background" : "Fill"} value={fill} onChange={(f) => set({ fill: f, fillOn: true })} />
        </div>
      )}
      {!text && !emoji && (
        <>
          <div className="db-group">
            <WidthPicker label={shape ? "Outline" : "Line"} value={s.width} onChange={(width) => set({ width })} />
          </div>
          <div className="db-group db-dashes" role="radiogroup" aria-label="Line style">
            {DASHES.map((d) => (
              <button key={d.id} type="button" role="radio" aria-checked={s.dash === d.id} aria-label={d.label} title={d.label} onClick={() => set({ dash: d.id })}>
                <svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true">
                  <line x1="1" y1="5" x2="21" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap={d.id === "dotted" ? "round" : "butt"} strokeDasharray={d.id === "dashed" ? "5 3" : d.id === "dotted" ? "0.1 4" : undefined} />
                </svg>
              </button>
            ))}
          </div>
        </>
      )}
      {SIZED.has(tool) && (
        <label className="db-group db-size" title="Size">
          <span className="sr-only">Size</span>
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
        <button type="button" className="db-btn" aria-pressed={locked} aria-label={locked ? "Unlock drawing" : "Lock drawing"} title={locked ? "Unlock" : "Lock"} onClick={onLock}>
          {locked ? <Lock size={16} strokeWidth={1.8} aria-hidden="true" /> : <LockOpen size={16} strokeWidth={1.8} aria-hidden="true" />}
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
