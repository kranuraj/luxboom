import { expect, test } from "@playwright/test";
import { channelEnds, channelGap, channelHandles, dragChannel } from "@/components/chart/channel";
import { cleanStyle } from "@/components/chart/tools";

const p = [{ x: 100, y: 200 }, { x: 300, y: 100 }, { x: 200, y: 210 }]; // the second line runs 60 below the first

test("channel: the third point sets the width wherever along the channel it falls", () => {
  expect(channelGap(p)).toBe(60);
  expect(channelGap([p[0], p[1], { x: 400, y: 110 }])).toBe(60);
  expect(channelHandles(p)).toEqual([p[0], p[1], { x: 100, y: 260 }, { x: 300, y: 160 }, { x: 200, y: 150 }, { x: 200, y: 210 }]);
});

test("channel: it stops at its ends, whichever was drawn first, unless extended", () => {
  expect(channelEnds(p, {}, 800)).toEqual([p[0], p[1]]);
  expect(channelEnds([p[1], p[0]], {}, 800)).toEqual([p[0], p[1]]);
  expect(channelEnds(p, { extR: true }, 800)).toEqual([p[0], { x: 800, y: -150 }]);
  expect(channelEnds([p[1], p[0]], { extL: true }, 800)).toEqual([{ x: 0, y: 250 }, p[1]]);
  expect(channelEnds([p[0], { x: 100, y: 50 }], { extL: true, extR: true }, 800)).toHaveLength(2); // on one bar: no slope to follow
});

test("channel: an end changes slope and length, a middle only the width", () => {
  expect(dragChannel(p, 1, { x: 350, y: 80 })).toEqual([p[0], { x: 350, y: 80 }, { x: 100, y: 260 }]);
  expect(dragChannel(p, 2, { x: 90, y: 300 })).toEqual([{ x: 90, y: 240 }, p[1], { x: 90, y: 300 }]);
  expect(dragChannel(p, 4, { x: 999, y: 130 })).toEqual([{ x: 100, y: 180 }, { x: 300, y: 80 }, { x: 100, y: 260 }]);
  expect(dragChannel(p, 5, { x: 200, y: 240 })).toEqual([p[0], p[1], { x: 100, y: 290 }]);
});

test("channel: its options are kept with the drawing", () => {
  const line = { color: "#2962ff", width: 2, dash: "solid" };
  expect(cleanStyle({ ...line, mid: false, extR: true, quarters: true, outer: "yes" })).toEqual({ ...line, mid: false, extR: true, quarters: true });
});
