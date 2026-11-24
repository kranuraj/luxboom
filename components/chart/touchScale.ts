// TradingView-style price scale on touch screens. KLineCharts 9 only does this with a mouse:
// - drag the price scale up / down: stretch or squeeze the candles (the scale stops auto-fitting);
// - then drag the chart up / down: move the candles up / down (sideways still scrolls in time);
// - double-tap the price scale: back to auto-fit.
import { DomPosition, type Chart } from "klinecharts";

type Range = { from: number; to: number; range: number; realFrom: number; realTo: number; realRange: number };
type YAxis = {
  getRange(): Range;
  setRange(r: Range): void;
  getAutoCalcTickFlag(): boolean;
  setAutoCalcTickFlag(on: boolean): void;
  convertToRealValue(v: number): number;
};
// Internal KLineCharts 9.8 methods (the same ones its mouse handling uses).
type Internal = Chart & {
  getDrawPaneById(id: string): { getAxisComponent(): YAxis } | null;
  adjustPaneViewport(h: boolean, w: boolean, update: boolean, adjustY: boolean, force?: boolean): void;
};

const PANE = "candle_pane";
const DOUBLE_TAP_MS = 320;

export function attachTouchPriceScale(chart: Chart, box: HTMLElement, busy: () => boolean): () => void {
  const c = chart as Internal;
  const axis = () => c.getDrawPaneById?.(PANE)?.getAxisComponent() ?? null;
  let mode: "scale" | "pan" | null = null;
  let startY = 0;
  let start: Range | null = null;
  let lastAxisTap = 0;

  const local = (t: Touch) => {
    const r = box.getBoundingClientRect();
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  };
  const inside = (p: { x: number; y: number }, b: { left: number; top: number; width: number; height: number } | null) =>
    Boolean(b) && p.x >= b!.left && p.x <= b!.left + b!.width && p.y >= b!.top && p.y <= b!.top + b!.height;

  const apply = (y: YAxis, from: number, to: number) => {
    const realFrom = y.convertToRealValue(from);
    const realTo = y.convertToRealValue(to);
    y.setAutoCalcTickFlag(false);
    y.setRange({ from, to, range: to - from, realFrom, realTo, realRange: realTo - realFrom });
    c.adjustPaneViewport(false, true, true, true);
  };

  const onStart = (e: TouchEvent) => {
    mode = null;
    if (e.touches.length !== 1) return;
    const y = axis();
    if (!y) return;
    const p = local(e.touches[0]);
    const pane = c.getSize(PANE, DomPosition.Root);
    const scale = c.getSize(PANE, DomPosition.YAxis);
    // The price scale's strip, using the whole candle pane's height.
    const onScale = scale && pane ? inside(p, { left: scale.left, top: pane.top, width: scale.width, height: pane.height }) : false;
    if (onScale) {
      const now = e.timeStamp;
      if (now - lastAxisTap < DOUBLE_TAP_MS) {
        lastAxisTap = 0;
        y.setAutoCalcTickFlag(true);
        c.adjustPaneViewport(false, true, true, true);
        e.preventDefault();
        return;
      }
      lastAxisTap = now;
      mode = "scale";
    } else if (!y.getAutoCalcTickFlag() && !busy() && inside(p, c.getSize(PANE, DomPosition.Main))) {
      mode = "pan";
    } else return;
    startY = p.y;
    start = { ...y.getRange() };
  };

  const onMove = (e: TouchEvent) => {
    if (!mode || !start || e.touches.length !== 1) return;
    if (mode === "pan" && busy()) return;
    const y = axis();
    const main = c.getSize(PANE, DomPosition.Main);
    if (!y || !main) return;
    const dy = local(e.touches[0]).y - startY;
    if (mode === "scale") {
      // Down squeezes the candles (more price range), up stretches them, around the middle.
      const range = start.range * Math.exp(dy / 160);
      const mid = (start.from + start.to) / 2;
      apply(y, mid - range / 2, mid + range / 2);
      e.preventDefault();
    } else {
      const shift = (start.range * dy) / main.height;
      apply(y, start.from + shift, start.to + shift);
    }
  };

  const onEnd = () => {
    mode = null;
    start = null;
  };

  box.addEventListener("touchstart", onStart, { capture: true, passive: false });
  box.addEventListener("touchmove", onMove, { capture: true, passive: false });
  box.addEventListener("touchend", onEnd, { capture: true });
  box.addEventListener("touchcancel", onEnd, { capture: true });
  return () => {
    box.removeEventListener("touchstart", onStart, { capture: true });
    box.removeEventListener("touchmove", onMove, { capture: true });
    box.removeEventListener("touchend", onEnd, { capture: true });
    box.removeEventListener("touchcancel", onEnd, { capture: true });
  };
}
