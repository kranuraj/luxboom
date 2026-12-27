import { reportGuard } from "@/app/actions";
import { chartData, chartReplay, dvrsAverageFor, earningsFor, splitsFor, squeezeFor, tightFor, volumeToolFor } from "@/app/chart/actions";
import { rsFeed, rtFeed, todayCounts } from "@/app/feeds-actions";
import { ipoScore, marketCalendar } from "@/lib/calendar-server";
import { topGainers } from "@/lib/gainers-server";
import { livePrices } from "@/lib/live-server";

// Reads the open page makes in the background (lib/ask.ts). Plain requests, not server actions: an
// action's reply that renews a sign-in cookie makes Next.js refresh the page, which on a chart that had
// switched stock rebuilt everything and closed whatever was open (the stock search, mid-word). Actions
// also run one at a time; these run side by side. Each function checks access and its input itself.
const ASK = { chartData, chartReplay, dvrsAverageFor, earningsFor, splitsFor, squeezeFor, tightFor, volumeToolFor, rsFeed, rtFeed, todayCounts, topGainers, marketCalendar, ipoScore, livePrices, reportGuard } as const;
export type Ask = typeof ASK;

const HEADERS = { "Cache-Control": "private, no-store" };

export async function POST(req: Request) {
  // JSON only: another site's form can't send it.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return Response.json(null, { status: 415, headers: HEADERS });
  const body = (await req.json().catch(() => null)) as { fn?: unknown; args?: unknown } | null;
  const fn = body?.fn;
  if (typeof fn !== "string" || !Object.hasOwn(ASK, fn) || !Array.isArray(body?.args) || body.args.length > 6) {
    return Response.json(null, { status: 400, headers: HEADERS });
  }
  const run = ASK[fn as keyof Ask] as (...args: unknown[]) => Promise<unknown>;
  return Response.json((await run(...body.args)) ?? null, { headers: HEADERS });
}
