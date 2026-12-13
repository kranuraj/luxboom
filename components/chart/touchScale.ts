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
/** Below a border, the top strip of the lower panel (where its table sits) also grabs the border. */
const BORDER_GRAB_BELOW = 34;
export const MIN_PANE = 48;

/** A touch or click on something open over the chart (search, menus, dialogs) is never the chart's. */
function onOverlay(e: Event): boolean {
  return Boolean((e.target as HTMLElement | null)?.closest?.('[role="dialog"], [role="menu"], .ct-pop'));
}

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
  // As in TradingView: a first tap / click picks a border (a thin blue line); only a picked border drags.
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

  type Border = { upper: string; lower: string; upperH: number; lowerH: number };
  const resizeBorder = (drag: Border, dy: number) => {
    // The candles take whatever is left; between two indicator panels, one grows as the other shrinks.
    const lowerH = Math.max(minOf(drag.lower), drag.lowerH - dy);
    if (drag.upper === CANDLE) {
      // Keep at least 120 px of candles.
      chart.setPaneOptions({ id: drag.lower, height: Math.min(lowerH, drag.lowerH + drag.upperH - 120) });
    } else if (drag.lower === CANDLE) {
      // A panel moved above the candles: it grows or shrinks, the candles take the rest (at least 120 px).
      const upperH = Math.max(minOf(drag.upper), Math.min(drag.upperH + dy, drag.upperH + drag.lowerH - 120));
      chart.setPaneOptions({ id: drag.upper, height: upperH });
    } else {
      // Never past either panel's own minimum (KLineCharts would hold it there and the candles would shrink).
      const total = drag.upperH + drag.lowerH;
      const lower = Math.max(minOf(drag.lower), Math.min(total - minOf(drag.upper), lowerH));
      chart.setPaneOptions({ id: drag.upper, height: total - lower });
      chart.setPaneOptions({ id: drag.lower, height: lower });
    }
    placeBar();
  };
  /** After a border drag: save both panels' heights and redraw every panel from scratch. */
  const finishBorder = (d: Border) => {
    for (const id of [d.upper, d.lower]) {
      if (id === CANDLE) continue;
      const h = c.getSize(id, DomPosition.Root)?.height;
      if (h) onResized(id, Math.round(h));
    }
    requestAnimationFrame(() => unstickChart(chart));
  };
  // A tap that only picked a border: its end must not reach the chart either.
  let touchPick = false;

  const onStart = (e: TouchEvent) => {
    touchPick = false;
    drag = null;
    if (onOverlay(e)) {
      picked = null;
      placeBar();
      return;
    }
    if (e.touches.length !== 1) return;
    const p = local(e.touches[0]);
    const ids = panes();

    // A border between two panels (the top of every panel below the candles).
    for (let k = 1; k < ids.length; k++) {
      const lower = c.getSize(ids[k], DomPosition.Root);
      const upper = c.getSize(ids[k - 1], DomPosition.Root);
      if (lower && upper && p.y >= lower.top - BORDER_GRAB && p.y <= lower.top + BORDER_GRAB_BELOW && p.x <= lower.left + lower.width) {
        e.preventDefault();
        e.stopPropagation();
        // As in TradingView: the first tap picks the border (a thin blue line); only a picked border drags.
        if (picked?.upper === ids[k - 1] && picked.lower === ids[k]) {
          drag = { kind: "border", upper: ids[k - 1], lower: ids[k], startY: p.y, upperH: upper.height, lowerH: lower.height };
        } else {
          picked = { upper: ids[k - 1], lower: ids[k] };
          placeBar();
          touchPick = true;
        }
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
        // Indicator panels (LuxRS, LuxVol, RSI) never slide up or down under a finger: a drag inside one
        // only scrolls in time, so a drag meant to resize a panel can't move one away from the candles.
        // (Its price scale can still be squeezed by dragging the scale itself; A puts it back.)
        if (id !== CANDLE) return;
        drag = { kind: "pan", pane: id, startY: p.y, startX: p.x, start: { ...y.getRange() }, engaged: id === CANDLE && !y.getAutoCalcTickFlag() };
      }
      return;
    }
  };

  const onMove = (e: TouchEvent) => {
    if (!drag || e.touches.length !== 1) return;
    const dy = local(e.touches[0]).y - drag.startY;
    if (drag.kind === "border") {
      resizeBorder(drag, dy);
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

  const onEnd = (e: TouchEvent) => {
    if (drag?.kind === "border") {
      // The chart never saw this touch begin (the border took it), so it mustn't see it end either:
      // a lone "end" can leave its own scroll state half-done, and the panels stop moving together.
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      // The border stays picked (blue), ready for another drag, until a tap elsewhere.
      finishBorder(drag);
    } else if (touchPick) {
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
    }
    drag = null;
  };

  // Mouse, as in TradingView: hovering a border does nothing; a click picks it (thin blue line), and
  // only then does pressing on it drag. KLineCharts' own border drag never sees these presses.
  const MOUSE_GRAB = 4;
  let mouseDrag: (Border & { startY: number }) | null = null;
  const borderAt = (y: number, x: number) => {
    const ids = panes();
    for (let k = 1; k < ids.length; k++) {
      const lower = c.getSize(ids[k], DomPosition.Root);
      const upper = c.getSize(ids[k - 1], DomPosition.Root);
      if (lower && upper && Math.abs(y - lower.top) <= MOUSE_GRAB && x <= lower.left + lower.width) return { upper: ids[k - 1], lower: ids[k], upperH: upper.height, lowerH: lower.height };
    }
    return null;
  };
  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0 || onOverlay(e)) return;
    const r = box.getBoundingClientRect();
    const b = borderAt(e.clientY - r.top, e.clientX - r.left);
    if (!b) {
      if (picked) {
        picked = null;
        placeBar();
        box.removeAttribute("data-border-picked");
      }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (picked?.upper === b.upper && picked.lower === b.lower) {
      mouseDrag = { ...b, startY: e.clientY };
    } else {
      picked = { upper: b.upper, lower: b.lower };
      placeBar();
      box.setAttribute("data-border-picked", "");
    }
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!mouseDrag) return;
    e.preventDefault();
    resizeBorder(mouseDrag, e.clientY - mouseDrag.startY);
  };
  const onMouseUp = () => {
    if (!mouseDrag) return;
    finishBorder(mouseDrag);
    mouseDrag = null;
  };
  // Hover: the resize cursor only over the picked border.
  const onHover = (e: MouseEvent) => {
    if (mouseDrag) return;
    const r = box.getBoundingClientRect();
    const b = picked ? borderAt(e.clientY - r.top, e.clientX - r.left) : null;
    const on = Boolean(b && picked && b.upper === picked.upper && b.lower === picked.lower);
    if (on) box.setAttribute("data-border-hover", "");
    else box.removeAttribute("data-border-hover");
  };
  box.addEventListener("mousedown", onMouseDown, { capture: true });
  box.addEventListener("mousemove", onHover);
  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);

  box.addEventListener("touchstart", onStart, { capture: true, passive: false });
  box.addEventListener("touchmove", onMove, { capture: true, passive: false });
  box.addEventListener("touchend", onEnd, { capture: true });
  box.addEventListener("touchcancel", onEnd, { capture: true });
  return () => {
    bar.remove();
    box.removeEventListener("mousedown", onMouseDown, { capture: true });
    box.removeEventListener("mousemove", onHover);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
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
export function attachTimeAxis(chart: Chart, box: HTMLElement, resetZoom?: () => void): () => void {
  let startX: number | null = null;
  /** A double tap on the dates puts the zoom back to the start (TradingView's app). */
  let lastTap = 0;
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
    if (onOverlay(e)) return;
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
    if (onOverlay(e)) return;
    // Any other touch (a second finger, or one elsewhere) ends an axis drag, so it can't stay on.
    if (e.touches.length !== 1 || !onAxis(e.touches[0].clientX, e.touches[0].clientY)) {
      end();
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    if (resetZoom && e.timeStamp - lastTap < DOUBLE_TAP_MS) {
      lastTap = 0;
      resetZoom();
      return;
    }
    lastTap = e.timeStamp;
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
  __eqvOrig?: { toIndex(x: number): number };
};
// Volume candles swap in an index ⇄ pixel map that depends on the very offset being set, so anchoring
// the zoom with it flip-flopped between two answers every frame (the pinch shake). Use the plain one.
const linearIndex = (ts: TimeScale, x: number) => (ts.__eqvOrig ? ts.__eqvOrig.toIndex(x) : ts.coordinateToFloatIndex(x));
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
  /** `d` / `x`: the fingers' spread and midpoint, smoothed (fingers wobble a pixel or two all the time). */
  let pinch: { dist: number; space: number; index: number; d: number; x: number; td: number; tx: number } | null = null;
  /** Share of the way to the fingers covered each frame. */
  const EASE = 0.45;
  let frame = 0;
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
  /**
   * KLineCharts saw only the first finger land, so half a second into a pinch it took that finger for a
   * long press: up came the crosshair (cleared again each frame: a flicker) and its crosshair mode stayed
   * on after the zoom. Its long-press timer is stopped as soon as the second finger lands.
   */
  type Syn = { _clearLongTapTimeout?: () => void; _longTapActive?: boolean };
  type Ev = { _event?: Syn; _touchCoordinate: unknown; _touchCancelCrosshair: boolean };
  const noLongPress = () => {
    const ev = (chart as unknown as { _chartEvent?: Ev })._chartEvent;
    if (!ev) return;
    ev._event?._clearLongTapTimeout?.();
    if (ev._event) ev._event._longTapActive = false;
    ev._touchCoordinate = null;
  };
  /**
   * The price scale holds still while the fingers zoom: refitting it every frame, as bars came in and out
   * at the edges, made the candles jump up and down (the "vibration"). It fits again once the fingers lift.
   */
  let heldAuto = false;
  const yAxis = () => (chart as Internal).getDrawPaneById?.(CANDLE)?.getAxisComponent() ?? null;
  const holdScale = () => {
    const y = yAxis();
    if (!y || !y.getAutoCalcTickFlag()) return;
    heldAuto = true;
    y.setAutoCalcTickFlag(false);
  };
  /**
   * The price scale's width holds too. It follows its widest label, and the labels of the lower panels
   * change as candles come in and out at the edges: the candle area grew and shrank by a few pixels on
   * alternate frames, so the candles jumped sideways back and forth (seen in a log from a real phone).
   */
  let heldWidth: unknown = null;
  const holdWidth = () => {
    if (heldWidth !== null) return;
    const w = chart.getSize(CANDLE, DomPosition.YAxis)?.width;
    if (!w) return;
    heldWidth = (chart.getStyles().yAxis as { size?: unknown }).size ?? "auto";
    chart.setStyles({ yAxis: { size: Math.ceil(w) } } as never);
  };
  const releaseWidth = () => {
    if (heldWidth === null) return;
    chart.setStyles({ yAxis: { size: heldWidth } } as never);
    heldWidth = null;
  };
  const releaseScale = () => {
    releaseWidth();
    if (!heldAuto) return;
    heldAuto = false;
    yAxis()?.setAutoCalcTickFlag(true);
    (chart as Internal).adjustPaneViewport(false, true, true, true);
  };

  const onStart = (e: TouchEvent) => {
    if (onOverlay(e)) return;
    if (e.touches.length < 2) return;
    noLongPress();
    holdWidth();
    holdScale();
    const ts = c.getChartStore?.().getTimeScaleStore();
    if (!ts) return;
    e.stopPropagation();
    e.preventDefault();
    const d = Math.max(1, spread(e.touches));
    const x = midX(e.touches);
    pinch = { dist: d, space: chart.getBarSpace(), index: linearIndex(ts, x), d, x, td: d, tx: x };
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
    // Steady zoom: the fingers' spread and midpoint are targets the chart eases towards a little every
    // frame (a low-pass filter). Following every pixel made the candles shake; a dead zone made the
    // zoom move in steps. This moves smoothly and still ends exactly under the fingers.
    // A small step back against the way the fingers are going is wobble, not a real change of mind.
    const follow = (now: number, target: number, from: number, wobble: number) =>
      Math.sign(now - target) === Math.sign(target - from) || Math.abs(now - target) > wobble ? now : target;
    // The spread carries both fingers' wobble, so it gets twice the allowance.
    pinch.td = follow(spread(e.touches), pinch.td, pinch.d, 6);
    // Two fingers moved together pan the chart, as on TradingView. The same wobble allowance keeps one
    // finger moving faster than the other from sliding it.
    pinch.tx = follow(midX(e.touches), pinch.tx, pinch.x, 6);
    if (!frame) frame = requestAnimationFrame(step);
  };
  const step = () => {
    frame = 0;
    const p = pinch;
    if (!p) return;
    const ts = c.getChartStore().getTimeScaleStore();
    p.d += (p.td - p.d) * EASE;
    p.x += (p.tx - p.x) * EASE;
    let space = Math.max(MIN_SPACE, Math.min(MAX_SPACE, (p.space * p.d) / p.dist));
    // The library skips an unchanged width, which would drop a two-finger pan.
    if (space === chart.getBarSpace()) space += space < MAX_SPACE ? 1e-6 : -1e-6;
    ts.setBarSpace(space, () => {
      ts._lastBarRightSideDiffBarCount += p.index - linearIndex(ts, p.x);
    });
    box.dataset.barSpace = String(chart.getBarSpace());
    clearCrosshair();
    // Keep easing until the chart has caught up with the fingers.
    if (Math.abs(p.td - p.d) > 0.3 || Math.abs(p.tx - p.x) > 0.3) frame = requestAnimationFrame(step);
  };
  const onEnd = (e: TouchEvent) => {
    if (!afterPinch) return;
    // Lifts go through: KLineCharts must see its finger come up, or it ignores later touches.
    if (e.touches.length < 2) {
      // The zoom stays exactly where it is when a finger lifts (no easing on afterwards).
      pinch = null;
      cancelAnimationFrame(frame);
      frame = 0;
    }
    lastX = e.touches.length === 1 ? e.touches[0].clientX : null;
    if (e.touches.length === 0) {
      afterPinch = false;
      noLongPress();
      releaseScale();
      // It may treat the lift as a tap (it never saw the moves): drop the crosshair that would leave.
      window.setTimeout(clearCrosshair, 0);
    }
  };

  // iPhone Safari zooms the whole page on its own pinch gesture as well; the chart does the zooming.
  const noPageZoom = (e: Event) => e.preventDefault();
  box.addEventListener("touchstart", onStart, { capture: true, passive: false });
  box.addEventListener("touchmove", onMove, { capture: true, passive: false });
  box.addEventListener("touchend", onEnd, { capture: true });
  box.addEventListener("touchcancel", onEnd, { capture: true });
  box.addEventListener("gesturestart", noPageZoom, { passive: false });
  box.addEventListener("gesturechange", noPageZoom, { passive: false });
  return () => {
    box.removeEventListener("touchstart", onStart, { capture: true });
    box.removeEventListener("touchmove", onMove, { capture: true });
    box.removeEventListener("touchend", onEnd, { capture: true });
    box.removeEventListener("touchcancel", onEnd, { capture: true });
    box.removeEventListener("gesturestart", noPageZoom);
    box.removeEventListener("gesturechange", noPageZoom);
    cancelAnimationFrame(frame);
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

  const local = (e: { clientX: number; clientY: number }) => {
    const r = box.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: Event, pt: { clientX: number; clientY: number }) => {
    drag = null;
    if (onOverlay(e) || busy()) return;
    const p = local(pt);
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
  const onDown = (e: MouseEvent) => {
    if (e.button === 0) down(e, e);
    else drag = null;
  };
  const onMove = (e: MouseEvent) => {
    if ((e.buttons & 1) === 0) return;
    move(e, e);
  };
  // On a phone the same: a drag up or down moves the chart up or down (TradingView's app).
  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 1) down(e, e.touches[0]);
    else drag = null;
  };
  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length !== 1) return (drag = null);
    if (move(e, e.touches[0])) e.preventDefault();
  };
  const move = (e: Event, pt: { clientX: number; clientY: number }): boolean => {
    if (!drag) return false;
    const p = local(pt);
    const axis = c.getDrawPaneById?.(drag.pane)?.getAxisComponent();
    const main = chart.getSize(drag.pane, DomPosition.Main);
    if (!axis || !main) return false;
    if (!drag.engaged) {
      const ady = Math.abs(p.y - drag.y0);
      if (ady < 12 || ady < Math.abs(p.x - drag.x0) * 0.6) return false;
      drag.engaged = true;
      drag.start = { ...axis.getRange() };
      drag.ex = p.x;
      drag.ey = p.y;
      c.getChartStore().getTimeScaleStore().startScroll?.();
      // The library no longer sees this finger move, so it would take it for a long press.
      const ev = (chart as unknown as { _chartEvent?: { _event?: { _clearLongTapTimeout?: () => void }; _touchCoordinate: unknown } })._chartEvent;
      ev?._event?._clearLongTapTimeout?.();
      if (ev) ev._touchCoordinate = null;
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
    return true;
  };
  const onUp = () => {
    drag = null;
  };
  box.addEventListener("mousedown", onDown, { capture: true });
  window.addEventListener("mousemove", onMove, { capture: true });
  window.addEventListener("mouseup", onUp, { capture: true });
  box.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
  box.addEventListener("touchmove", onTouchMove, { capture: true, passive: false });
  box.addEventListener("touchend", onUp, { capture: true });
  box.addEventListener("touchcancel", onUp, { capture: true });
  return () => {
    box.removeEventListener("touchstart", onTouchStart, { capture: true });
    box.removeEventListener("touchmove", onTouchMove, { capture: true });
    box.removeEventListener("touchend", onUp, { capture: true });
    box.removeEventListener("touchcancel", onUp, { capture: true });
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
    if (onOverlay(e)) return;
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

/**
 * The permanent fix for frozen panels. KLineCharts 9 draws each canvas in a scheduled frame and marks it
 * "waiting" until that frame finishes; if anything throws while drawing (one bad value in an indicator),
 * the mark is never cleared and that canvas never draws again, so its panel stops moving while the
 * others go on. This wraps the library's frame so the mark is always cleared, whatever happens, and the
 * error is reported once in the console (so it can be found and fixed) instead of freezing the panel.
 */
let hardened = false;
export function hardenCanvases(chart: Chart): void {
  if (hardened) return;
  const c = chart as unknown as { _drawPanes?: object[] };
  type Canvas = {
    _requestAnimationId: number;
    _ctx: CanvasRenderingContext2D;
    _width: number;
    _height: number;
    _listener: () => void;
    _lbJobs?: (() => void)[];
    _executeListener(fn?: () => void): void;
  };
  type Proto = { _executeListener?: (fn?: () => void) => void; update?: (w: number, h: number) => void };
  let proto: Proto | null = null;
  for (const pane of c._drawPanes ?? []) {
    for (const w of Object.values(pane)) {
      if (!w || typeof w !== "object" || w instanceof HTMLElement) continue;
      for (const v of [w, ...Object.values(w)]) {
        if (v && typeof v === "object" && "_requestAnimationId" in (v as object) && "_executeListener" in (v as object)) proto = Object.getPrototypeOf(v);
        if (proto) break;
      }
      if (proto) break;
    }
    if (proto) break;
  }
  if (!proto) return;
  hardened = true;
  let reported = false;
  // The library drops a job (such as "take the new size") when a frame is already waiting. After a
  // panel resize that left the canvas believing it was still being resized, and it never drew again:
  // the panel froze while the others moved. Here every job waits for the next frame instead.
  proto._executeListener = function (this: Canvas, fn?: () => void) {
    if (fn) (this._lbJobs ??= []).push(fn);
    if (this._requestAnimationId !== -1) return;
    this._requestAnimationId = requestAnimationFrame(() => {
      try {
        const jobs = this._lbJobs ?? [];
        this._lbJobs = [];
        for (const job of jobs) job();
        this._ctx.clearRect(0, 0, this._width, this._height);
        this._listener();
      } catch (err) {
        if (!reported) {
          reported = true;
          console.error("Chart panel draw failed (the panel keeps working):", err);
        }
      } finally {
        this._requestAnimationId = -1;
      }
    });
  };
  // While a new size is on its way the library skips drawing; draw anyway, so the panel keeps moving.
  const update = proto.update;
  if (update) {
    proto.update = function (this: Canvas, w: number, h: number) {
      const resizing = this._width !== w || this._height !== h;
      update.call(this, w, h);
      if (resizing) this._executeListener();
    } as Proto["update"];
  }
}

/**
 * Safety net for KLineCharts 9: if a panel's drawing ever fails, that canvas keeps waiting for a frame
 * that already ran and is never drawn again (the panel freezes while the others move). This releases
 * every canvas and redraws the whole chart. Harmless when nothing is stuck (at most one extra draw).
 */
export function unstickChart(chart: Chart): void {
  hardenCanvases(chart);
  type Canvas = {
    _requestAnimationId?: number;
    _element?: HTMLCanvasElement;
    _width?: number;
    _height?: number;
    _nextPixelWidth?: number;
    _nextPixelHeight?: number;
    _resetPixelRatio?: () => void;
  };
  const found: Canvas[] = [];
  const isCanvas = (v: unknown): v is Canvas => Boolean(v) && typeof v === "object" && "_requestAnimationId" in (v as object);
  const c = chart as unknown as { _drawPanes?: object[]; _xAxisPane?: object; _separatorPanes?: Map<unknown, object> };
  const panes: object[] = [...(c._drawPanes ?? []), ...(c._xAxisPane ? [c._xAxisPane] : []), ...(c._separatorPanes ? [...c._separatorPanes.values()] : [])];
  // Pane → its widgets → their canvases (two levels; no walking back up into the chart).
  for (const pane of panes) {
    for (const w of Object.values(pane)) {
      if (!w || typeof w !== "object" || w instanceof HTMLElement) continue;
      if (isCanvas(w)) found.push(w);
      for (const v of Object.values(w)) if (isCanvas(v)) found.push(v);
    }
  }
  const dpr = window.devicePixelRatio || 1;
  for (const cv of found) {
    if (cv._requestAnimationId !== -1) cv._requestAnimationId = -1;
    // A canvas that missed a size change while it was stuck keeps its old size for good: take the size
    // it is shown at now, and draw it again.
    const el = cv._element;
    if (el && cv._resetPixelRatio && (cv._width !== el.clientWidth || cv._height !== el.clientHeight) && el.clientWidth > 0 && el.clientHeight > 0) {
      cv._nextPixelWidth = Math.round(el.clientWidth * dpr);
      cv._nextPixelHeight = Math.round(el.clientHeight * dpr);
      cv._resetPixelRatio();
    }
  }
  chart.resize();
}

/**
 * Crosshair on touch, as in TradingView's app: a tap brings it up (KLineCharts' own tap); while it shows,
 * a drag anywhere on the chart moves it by as much as the finger moves (so the finger never hides it) and
 * the chart stays still; a tap without a drag puts it away, and drags scroll the chart again.
 */
export function touchCrosshair(chart: Chart, box: HTMLElement, panes: () => string[], busy: () => boolean): () => void {
  type Ev = { _touchCoordinate: { x: number; y: number } | null; _touchCancelCrosshair: boolean };
  const ev = () => (chart as unknown as { _chartEvent?: Ev })._chartEvent;
  const tooltip = () => (chart as WithStore).getChartStore().getTooltipStore() as { setCrosshair(c?: unknown): void };
  /** Where the crosshair is, in the chart's own coordinates (from its top left), and its panel. */
  let at: { x: number; y: number } | null = null;
  let start: { x: number; y: number; cx: number; cy: number } | null = null;
  let moved = false;
  const local = (t: Touch) => {
    const r = box.getBoundingClientRect();
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  };
  /** The panel at a height (chart coordinates), with its main area. */
  const paneAt = (y: number) => {
    for (const id of panes()) {
      const b = chart.getSize(id, DomPosition.Main);
      if (b && y >= b.top && y <= b.top + b.height) return { id, b };
    }
    return null;
  };
  const show = (x: number, y: number) => {
    const first = chart.getSize(panes()[0], DomPosition.Main);
    const last = chart.getSize(panes()[panes().length - 1], DomPosition.Main);
    if (!first || !last) return;
    const cx = Math.min(Math.max(x, 0), first.width - 1);
    const cy = Math.min(Math.max(y, first.top), last.top + last.height - 1);
    const p = paneAt(cy);
    const e = ev();
    if (!p || !e) return;
    at = { x: cx, y: cy };
    e._touchCoordinate = { x: cx, y: cy - p.b.top };
    tooltip().setCrosshair({ x: cx, y: cy - p.b.top, paneId: p.id });
  };
  const hide = () => {
    const e = ev();
    at = null;
    if (e) {
      e._touchCoordinate = null;
      e._touchCancelCrosshair = true;
    }
    tooltip().setCrosshair();
  };
  const onStart = (e: TouchEvent) => {
    const evt = ev();
    if (e.touches.length > 1 && evt?._touchCoordinate) hide();
    if (onOverlay(e) || busy() || e.touches.length !== 1 || !evt?._touchCoordinate) {
      start = null;
      return;
    }
    const p = local(e.touches[0]);
    // Only inside the panels (the price and time scales keep their own drags).
    const first = chart.getSize(panes()[0], DomPosition.Main);
    if (!first || p.x > first.width || !paneAt(p.y)) {
      start = null;
      return;
    }
    // Where the crosshair is now: from KLineCharts' own record (relative to its panel).
    if (!at) {
      const b = chart.getSize(panes()[0], DomPosition.Main);
      at = { x: evt._touchCoordinate.x, y: evt._touchCoordinate.y + (b?.top ?? 0) };
    }
    start = { x: p.x, y: p.y, cx: at.x, cy: at.y };
    moved = false;
    // Nothing else sees this finger: not the chart (no scroll), not the price scale (no slide up / down).
    e.stopImmediatePropagation();
  };
  const onMove = (e: TouchEvent) => {
    if (!start) return;
    if (e.touches.length !== 1) {
      start = null;
      return;
    }
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    const p = local(e.touches[0]);
    if (!moved && Math.hypot(p.x - start.x, p.y - start.y) < 4) return;
    moved = true;
    if (e.cancelable) e.preventDefault();
    show(start.cx + (p.x - start.x), start.cy + (p.y - start.y));
  };
  const onEnd = (e: TouchEvent) => {
    if (!start) return;
    e.stopImmediatePropagation();
    if (!moved) hide();
    start = null;
  };
  // As on TradingView: no crosshair from a tap. A long press (finger held still) puts it up under the
  // finger; while that finger stays down it follows it and the chart stays still. Then it stays up:
  // drag moves it, a tap takes it down.
  const evt0 = ev() as (Ev & { tapEvent?: (e: unknown) => boolean }) | undefined;
  const ownTap = evt0?.tapEvent?.bind(evt0);
  if (evt0 && ownTap) {
    evt0.tapEvent = (e: unknown) => {
      // KLineCharts would put a crosshair up on a tap; clicks on drawings still go through.
      if (!evt0._touchCoordinate) evt0._touchCancelCrosshair = true;
      return ownTap(e);
    };
  }
  let press: { x: number; y: number; timer: ReturnType<typeof setTimeout> | null; held: boolean } | null = null;
  const endPress = () => {
    if (press?.timer) clearTimeout(press.timer);
    press = null;
  };
  const onAnyStart = (e: TouchEvent) => {
    if (!ev()?._touchCoordinate) at = null;
    endPress();
    if (at || onOverlay(e) || busy() || e.touches.length !== 1) return;
    const p = local(e.touches[0]);
    const first = chart.getSize(panes()[0], DomPosition.Main);
    if (!first || p.x > first.width || !paneAt(p.y)) return;
    const pr = { ...p, timer: null as ReturnType<typeof setTimeout> | null, held: false };
    pr.timer = setTimeout(() => {
      pr.timer = null;
      if (press !== pr || busy()) return;
      pr.held = true;
      show(pr.x, pr.y);
      navigator.vibrate?.(10);
    }, 450);
    press = pr;
  };
  const onAnyMove = (e: TouchEvent) => {
    if (!press) return;
    if (e.touches.length !== 1) return endPress();
    const p = local(e.touches[0]);
    if (press.held) {
      // The chart stays still; only the crosshair follows the finger.
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
      show(p.x, p.y);
      return;
    }
    // Moved before the press was long enough: an ordinary drag of the chart.
    if (Math.hypot(p.x - press.x, p.y - press.y) > 8) endPress();
    else press.x = p.x, press.y = p.y;
  };
  const onAnyEnd = () => endPress();
  box.addEventListener("touchstart", onAnyStart, { capture: true, passive: true });
  box.addEventListener("touchstart", onStart, { capture: true, passive: true });
  box.addEventListener("touchmove", onMove, { capture: true, passive: false });
  box.addEventListener("touchend", onEnd, true);
  box.addEventListener("touchmove", onAnyMove, { capture: true, passive: false });
  box.addEventListener("touchend", onAnyEnd, true);
  return () => {
    box.removeEventListener("touchmove", onAnyMove, true);
    box.removeEventListener("touchend", onAnyEnd, true);
    box.removeEventListener("touchstart", onAnyStart, true);
    box.removeEventListener("touchstart", onStart, true);
    box.removeEventListener("touchmove", onMove, true);
    box.removeEventListener("touchend", onEnd, true);
  };
}

/**
 * A swipe keeps the chart gliding after the finger lifts, slowing down, as on TradingView. KLineCharts
 * does this only for flicks shorter than 0.2 s, so this takes over for every longer swipe. Not after a
 * pinch or while the crosshair is up; any new touch stops it.
 */
export function attachFling(chart: Chart, box: HTMLElement): () => void {
  const c = chart as WithStore;
  let track: { start: number; multi: boolean; pts: { t: number; x: number }[] } | null = null;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const crosshairUp = () =>
    (c.getChartStore?.().getTooltipStore() as unknown as { getCrosshair?(): { x?: number } } | undefined)?.getCrosshair?.()?.x != null;
  const onStart = (e: TouchEvent) => {
    stop();
    if (onOverlay(e)) return (track = null);
    if (!track || e.touches.length === 1) track = { start: e.timeStamp, multi: false, pts: [] };
    if (e.touches.length > 1) track.multi = true;
    else track.pts.push({ t: e.timeStamp, x: e.touches[0].clientX });
  };
  const onMove = (e: TouchEvent) => {
    if (!track || e.touches.length !== 1) return;
    track.pts.push({ t: e.timeStamp, x: e.touches[0].clientX });
    while (track.pts.length > 2 && e.timeStamp - track.pts[0].t > 100) track.pts.shift();
  };
  const onEnd = (e: TouchEvent) => {
    const t = track;
    if (!t || e.touches.length > 0) return;
    track = null;
    if (t.multi || e.timeStamp - t.start < 200 || t.pts.length < 2 || crosshairUp()) return;
    const a = t.pts[0];
    const b = t.pts[t.pts.length - 1];
    // A finger held still before lifting is a stop, not a swipe.
    if (e.timeStamp - b.t > 60 || b.t - a.t < 10) return;
    let v = ((b.x - a.x) / (b.t - a.t)) * 16; // px per frame
    if (Math.abs(v) < 4) return;
    const ts = c.getChartStore?.().getTimeScaleStore();
    if (!ts?.startScroll || !ts.scroll) return;
    ts.startScroll();
    let moved = 0;
    const run = () => {
      moved += v;
      ts.scroll!(moved);
      v *= 0.95;
      frame = Math.abs(v) < 0.5 ? 0 : requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
  };
  box.addEventListener("touchstart", onStart, { capture: true, passive: true });
  box.addEventListener("touchmove", onMove, { capture: true, passive: true });
  box.addEventListener("touchend", onEnd, { capture: true });
  box.addEventListener("touchcancel", onEnd, { capture: true });
  return () => {
    stop();
    box.removeEventListener("touchstart", onStart, { capture: true });
    box.removeEventListener("touchmove", onMove, { capture: true });
    box.removeEventListener("touchend", onEnd, { capture: true });
    box.removeEventListener("touchcancel", onEnd, { capture: true });
  };
}
