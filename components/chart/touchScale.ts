// TradingView-style touch handling that KLineCharts 9 only offers with a mouse, for every panel
// (candles, LuxRS, LuxVol):
// - drag a panel's price scale up / down: squeeze or stretch it (it stops auto-fitting);
// - then drag inside that panel up / down: move it up / down (sideways still scrolls in time);
// - double-tap a price scale: back to auto-fit;
// - drag the border between two panels: make the lower one taller or shorter.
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
type Box = { left: number; top: number; width: number; height: number };

const CANDLE = "candle_pane";
const DOUBLE_TAP_MS = 320;
/** How far from a border (px) a touch still grabs it. */
const BORDER_GRAB = 18;
export const MIN_PANE = 48;

export function attachTouchPriceScale(
  chart: Chart,
  box: HTMLElement,
  /** The panels on screen, top to bottom (candles first). */
  panes: () => string[],
  /** True while drawing or a drawing is selected (then the chart's own handling wins). */
  busy: () => boolean,
  /** After a panel was resized: its id and new height. */
  onResized: (id: string, height: number) => void,
  /** A double tap inside a panel (not on its price scale): make it fill the chart, or back. */
  onDoubleTapPane?: (id: string) => void,
): () => void {
  const c = chart as Internal;
  const minOf = (id: string) => Math.max(MIN_PANE, (c.getDrawPaneById(id) as unknown as { getOptions(): { minHeight?: number } } | null)?.getOptions().minHeight ?? 0);
  const axisOf = (id: string) => c.getDrawPaneById?.(id)?.getAxisComponent() ?? null;
  type Drag =
    | { kind: "scale"; pane: string; startY: number; start: Range }
    /** `engaged`: the drag has clearly gone up or down (until then it's a sideways scroll). */
    | { kind: "pan"; pane: string; startY: number; startX: number; start: Range; engaged: boolean }
    | { kind: "border"; upper: string; lower: string; startY: number; upperH: number; lowerH: number };
  let drag: Drag | null = null;
  let lastTap = { pane: "", at: 0 };
  let lastBodyTap = { pane: "", at: 0, x: 0, y: 0 };
  // As in TradingView's app: a border drags straight away, with a thin blue line while it is held.
  let picked: { upper: string; lower: string } | null = null;
  const bar = document.createElement("div");
  bar.className = "ct-divider-pick";
  bar.setAttribute("aria-hidden", "true");
  bar.hidden = true;
  box.appendChild(bar);
  const placeBar = () => {
    const lower = picked ? c.getSize(picked.lower, DomPosition.Root) : null;
    if (!picked || !lower) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    bar.style.top = `${lower.top}px`;
    bar.style.width = `${lower.width}px`;
  };

  const local = (t: Touch) => {
    const r = box.getBoundingClientRect();
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  };
  const inside = (p: { x: number; y: number }, b: Box | null) =>
    Boolean(b) && p.x >= b!.left && p.x <= b!.left + b!.width && p.y >= b!.top && p.y <= b!.top + b!.height;

  const apply = (y: YAxis, from: number, to: number) => {
    const realFrom = y.convertToRealValue(from);
    const realTo = y.convertToRealValue(to);
    y.setAutoCalcTickFlag(false);
    y.setRange({ from, to, range: to - from, realFrom, realTo, realRange: realTo - realFrom });
    c.adjustPaneViewport(false, true, true, true);
  };

  const onStart = (e: TouchEvent) => {
    drag = null;
    if (e.touches.length !== 1) return;
    const p = local(e.touches[0]);
    const ids = panes();

    // A border between two panels (the top of every panel below the candles).
    for (let k = 1; k < ids.length; k++) {
      const lower = c.getSize(ids[k], DomPosition.Root);
      const upper = c.getSize(ids[k - 1], DomPosition.Root);
      if (lower && upper && Math.abs(p.y - lower.top) <= BORDER_GRAB && p.x <= lower.left + lower.width) {
        e.preventDefault();
        e.stopPropagation();
        // Grab and drag straight away (the thin blue line shows while it is held).
        picked = { upper: ids[k - 1], lower: ids[k] };
        placeBar();
        drag = { kind: "border", upper: ids[k - 1], lower: ids[k], startY: p.y, upperH: upper.height, lowerH: lower.height };
        return;
      }
    }
    if (picked) {
      picked = null;
      placeBar();
    }

    for (const id of ids) {
      const pane = c.getSize(id, DomPosition.Root);
      if (!pane || p.y < pane.top || p.y > pane.top + pane.height) continue;
      const y = axisOf(id);
      if (!y) return;
      const scale = c.getSize(id, DomPosition.YAxis);
      if (scale && inside(p, { left: scale.left, top: pane.top, width: scale.width, height: pane.height })) {
        if (lastTap.pane === id && e.timeStamp - lastTap.at < DOUBLE_TAP_MS) {
          lastTap = { pane: "", at: 0 };
          y.setAutoCalcTickFlag(true);
          c.adjustPaneViewport(false, true, true, true);
          e.preventDefault();
          return;
        }
        lastTap = { pane: id, at: e.timeStamp };
        drag = { kind: "scale", pane: id, startY: p.y, start: { ...y.getRange() } };
      } else if (!busy() && inside(p, c.getSize(id, DomPosition.Main))) {
        // A double tap in the panel: it fills the chart (again: back to how it was).
        if (onDoubleTapPane && lastBodyTap.pane === id && e.timeStamp - lastBodyTap.at < DOUBLE_TAP_MS && Math.hypot(p.x - lastBodyTap.x, p.y - lastBodyTap.y) < 30) {
          lastBodyTap = { pane: "", at: 0, x: 0, y: 0 };
          onDoubleTapPane(id);
          e.preventDefault();
          return;
        }
        lastBodyTap = { pane: id, at: e.timeStamp, x: p.x, y: p.y };
        // Like TradingView: the chart moves up / down straight away (auto-fit turns off; A brings it back).
        // Indicator panels (LuxRS, LuxVol) keep fitting themselves: a drag inside one only scrolls in
        // time, so it can never slide away from the candles. Once its price scale is dragged by hand,
        // it moves up / down like the candles do.
        if (id !== CANDLE && y.getAutoCalcTickFlag()) return;
        drag = { kind: "pan", pane: id, startY: p.y, startX: p.x, start: { ...y.getRange() }, engaged: id === CANDLE && !y.getAutoCalcTickFlag() };
      }
      return;
    }
  };

  const onMove = (e: TouchEvent) => {
    if (!drag || e.touches.length !== 1) return;
    const dy = local(e.touches[0]).y - drag.startY;
    if (drag.kind === "border") {
      // The candles take whatever is left; between two indicator panels, one grows as the other shrinks.
      const lowerH = Math.max(minOf(drag.lower), drag.lowerH - dy);
      if (drag.upper === CANDLE) {
        // Keep at least 120 px of candles.
        chart.setPaneOptions({ id: drag.lower, height: Math.min(lowerH, drag.lowerH + drag.upperH - 120) });
      } else {
        // Never past either panel's own minimum (KLineCharts would hold it there and the candles would shrink).
        const total = drag.upperH + drag.lowerH;
        const lower = Math.max(minOf(drag.lower), Math.min(total - minOf(drag.upper), lowerH));
        chart.setPaneOptions({ id: drag.upper, height: total - lower });
        chart.setPaneOptions({ id: drag.lower, height: lower });
      }
      placeBar();
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (drag.kind === "pan" && busy()) return;
    const y = axisOf(drag.pane);
    const main = c.getSize(drag.pane, DomPosition.Main);
    if (!y || !main) return;
    if (drag.kind === "pan" && !drag.engaged) {
      const p = local(e.touches[0]);
      const ady = Math.abs(p.y - drag.startY);
      const adx = Math.abs(p.x - drag.startX);
      if (ady < 12 || ady < adx * 0.6) return; // still a sideways scroll
      // Starts from here, so the candles don't jump.
      drag.engaged = true;
      drag.startY = p.y;
      drag.start = { ...y.getRange() };
      return;
    }
    if (drag.kind === "scale") {
      // Down squeezes (more range), up stretches, around the middle.
      const range = drag.start.range * Math.exp(dy / 160);
      const mid = (drag.start.from + drag.start.to) / 2;
      apply(y, mid - range / 2, mid + range / 2);
      e.preventDefault();
    } else {
      const shift = (drag.start.range * dy) / main.height;
      apply(y, drag.start.from + shift, drag.start.to + shift);
    }
  };

  const onEnd = () => {
    if (drag?.kind === "border") {
      for (const id of [drag.upper, drag.lower]) {
        if (id === CANDLE) continue;
        const h = c.getSize(id, DomPosition.Root)?.height;
        if (h) onResized(id, Math.round(h));
      }
      picked = null;
      placeBar();
    }
    drag = null;
  };

  box.addEventListener("touchstart", onStart, { capture: true, passive: false });
  box.addEventListener("touchmove", onMove, { capture: true, passive: false });
  box.addEventListener("touchend", onEnd, { capture: true });
  box.addEventListener("touchcancel", onEnd, { capture: true });
  return () => {
    bar.remove();
    box.removeEventListener("touchstart", onStart, { capture: true });
    box.removeEventListener("touchmove", onMove, { capture: true });
    box.removeEventListener("touchend", onEnd, { capture: true });
    box.removeEventListener("touchcancel", onEnd, { capture: true });
  };
}

/**
 * Dragging the time scale (bottom axis) the TradingView way, with a mouse or a finger: drag right
 * and the candles squeeze towards the right edge (moving with the finger), drag left and they spread
 * out, keeping the newest candle where it is.
 * (KLineCharts zooms the other way round, around the pressed point.)
 */
export function attachTimeAxis(chart: Chart, box: HTMLElement): () => void {
  let startX: number | null = null;
  let startSpace = 0;

  const onAxis = (clientX: number, clientY: number) => {
    const r = box.getBoundingClientRect();
    const b = chart.getSize("x_axis_pane", DomPosition.Root);
    const y = clientY - r.top;
    const x = clientX - r.left;
    return Boolean(b) && y >= b!.top && y <= b!.top + b!.height && x >= b!.left && x <= b!.left + b!.width;
  };
  const begin = (clientX: number) => {
    startX = clientX;
    startSpace = chart.getBarSpace();
  };
  const move = (clientX: number) => {
    if (startX === null) return;
    // Dragging right squeezes the candles towards the right edge (they move with the finger), left spreads them.
    chart.setBarSpace(Math.max(1, Math.min(50, startSpace * Math.exp(-(clientX - startX) / 180))));
    box.dataset.barSpace = String(chart.getBarSpace());
  };
  const end = () => {
    startX = null;
  };

  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0 || !onAxis(e.clientX, e.clientY)) return;
    e.stopPropagation();
    e.preventDefault();
    begin(e.clientX);
    const onMove = (m: MouseEvent) => move(m.clientX);
    const onUp = () => {
      end();
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };
  const onTouchStart = (e: TouchEvent) => {
    // Any other touch (a second finger, or one elsewhere) ends an axis drag, so it can't stay on.
    if (e.touches.length !== 1 || !onAxis(e.touches[0].clientX, e.touches[0].clientY)) {
      end();
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    begin(e.touches[0].clientX);
  };
  const onTouchMove = (e: TouchEvent) => {
    if (startX === null || e.touches.length !== 1) return;
    e.stopPropagation();
    e.preventDefault();
    move(e.touches[0].clientX);
  };
  const onTouchEnd = () => end();

  box.addEventListener("mousedown", onMouseDown, { capture: true });
  box.addEventListener("touchstart", onTouchStart, { capture: true, passive: false });
  box.addEventListener("touchmove", onTouchMove, { capture: true, passive: false });
  box.addEventListener("touchend", onTouchEnd, { capture: true });
  // The phone can take a touch over (a system swipe, a call): without this the next drag anywhere
  // kept zooming the dates while the candles didn't follow.
  box.addEventListener("touchcancel", onTouchEnd, { capture: true });
  return () => {
    box.removeEventListener("mousedown", onMouseDown, { capture: true });
    box.removeEventListener("touchstart", onTouchStart, { capture: true });
    box.removeEventListener("touchmove", onTouchMove, { capture: true });
    box.removeEventListener("touchend", onTouchEnd, { capture: true });
    box.removeEventListener("touchcancel", onTouchEnd, { capture: true });
  };
}

type TimeScale = {
  startScroll?(): void;
  scroll?(distance: number): void;
  setBarSpace(space: number, adjustBefore?: () => void): void;
  coordinateToFloatIndex(x: number): number;
  _lastBarRightSideDiffBarCount: number;
};
type WithStore = Chart & {
  getChartStore(): { getTimeScaleStore(): TimeScale; getTooltipStore(): { setCrosshair(c?: unknown): void } };
};
const MIN_SPACE = 1;
const MAX_SPACE = 50;

/**
 * Two-finger pinch the way TradingView's app does it. KLineCharts' own pinch adds a fixed step per
 * finger movement (so it races ahead and stops at the limit), doesn't follow the fingers sideways,
 * and when one finger lifts the other resumes a stale scroll, so the chart jumps. Here the candle
 * between the fingers stays under them, the zoom follows the finger spread exactly, and nothing
 * moves after a pinch until all fingers are up.
 */
export function attachPinch(chart: Chart, box: HTMLElement): () => void {
  const c = chart as WithStore;
  let pinch: { dist: number; space: number; index: number } | null = null;
  let afterPinch = false;
  /** The finger left down after a pinch keeps panning, from where it is (no jump). */
  let lastX: number | null = null;

  const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  /** The fingers' midpoint, in the candle area's x. */
  const midX = (t: TouchList) => {
    const r = box.getBoundingClientRect();
    const main = chart.getSize("candle_pane", DomPosition.Main);
    return (t[0].clientX + t[1].clientX) / 2 - r.left - (main?.left ?? 0);
  };
  const clearCrosshair = () => c.getChartStore?.().getTooltipStore().setCrosshair();

  const onStart = (e: TouchEvent) => {
    if (e.touches.length < 2) return;
    const ts = c.getChartStore?.().getTimeScaleStore();
    if (!ts) return;
    e.stopPropagation();
    e.preventDefault();
    pinch = { dist: Math.max(1, spread(e.touches)), space: chart.getBarSpace(), index: ts.coordinateToFloatIndex(midX(e.touches)) };
    lastX = null;
    afterPinch = true;
    clearCrosshair();
  };
  const onMove = (e: TouchEvent) => {
    if (!afterPinch) return;
    // Pinching, or one finger left over from a pinch: the library never sees these moves.
    e.stopPropagation();
    e.preventDefault();
    const ts = c.getChartStore().getTimeScaleStore();
    if (!pinch || e.touches.length < 2) {
      if (e.touches.length !== 1) return;
      const x = e.touches[0].clientX;
      if (lastX !== null && x !== lastX) {
        const dx = x - lastX;
        const space = chart.getBarSpace();
        ts.setBarSpace(space + (space < MAX_SPACE ? 1e-6 : -1e-6), () => {
          ts._lastBarRightSideDiffBarCount -= dx / space;
        });
      }
      lastX = x;
      return;
    }
    let space = Math.max(MIN_SPACE, Math.min(MAX_SPACE, (pinch.space * spread(e.touches)) / pinch.dist));
    // The library skips an unchanged width, which would drop a two-finger pan.
    if (space === chart.getBarSpace()) space += space < MAX_SPACE ? 1e-6 : -1e-6;
    const x = midX(e.touches);
    const index = pinch.index;
    ts.setBarSpace(space, () => {
      ts._lastBarRightSideDiffBarCount += index - ts.coordinateToFloatIndex(x);
    });
    box.dataset.barSpace = String(chart.getBarSpace());
    clearCrosshair();
  };
  const onEnd = (e: TouchEvent) => {
    if (!afterPinch) return;
    // Lifts go through: KLineCharts must see its finger come up, or it ignores later touches.
    if (e.touches.length < 2) pinch = null;
    lastX = e.touches.length === 1 ? e.touches[0].clientX : null;
    if (e.touches.length === 0) {
      afterPinch = false;
      // It may treat the lift as a tap (it never saw the moves): drop the crosshair that would leave.
      window.setTimeout(clearCrosshair, 0);
    }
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

/**
 * With a mouse, dragging the chart up or down moves it straight away, as on TradingView (KLineCharts
 * only does that once the price scale has been dragged by hand). A mostly sideways drag stays a time
 * scroll with auto-fit on; once it clearly goes up or down, auto-fit turns off and this moves the
 * chart both ways from that point, so nothing jumps.
 */
export function attachMousePan(chart: Chart, box: HTMLElement, panes: () => string[], busy: () => boolean): () => void {
  const c = chart as Internal & WithStore;
  let drag: { pane: string; x0: number; y0: number; engaged: boolean; start: Range | null; ex: number; ey: number } | null = null;

  const local = (e: MouseEvent) => {
    const r = box.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = (e: MouseEvent) => {
    drag = null;
    if (e.button !== 0 || busy()) return;
    const p = local(e);
    for (const id of panes()) {
      const m = chart.getSize(id, DomPosition.Main);
      if (m && p.x >= m.left && p.x <= m.left + m.width && p.y >= m.top && p.y <= m.top + m.height) {
        const axis = c.getDrawPaneById?.(id)?.getAxisComponent();
        // Already hand-scaled: KLineCharts moves it up / down itself.
        if (!axis || !axis.getAutoCalcTickFlag()) return;
        drag = { pane: id, x0: p.x, y0: p.y, engaged: false, start: null, ex: 0, ey: 0 };
        return;
      }
    }
  };
  const onMove = (e: MouseEvent) => {
    if (!drag || (e.buttons & 1) === 0) return;
    const p = local(e);
    const axis = c.getDrawPaneById?.(drag.pane)?.getAxisComponent();
    const main = chart.getSize(drag.pane, DomPosition.Main);
    if (!axis || !main) return;
    if (!drag.engaged) {
      const ady = Math.abs(p.y - drag.y0);
      if (ady < 12 || ady < Math.abs(p.x - drag.x0) * 0.6) return;
      drag.engaged = true;
      drag.start = { ...axis.getRange() };
      drag.ex = p.x;
      drag.ey = p.y;
      c.getChartStore().getTimeScaleStore().startScroll?.();
    }
    // From here on this drag is ours (the library would replay it from the press point).
    e.stopPropagation();
    const s = drag.start!;
    const shift = (s.range * (p.y - drag.ey)) / main.height;
    const from = s.from + shift;
    const to = s.to + shift;
    const realFrom = axis.convertToRealValue(from);
    const realTo = axis.convertToRealValue(to);
    axis.setAutoCalcTickFlag(false);
    axis.setRange({ from, to, range: to - from, realFrom, realTo, realRange: realTo - realFrom });
    c.getChartStore().getTimeScaleStore().scroll?.(p.x - drag.ex);
    c.adjustPaneViewport(false, true, true, true);
  };
  const onUp = () => {
    drag = null;
  };
  box.addEventListener("mousedown", onDown, { capture: true });
  window.addEventListener("mousemove", onMove, { capture: true });
  window.addEventListener("mouseup", onUp, { capture: true });
  return () => {
    box.removeEventListener("mousedown", onDown, { capture: true });
    window.removeEventListener("mousemove", onMove, { capture: true });
    window.removeEventListener("mouseup", onUp, { capture: true });
  };
}

/**
 * As in TradingView's app, a drag always scrolls the chart. KLineCharts remembers where the last tap
 * was and, when the next touch lands within 10 px of it, moves the crosshair (and the date at the
 * bottom) instead of the chart, which looked like the dates moving on their own. A long press still
 * gives the crosshair to drag: the library sets it during the press, after this has run.
 */
export function attachDragScrolls(chart: Chart, box: HTMLElement): () => void {
  type Ev = { _touchCoordinate: unknown; _touchCancelCrosshair: boolean };
  const onStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    const ev = (chart as unknown as { _chartEvent?: Ev })._chartEvent;
    if (ev && ev._touchCoordinate) {
      ev._touchCoordinate = null;
      (chart as WithStore).getChartStore?.().getTooltipStore().setCrosshair();
    }
  };
  box.addEventListener("touchstart", onStart, { capture: true, passive: true });
  return () => box.removeEventListener("touchstart", onStart, { capture: true });
}

/**
 * Crosshair on touch, as in TradingView's app: a tap never brings it up (and hides one that is
 * showing); a long press brings it up and it then follows the finger (KLineCharts' own long tap).
 */
export function tapHidesCrosshair(chart: Chart): void {
  type Ev = {
    tapEvent(e: unknown): boolean;
    _touchCoordinate: unknown;
    _touchCancelCrosshair: boolean;
    __lbTap?: boolean;
    _chart: { getChartStore(): { getTooltipStore(): { setCrosshair(c?: unknown, o?: unknown): void } }; updatePane(level: number): void };
  };
  const ev = (chart as unknown as { _chartEvent?: Ev })._chartEvent;
  if (!ev || ev.__lbTap) return;
  ev.__lbTap = true;
  const original = ev.tapEvent.bind(ev);
  ev.tapEvent = (e: unknown) => {
    const was = ev._touchCoordinate;
    const consumed = original(e);
    // Only the plain tap that just put the crosshair up (not a tap on a drawing).
    if (consumed && ev._touchCoordinate !== null && ev._touchCoordinate !== was) {
      ev._touchCoordinate = null;
      ev._chart.getChartStore().getTooltipStore().setCrosshair();
      ev._chart.updatePane(1);
    }
    return consumed;
  };
}
