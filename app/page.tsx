import { Info } from "lucide-react";
import { Board } from "@/components/Board";
import { Screener } from "@/components/Screener";
import { TopBar } from "@/components/TopBar";
import { isDemo } from "@/lib/config";
import { getScreenerData } from "@/lib/data";
import { todayIST } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Exchange } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ ex?: string }> }) {
  const { ex } = await searchParams;
  const exchange: Exchange = ex?.toUpperCase() === "BSE" ? "BSE" : "NSE";
  const data = await getScreenerData(exchange);

  let email: string | null = null;
  if (!isDemo) {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    email = auth.user?.email ?? null;
  }

  const today = todayIST();
  const session = data.rows.reduce<string | null>((max, r) => (!max || r.date > max ? r.date : max), null);
  const dots = data.rows.filter((r) => r.type === "dot" && r.date === session).length;
  const breakouts = data.rows.filter((r) => r.type === "breakout" && r.date === session).length;

  return (
    <>
      <TopBar exchange={exchange} isAdmin={data.isAdmin} email={email} demo={data.demo} />
      <Board key={`${exchange}-${data.meta?.updatedAt ?? ""}`} exchange={exchange} session={session} today={today} dots={dots} breakouts={breakouts} meta={data.meta} />
      <main className="wrap">
        {data.demo && (
          <p className="notice">
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            Sample data, not real signals. Connect Supabase to show live results.
          </p>
        )}
        <Screener key={exchange} rows={data.rows} today={today} session={session} lookbackDays={data.lookbackDays} />
        <footer className="footer">
          <span>Signals confirm at the daily close. Not investment advice.</span>
          <span>© LuxBro</span>
        </footer>
      </main>
    </>
  );
}
