import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { SYMBOL_RE } from "@/lib/chart/build";
import { isMarket } from "@/lib/chart/markets";

// An address that can't be a chart is a 404 here, before loading.tsx sends the page's first part
// (after that the answer is already "200 OK").
export default async function ChartLayout({ children, params }: { children: ReactNode; params: Promise<{ exchange: string; symbol: string }> }) {
  const p = await params;
  const exchange = p.exchange.toUpperCase();
  const symbol = decodeURIComponent(p.symbol).toUpperCase();
  if (exchange === "MKT" ? !isMarket(symbol) : (exchange !== "NSE" && exchange !== "BSE") || !SYMBOL_RE.test(symbol)) notFound();
  return children;
}
