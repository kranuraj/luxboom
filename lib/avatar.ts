// Profile icons: layered waves, one of 24, picked steadily from the account id. Purple is the admin's alone.

export type Wave = {
  /** Sky, then the four layers from back to front. */
  colors: readonly [string, string, string, string, string];
  /** Tilt in degrees, length of one wave, its height, and how far each layer slides along (100 × 100 box). */
  tilt: number;
  length: number;
  height: number;
  slide: number;
};

const COLORS: Wave["colors"][] = [
  ["#e2edff", "#8db8ff", "#5a94f5", "#2563eb", "#183e92"], // blue
  ["#ffe9e0", "#ffb199", "#fb7f5e", "#e5532d", "#8f2f16"], // coral
  ["#d9f6f1", "#6fd8c9", "#3cb8a8", "#0d9488", "#0a5c55"], // teal
  ["#fdf3cf", "#f7d264", "#e3ae30", "#ca8a04", "#7d5606"], // gold
  ["#ffe3f0", "#ff9ecb", "#f060a2", "#db2777", "#8a1a4c"], // pink
  ["#e0f7e7", "#8ee0a8", "#4cc274", "#16a34a", "#10652f"], // green
  ["#e6ebf1", "#aab6c6", "#748299", "#475569", "#29323f"], // slate
  ["#ffeedb", "#ffb873", "#f29340", "#d9730d", "#87480a"], // orange
  ["#dcf6fb", "#7fdcf0", "#3cbbd6", "#0891b2", "#0a5a6e"], // sky
  ["#fde4e4", "#f9a3a3", "#ec6262", "#cf2f2f", "#7f1d1d"], // red
  ["#eef7d5", "#c3df72", "#9cc23a", "#6d9410", "#435c0c"], // lime
  ["#f3e9df", "#d3b497", "#b08a66", "#855f3e", "#523a26"], // sand
];

const SHAPES: Omit<Wave, "colors">[] = [
  { tilt: 0, length: 96, height: 9, slide: 22 },
  { tilt: -32, length: 84, height: 11, slide: 14 },
  { tilt: 28, length: 110, height: 13, slide: 30 },
  { tilt: 62, length: 90, height: 10, slide: 18 },
  { tilt: -62, length: 104, height: 12, slide: 26 },
  { tilt: 12, length: 64, height: 7, slide: 16 },
];

/** Every colour twice, never in the same shape. */
export const WAVES: Wave[] = [0, 3].flatMap((turn) => COLORS.map((colors, i) => ({ colors, ...SHAPES[(i + turn + (turn ? Math.floor(i / 6) : 0)) % SHAPES.length] })));

export const ADMIN_WAVE: Wave = { colors: ["#efe5ff", "#c4a1ff", "#9d63f5", "#7c3aed", "#4a1d96"], ...SHAPES[1] };

export function waveFor(id: string, admin = false): Wave {
  if (admin) return ADMIN_WAVE;
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return WAVES[((h ^ (h >>> 15)) >>> 0) % WAVES.length];
}

/** One layer, front ones lower down. Plain sums only, so the server and the browser draw the same. */
export function layerPath({ length, height, slide }: Wave, layer: number) {
  const half = length / 2;
  const from = -60 - length + ((layer * slide) % length);
  const waves = Math.ceil((220 + length) / half);
  return `M${from} ${22 + layer * 19}q${half / 2} ${-2 * height} ${half} 0${`t${half} 0`.repeat(waves)}V180H${from}Z`;
}
