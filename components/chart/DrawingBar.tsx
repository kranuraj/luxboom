"use client";

import { Trash2 } from "lucide-react";
import { ColorPicker, WidthPicker } from "./ColorPicker";
import { SHAPES, SIZED, type DrawStyle, type ToolId } from "./tools";

// The bar over a selected drawing, kept simple: a colour and a 1 or 2 px line. Shapes: outline
// on/off with its colour, inside fill on/off with its colour (the colour picker has opacity).

const SIZES = [10, 12, 14, 16, 20, 24, 28, 32, 40, 48];

type Props = {
  tool: ToolId;
  style: DrawStyle;
  onChange: (s: DrawStyle) => void;
  onDelete: () => void;
};

export function DrawingBar({ tool, style: s, onChange, onDelete }: Props) {
  const shape = SHAPES.has(tool);
  const text = tool === "lbText";
  const emoji = tool === "lbEmoji";
  const set = (patch: Partial<DrawStyle>) => onChange({ ...s, ...patch, dash: "solid" });

  return (
    <div className="db" role="toolbar" aria-label="Drawing style" onMouseDown={(e) => e.stopPropagation()}>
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
        <div className="db-group">
          <WidthPicker label={shape ? "Outline" : "Line"} widths={[1, 2]} value={s.width >= 2 ? 2 : 1} onChange={(width) => set({ width })} />
        </div>
      )}
      {SIZED.has(tool) && (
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
