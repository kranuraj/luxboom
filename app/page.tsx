import { ScreenerApp } from "@/components/ScreenerApp";
import { isDemo } from "@/lib/config";
import { todayIST } from "@/lib/dates";
import type { Exchange } from "@/lib/types";

export const metadata = { title: "Screener · LuxBoom" };

// The page itself is a light shell; the screener loads its data straight from the browser.
export default async function Home({ searchParams }: { searchParams: Promise<{ ex?: string }> }) {
  const { ex } = await searchParams;
  const exchange: Exchange = ex?.toUpperCase() === "BSE" ? "BSE" : "NSE";
  return <ScreenerApp exchange={exchange} today={todayIST()} demo={isDemo} />;
}
