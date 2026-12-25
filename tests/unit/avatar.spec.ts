import { expect, test } from "@playwright/test";
import { ADMIN_WAVE, waveFor, WAVES } from "@/lib/avatar";

const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  return ((max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360;
};

test("24 different wave icons, and purple is the admin's alone", () => {
  expect(new Set(WAVES.map((w) => JSON.stringify(w))).size).toBe(24);
  const purple = (hex: string) => hue(hex) > 235 && hue(hex) < 315;
  expect(WAVES.filter((w) => purple(w.colors[3]))).toEqual([]);
  expect(purple(ADMIN_WAVE.colors[3])).toBe(true);
  expect(waveFor("any id", true)).toBe(ADMIN_WAVE);
});

test("a member keeps the same icon, and members are spread over all of them", () => {
  const id = (i: number) => `${(i * 2654435761 % 4294967296).toString(16).padStart(8, "0")}-1c2d-4e5f-8a9b-${i.toString(16).padStart(12, "0")}`;
  expect(waveFor(id(7))).toBe(waveFor(id(7)));
  const seen = new Map<unknown, number>();
  for (let i = 0; i < 2400; i++) seen.set(waveFor(id(i)), (seen.get(waveFor(id(i))) ?? 0) + 1);
  expect(seen.size).toBe(24);
  expect(Math.max(...seen.values())).toBeLessThan(170);
});
