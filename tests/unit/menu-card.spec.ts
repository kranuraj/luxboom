import { expect, test } from "@playwright/test";
import { ADMIN_WAVE, WAVES } from "@/lib/avatar";

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("the Menu's card reads well in every member's colours", () => {
  for (const { colors } of [...WAVES, ADMIN_WAVE]) {
    expect(contrast("#ffffff", colors[4]), `name on ${colors[4]}`).toBeGreaterThan(5.5);
    // The brand, 15px bold, on the palest wave.
    expect(contrast(colors[4], colors[1]), `brand on ${colors[1]}`).toBeGreaterThan(4);
  }
});
