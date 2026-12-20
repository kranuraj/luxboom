// Layer order helpers, kept apart from the Object tree panel so the chart can use them before the panel loads.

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
