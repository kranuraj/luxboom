export const STACKED = [10, 20, 50, 200];

/** True when the EMAs are in full bullish order: 10 above 20 above 50 above 200. */
export function isStacked(order: number[]): boolean {
  return order.length === 4 && order.every((v, i) => v === STACKED[i]);
}

/** True when the EMAs are in full bearish order: 200 above 50 above 20 above 10. */
export function isReversed(order: number[]): boolean {
  return order.length === 4 && order.every((v, i) => v === STACKED[3 - i]);
}

/** True when only the short EMAs are swapped: 20 above 10 above 50 above 200. */
export function isNearStacked(order: number[]): boolean {
  return order.join() === "20,10,50,200";
}

export function parseOrder(text: string | null | undefined): number[] {
  if (!text) return [];
  return text
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map(Number);
}
