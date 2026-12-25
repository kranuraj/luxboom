// The theme rotation map's sums (components/ThemeMap.tsx).

type Point = { x: number; y: number };

/** How far each axis reaches: past nearly every point, so one runaway theme doesn't squash the rest. */
export function scaleOf(points: Point[]): Point {
  const reach = (values: number[], least: number) => {
    const v = values.map(Math.abs).sort((a, b) => a - b);
    return Math.max(least, (v[Math.floor((v.length - 1) * 0.97)] ?? 0) * 1.08);
  };
  return { x: reach(points.map((p) => p.x), 5), y: reach(points.map((p) => p.y), 10) };
}

/** A path with each inner point averaged with its neighbours; both ends stay exact. */
export function smoothed(path: Point[]): Point[] {
  return path.map((p, i) => {
    if (i === 0 || i === path.length - 1) return { x: p.x, y: p.y };
    const near = path.slice(i - 1, i + 2);
    return { x: near.reduce((a, q) => a + q.x, 0) / 3, y: near.reduce((a, q) => a + q.y, 0) / 3 };
  });
}

export type Label = { id: number; text: string; x: number; y: number; end: boolean };

/** Names beside their dots, in the order given, leaving out any that would touch another name, a dot or the edge. */
export function labelled(dots: { id: number; text: string; x: number; y: number }[], w: number, h: number): Label[] {
  const taken: [number, number, number, number][] = [
    // The four corner names.
    [0, 0, 74, 24],
    [w - 74, 0, w, 24],
    [0, h - 26, 74, h],
    [w - 74, h - 26, w, h],
  ];
  const out: Label[] = [];
  for (const d of dots) {
    const width = d.text.length * 6.3 + 4;
    for (const end of d.x > w * 0.7 ? [true, false] : [false, true]) {
      const left = end ? d.x - 9 - width : d.x + 9;
      const box: [number, number, number, number] = [left, d.y - 8, left + width, d.y + 8];
      if (box[0] < 2 || box[2] > w - 2 || box[1] < 0 || box[3] > h) continue;
      if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
      if (dots.some((o) => o.id !== d.id && o.x > box[0] - 7 && o.x < box[2] + 7 && o.y > box[1] - 4 && o.y < box[3] + 4)) continue;
      taken.push(box);
      out.push({ id: d.id, text: d.text, x: end ? d.x - 9 : d.x + 9, y: d.y + 4, end });
      break;
    }
  }
  return out;
}
