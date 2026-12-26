// The parallel channel, as on TradingView: two parallel lines that stop where they were drawn, a dashed line
// midway, a light fill, and optional quarter and outer lines. Either end can be extended to the chart's edge.
// Three points are saved: the first line's two ends, and the second line's end straight above or below the first.
import type { DrawStyle } from "./tools";

type Pt = { x: number; y: number };

/** The first line's height at x (its first end's, when the line stands on one bar). */
export const lineY = (a: Pt, b: Pt, x: number) => (a.x === b.x ? a.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));
/** How far below the first line the second runs (px; negative = above). The third point may sit anywhere on it. */
export const channelGap = ([a, b, c]: Pt[]) => (c ? c.y - lineY(a, b, c.x) : 0);

/** Its six handles: both ends of the first line, both of the second, then the middle of each. */
export function channelHandles(p: Pt[]): Pt[] {
  const [a, b] = p;
  const gap = channelGap(p);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const down = (q: Pt) => ({ x: q.x, y: q.y + gap });
  return [a, b, down(a), down(b), mid, down(mid)];
}

/**
 * The channel after dragging a handle to `to`. An end moves both lines' ends there (so the slope and length
 * change, the width doesn't); a line's middle moves that line alone (so only the width does).
 */
export function dragChannel(p: Pt[], handle: number, to: Pt): [Pt, Pt, Pt] {
  let [a, b] = p;
  let gap = channelGap(p);
  if (handle < 4) {
    const end = { x: to.x, y: to.y - (handle > 1 ? gap : 0) };
    if (handle % 2) b = end;
    else a = end;
  } else {
    const by = to.y - channelHandles(p)[handle].y;
    if (handle === 4) {
      a = { x: a.x, y: a.y + by };
      b = { x: b.x, y: b.y + by };
      gap -= by;
    } else gap += by;
  }
  return [a, b, { x: a.x, y: a.y + gap }];
}

/** The two ends of the channel's first line on screen, left first, run to the chart's edge where extended. */
export function channelEnds([p, q]: Pt[], s: Pick<DrawStyle, "extL" | "extR">, width: number): [Pt, Pt] {
  const [l, r] = p.x <= q.x ? [p, q] : [q, p];
  if (l.x === r.x) return [l, r];
  const at = (x: number) => ({ x, y: lineY(l, r, x) });
  return [s.extL ? at(Math.min(0, l.x)) : l, s.extR ? at(Math.max(width, r.x)) : r];
}

/** The fill: its own colour once chosen, else a light tint of the line's. */
export const channelFill = (s: DrawStyle) => s.fill ?? `${s.color.slice(0, 7)}26`;

export function channelFigures(p: Pt[], s: DrawStyle, width: number): object[] {
  const [l, r] = channelEnds(p, s, width);
  const gap = channelGap(p);
  const at = (share: number) => [{ x: l.x, y: l.y + gap * share }, { x: r.x, y: r.y + gap * share }];
  const line = (share: number, styles?: object) => ({ type: "line", attrs: { coordinates: at(share) }, ...(styles ? { styles } : {}) });
  if (!p[2]) return [line(0)];
  const thin = (dashedValue: number[]) => ({ color: s.color, size: 1, style: "dashed", dashedValue });
  const figures: object[] = [];
  if (s.fillOn !== false) {
    const [a, b] = at(0), [c, d] = at(1);
    figures.push({
      type: "polygon",
      attrs: { coordinates: [a, b, d, c] },
      styles: { style: "fill", color: channelFill(s), borderSize: 0 },
      // Dragging inside moves the channel; run to an edge it covers much of the chart, which must stay free to pan.
      ignoreEvent: Boolean(s.extL || s.extR),
    });
  }
  if (s.outer) figures.push(line(-1, thin([6, 4])), line(2, thin([6, 4])));
  if (s.quarters) figures.push(line(0.25, thin([2, 4])), line(0.75, thin([2, 4])));
  if (s.mid !== false) figures.push(line(0.5, thin([6, 4])));
  figures.push(line(0), line(1));
  return figures;
}
