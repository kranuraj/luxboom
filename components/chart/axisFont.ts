// TradingView makes every other price on the scale bold (the rounder steps: 600, 640, 680…).
// KLineCharts draws all of a scale's labels in one style, so this hooks the price-scale canvases'
// fillText: a label in the price-scale colour gets bold when it falls on every second step.
import { DomPosition, type Chart } from "klinecharts";

type Internal = Chart & { getDrawPaneById(id: string): { getAxisComponent(): { getTicks(): { value: number }[] } } | null };

const HOOKED = Symbol("lbAxisFont");
const INK = Symbol("lbAxisInk");

export function boldEveryOtherPrice(chart: Chart, box: HTMLElement, panes: string[], ink: () => string, last?: () => number | undefined) {
  const c = chart as Internal;
  const rootBox = box.getBoundingClientRect();
  for (const id of panes) {
    const scale = c.getSize(id, DomPosition.YAxis);
    if (!scale) continue;
    for (const canvas of box.querySelectorAll("canvas")) {
      const r = canvas.getBoundingClientRect();
      // This pane's price-scale canvases (same place as its y axis).
      if (Math.abs(r.left - rootBox.left - scale.left) > 2 || Math.abs(r.top - rootBox.top - scale.top) > 2) continue;
      const ctx = canvas.getContext("2d") as (CanvasRenderingContext2D & { [HOOKED]?: boolean; [INK]?: () => string }) | null;
      if (!ctx) continue;
      ctx[INK] = ink; // the theme may have changed since the hook went in
      if (ctx[HOOKED]) continue;
      ctx[HOOKED] = true;
      const fill = ctx.fillText.bind(ctx);
      ctx.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
        const color = String(ctx.fillStyle).toLowerCase();
        if (color === (ctx[INK]?.() ?? "").toLowerCase()) {
          const v = Number(String(text).replace(/,/g, ""));
          const ticks = c.getDrawPaneById?.(id)?.getAxisComponent().getTicks() ?? [];
          const step = ticks.length > 1 ? Math.abs(Number(ticks[1].value) - Number(ticks[0].value)) : 0;
          // A label behind the last-price tag would stick out beside it, so the tag stands alone.
          const now = id === "candle_pane" ? last?.() : undefined;
          if (now != null && Number.isFinite(v)) {
            const at = (value: number) => (c.convertToPixel({ value }, { paneId: id }) as { y?: number }).y;
            const [a, b] = [at(v), at(now)];
            if (a != null && b != null && Math.abs(a - b) < 11) return;
          }
          if (Number.isFinite(v) && step > 0) {
            const bold = Math.round(v / step) % 2 === 0;
            const font = ctx.font;
            ctx.font = font.replace(/^(normal|bold|\d{3})\s/, "").replace(/^/, bold ? "bold " : "normal ");
            fill(text, x, y, maxWidth);
            ctx.font = font;
            return;
          }
        }
        fill(text, x, y, maxWidth);
      };
    }
  }
}
