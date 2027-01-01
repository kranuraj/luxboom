import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { newListingItems, searchItems, type SearchItem } from "../../lib/chart/search-data";

const item = (symbol: string, name: string): SearchItem => ({ exchange: "NSE", symbol, name });
const ALL = [
  item("RELIANCE", "Reliance Industries"),
  item("HDFCBANK", "HDFC Bank"),
  item("HDFCLIFE", "HDFC Life Insurance"),
  item("TATASTEEL", "Tata Steel"),
  item("TATAMOTORS", "Tata Motors"),
  item("TCS", "Tata Consultancy Services"),
  item("ITC", "ITC"),
];
const found = (q: string) => searchItems(ALL, q).map((i) => i.symbol);

test("stock search: exact ticker first, words in any order, spaces in a ticker, one wrong letter", () => {
  expect(found("tcs")[0]).toBe("TCS");
  expect(found("tata")).toEqual(["TATASTEEL", "TATAMOTORS", "TCS"]);
  expect(found("hdfc bank")[0]).toBe("HDFCBANK");
  expect(found("bank hdfc")).toEqual(["HDFCBANK"]);
  expect(found("motors tata")).toEqual(["TATAMOTORS"]);
  expect(found("relaince")).toEqual(["RELIANCE"]);
  expect(found("relianse")).toEqual(["RELIANCE"]);
  expect(found("zzzz")).toEqual([]);
});

// A server action's reply can renew the sign-in cookie, and Next.js then rebuilds a chart that has
// switched stock: the search closed mid-word. Background reads go through lib/ask.ts instead.
test("no page calls the chart's or lists' server functions as actions", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));
  const bad = [...files("components"), ...files("lib")].filter((f) =>
    /(import (?!type)[^;]*from|import\()\s*"@\/app\/(chart\/actions|feeds-actions)"/.test(readFileSync(f, "utf8")),
  );
  expect(bad).toEqual([]);
});

test("stock search: a new listing is found by name, tagged, with its price", () => {
  const got = searchItems([...ALL, ...newListingItems("NSE", [["ATOMBERG", "Atomberg Technologies Limited", 173.52, 0.36]])], "atom");
  expect(got).toEqual([{ exchange: "NSE", symbol: "ATOMBERG", name: "Atomberg Technologies Limited", tag: "New listing", price: 173.52, pct: 0.36 }]);
});
