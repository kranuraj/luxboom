import { ScreenerApp } from "@/components/ScreenerApp";
import { getScreenerData } from "@/lib/data";
import { todayIST } from "@/lib/dates";
import type { Exchange } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ ex?: string }> }) {
  const { ex } = await searchParams;
  const exchange: Exchange = ex?.toUpperCase() === "BSE" ? "BSE" : "NSE";
  const data = await getScreenerData(exchange);

  return (
    <ScreenerApp
      exchange={exchange}
      rows={data.rows}
      meta={data.meta}
      lookbackDays={data.lookbackDays}
      since={data.since}
      today={todayIST()}
      demo={data.demo}
      isAdmin={data.isAdmin}
      viewer={data.viewer}
    />
  );
}
