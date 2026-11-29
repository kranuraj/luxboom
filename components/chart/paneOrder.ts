import type { Chart } from "klinecharts";

// KLineCharts 9 has no way to reorder panels, so this rearranges its own list of panels, the
// separators between them (which drag-to-resize uses) and their elements in the page.

type Pane = { getId(): string; getContainer(): HTMLElement };
type Separator = Pane & { setTopPane(p: Pane): void; setBottomPane(p: Pane): void };
type Inner = Chart & {
  _drawPanes: Pane[];
  _xAxisPane: Pane;
  _separatorPanes: Map<Pane, Separator>;
  adjustPaneViewport(h: boolean, w: boolean, u: boolean, y: boolean, f?: boolean): void;
};

/** Panel ids, top to bottom. */
export function paneIds(chart: Chart): string[] {
  const c = chart as Inner;
  return (c._drawPanes ?? []).filter((p) => p !== c._xAxisPane).map((p) => p.getId());
}

/** Puts the panels in `order` (ids not listed keep their place after the listed ones). Returns true if anything moved. */
export function orderPanes(chart: Chart, order: string[]): boolean {
  const c = chart as Inner;
  if (!c._drawPanes || !c._xAxisPane || !c._separatorPanes) return false;
  const draw = c._drawPanes.filter((p) => p !== c._xAxisPane);
  const rank = (p: Pane) => {
    const i = order.indexOf(p.getId());
    return i < 0 ? order.length : i;
  };
  const sorted = draw.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map((x) => x.p);
  if (sorted.every((p, i) => p === draw[i])) return false;
  const seps = draw.slice(1).map((p) => c._separatorPanes.get(p));
  if (seps.some((s) => !s)) return false;
  c._separatorPanes.clear();
  sorted.slice(1).forEach((p, k) => {
    const s = seps[k]!;
    s.setTopPane(sorted[k]);
    s.setBottomPane(p);
    c._separatorPanes.set(p, s);
  });
  c._drawPanes.splice(0, c._drawPanes.length, ...sorted, c._xAxisPane);
  const xEl = c._xAxisPane.getContainer();
  const parent = xEl.parentNode;
  if (parent) {
    for (const p of sorted) {
      const s = c._separatorPanes.get(p);
      if (s) parent.insertBefore(s.getContainer(), xEl);
      parent.insertBefore(p.getContainer(), xEl);
    }
  }
  c.adjustPaneViewport(true, true, true, true, true);
  return true;
}
