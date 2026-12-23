import { expect, test } from "@playwright/test";
import { isPriceTime, laterThan, liveCandle, type LiveQuotes, liveTime, quoteOf } from "@/lib/live-shared";

const live: LiveQuotes = { day: "2026-12-23", asOf: "2026-12-23T05:05:10+00:00", prices: { TCS: [105, 1.5, 106, 99] } };
const day = (d: string) => Date.parse(`${d}T00:00:00Z`);

test("live prices: only while newer than the scan, in market hours, for known stocks", () => {
  expect(liveTime(live)).toBe("10:35");
  expect(laterThan(live, "2026-12-23T05:00:00Z")).toBe(true);
  expect(laterThan(live, "2026-12-23T05:10:00Z")).toBe(false);
  expect(quoteOf(live, "constructor")).toBeNull();
  expect(quoteOf(null, "TCS")).toBeNull();
  for (const [t, on] of [["2026-12-23T03:44:00Z", false], ["2026-12-23T03:45:00Z", true], ["2026-12-23T14:44:00Z", true], ["2026-12-23T14:45:00Z", false], ["2026-12-26T06:00:00Z", false], ["2026-12-27T06:00:00Z", false]] as const)
    expect(isPriceTime(new Date(t)), t).toBe(on);
});

test("live prices: today's candle stretches to the new price; another day's is left alone", () => {
  expect(liveCandle({ time: day("2026-12-23"), high: 104, low: 100, close: 103 }, live, "TCS")).toEqual({ high: 106, low: 99, close: 105 });
  expect(liveCandle({ time: day("2026-12-22"), high: 104, low: 100, close: 103 }, live, "TCS")).toBeNull();
  expect(liveCandle({ time: day("2026-12-23"), high: 106, low: 99, close: 105 }, live, "TCS")).toBeNull();
  expect(liveCandle({ time: day("2026-12-23"), high: 104, low: 100, close: 103 }, live, "INFY")).toBeNull();
});
