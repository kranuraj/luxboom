import { expect, test } from "@playwright/test";
import { change, price, score } from "@/lib/figures";

test("prices and changes are written one way", () => {
  expect([price(2102.5), price(134567), price(null)]).toEqual(["2,102.50", "1,34,567.00", "—"]);
  expect([change(1.2), change(-0.01), change(0), change(-0.001), change(undefined)]).toEqual(["+1.20%", "−0.01%", "0.00%", "0.00%", "—"]);
  expect([score(55), score(-9.5), score(-0.04)]).toEqual(["55.0", "−9.5", "0.0"]);
});
