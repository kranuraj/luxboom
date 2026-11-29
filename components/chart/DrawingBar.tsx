"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { ColorPicker, WidthPicker } from "./ColorPicker";
import { markSettingsChanged } from "@/lib/chart/settings-sync";
import { SHAPES, SIZED, type DrawStyle, type ToolId } from "./tools";

// The bar over a selected drawing, kept simple: a colour and a 1 or 2 px line. Shapes: outline
// on/off with its colour, inside fill on/off with its colour (the colour picker has opacity).

const POS_KEY = "lb_db_pos";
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

  // Dragged anywhere over the chart by its grip; the place is remembered (a share of the chart area).
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    try {
      const p = JSON.parse(window.localStorage.getItem(POS_KEY) ?? "null");
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) setPos({ x: p.x, y: p.y });
    } catch {
      // none saved
    }
  }, []);
  const drag = (e: React.PointerEvent) => {
    const bar = ref.current;
    const stage = bar?.offsetParent as HTMLElement | null;
    if (!bar || !stage) return;
    e.preventDefault();
    e.stopPropagation();
    const st = stage.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    const dx = e.clientX - b.left;
    const dy = e.clientY - b.top;
    let last = pos;
    const move = (ev: PointerEvent) => {
      const x = Math.min(Math.max(ev.clientX - dx - st.left, 0), Math.max(0, st.width - b.width));
      const y = Math.min(Math.max(ev.clientY - dy - st.top, 0), Math.max(0, st.height - b.height));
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
      style={pos ? { left: `min(${(pos.x * 100).toFixed(2)}%, calc(100% - 60px))`, top: `min(${(pos.y * 100).toFixed(2)}%, calc(100% - 46px))`, transform: "none" } : undefined}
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
