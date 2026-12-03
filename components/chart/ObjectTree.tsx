"use client";

import { CandlestickChart, Eye, EyeOff, GripVertical } from "lucide-react";
import { useRef, useState } from "react";

// The Object tree, as on TradingView: every panel top to bottom and, in the candles' panel, its
// layers (the top row draws on top). Drag a row to move it: a layer changes its place in the stack,
// a lower panel's row moves that panel. The eye shows or hides it. Saved once for every stock.

export type TreeRow = { id: string; label: string; on: boolean; disabled?: boolean; toggle?: () => void; candles?: boolean };
export type TreePane = { id: string; rows: TreeRow[] };

type Drag = { kind: "layer" | "pane"; id: string; y: number; target: { index: number } | null };

const MAIN = "candle_pane";

export function ObjectTree({ panes, onLayers, onPanes }: { panes: TreePane[]; onLayers: (ids: string[]) => void; onPanes: (ids: string[]) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const main = panes.find((p) => p.id === MAIN);

  /** Where a drop at clientY lands: a layer index (main panel) or a panel index. */
  const targetAt = (kind: Drag["kind"], clientY: number): { index: number } | null => {
    const el = box.current;
    if (!el) return null;
    if (kind === "layer") {
      const rows = [...el.querySelectorAll<HTMLElement>(`[data-pane="${MAIN}"] [data-row]`)];
      let index = rows.length;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i].getBoundingClientRect();
        if (clientY < r.top + r.height / 2) {
          index = i;
          break;
        }
      }
      return { index };
    }
    const blocks = [...el.querySelectorAll<HTMLElement>("[data-pane]")];
    let index = blocks.length;
    for (let i = 0; i < blocks.length; i++) {
      const r = blocks[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) {
        index = i;
        break;
      }
    }
    return { index };
  };

  const start = (e: React.PointerEvent, kind: Drag["kind"], id: string) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ kind, id, y: e.clientY, target: null });
  };
  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    // A small move first, so a tap on the eye or the row is not a drag.
    if (!drag.target && Math.abs(e.clientY - drag.y) < 4) return;
    setDrag({ ...drag, target: targetAt(drag.kind, e.clientY) });
  };
  const end = () => {
    const d = drag;
    setDrag(null);
    if (!d?.target) return;
    const place = <T,>(list: T[], from: number, to: number) => {
      const out = [...list];
      const [x] = out.splice(from, 1);
      out.splice(from < to ? to - 1 : to, 0, x);
      return out;
    };
    if (d.kind === "layer" && main) {
      const ids = main.rows.map((r) => r.id);
      const from = ids.indexOf(d.id);
      if (from >= 0) onLayers(place(ids, from, d.target.index));
    } else {
      const ids = panes.map((p) => p.id);
      const from = ids.indexOf(d.id);
      if (from >= 0) onPanes(place(ids, from, d.target.index));
    }
  };

  const line = (kind: Drag["kind"], index: number) => drag?.target && drag.kind === kind && drag.target.index === index && <div className="ot-drop" aria-hidden="true" />;

  return (
    <div className="ot" ref={box} onPointerMove={move} onPointerUp={end} onPointerCancel={() => setDrag(null)}>
      <p className="ot-hint">Drag to change the order. Top rows draw on top. Saved for every stock.</p>
      {panes.map((p, pi) => (
        <div key={p.id}>
          {line("pane", pi)}
          <section className="ot-pane" data-pane={p.id} aria-label={p.id === MAIN ? "Price panel" : p.rows[0]?.label}>
            {p.rows.map((r, ri) => {
              const kind: Drag["kind"] = p.id === MAIN ? "layer" : "pane";
              const dragId = kind === "layer" ? r.id : p.id;
              return (
                <div key={r.id}>
                  {p.id === MAIN && line("layer", ri)}
                  <div
                    className="ot-row"
                    data-row=""
                    data-off={!r.on || undefined}
                    data-dragging={drag?.target && drag.id === dragId ? "" : undefined}
                    onPointerDown={(e) => start(e, kind, dragId)}
                  >
                    <GripVertical size={14} strokeWidth={1.8} className="ot-grip" aria-hidden="true" />
                    {r.candles ? <CandlestickChart size={17} strokeWidth={1.8} aria-hidden="true" /> : <Wave />}
                    <span className={r.candles ? "ot-label ot-main" : "ot-label"}>{r.label}</span>
                    {r.toggle && (
                      <button
                        type="button"
                        className="ot-eye"
                        aria-label={`${r.on ? "Hide" : "Show"} ${r.label}`}
                        disabled={r.disabled}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={r.toggle}
                      >
                        {r.on ? <Eye size={16} strokeWidth={1.8} /> : <EyeOff size={16} strokeWidth={1.8} />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {p.id === MAIN && line("layer", p.rows.length)}
          </section>
        </div>
      ))}
      {line("pane", panes.length)}
    </div>
  );
}

function Wave() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M3 14c2.5-5 5-5 7.5 0s5 5 7.5 0 2.5-3 3-3" />
    </svg>
  );
}

/** Layer ids top to bottom → KLineCharts zLevels: above the candles positive (higher draws later), below negative. */
export function layerZ(order: string[]): Record<string, number> {
  const c = order.indexOf("candles");
  const out: Record<string, number> = {};
  order.forEach((id, i) => {
    if (id === "candles") return;
    // Below the candles: drawn behind what is already there, so the nearest one is drawn first.
    out[id] = c >= 0 && i > c ? i - c - 1 - 100 : (c < 0 ? order.length : c) - i;
  });
  return out;
}

/** The saved order with any id it lacks put in its default place, and unknown ids dropped. */
export function fullOrder(saved: string[] | undefined, defaults: string[]): string[] {
  const keep = (saved ?? []).filter((id, i, a) => defaults.includes(id) && a.indexOf(id) === i);
  for (const id of defaults) {
    if (keep.includes(id)) continue;
    const d = defaults.indexOf(id);
    // After the nearest default neighbour above it that is already placed.
    let at = 0;
    for (let k = d - 1; k >= 0; k--) {
      const j = keep.indexOf(defaults[k]);
      if (j >= 0) {
        at = j + 1;
        break;
      }
    }
    keep.splice(at, 0, id);
  }
  return keep;
}
