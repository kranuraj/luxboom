// The background reads of an open page, as plain requests (app/ask/route.ts says why). Same names and
// types as the server functions they call.
import type { Ask } from "@/app/ask/route";

function ask<K extends keyof Ask>(fn: K) {
  return async (...args: Parameters<Ask[K]>): Promise<Awaited<ReturnType<Ask[K]>>> => {
    const r = await fetch("/ask", { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ fn, args }) });
    // Sent to the sign-in page instead of answered: the sign-in has ended.
    if (!r.ok || r.redirected) throw new Error(`${fn} ${r.status}`);
    return r.json();
  };
}

export const chartData = ask("chartData");
export const chartReplay = ask("chartReplay");
export const dvrsAverageFor = ask("dvrsAverageFor");
export const earningsFor = ask("earningsFor");
export const splitsFor = ask("splitsFor");
export const squeezeFor = ask("squeezeFor");
export const tightFor = ask("tightFor");
export const volumeToolFor = ask("volumeToolFor");
export const rsFeed = ask("rsFeed");
export const rtFeed = ask("rtFeed");
export const todayCounts = ask("todayCounts");
export const topGainers = ask("topGainers");
export const marketCalendar = ask("marketCalendar");
export const ipoScore = ask("ipoScore");
export const livePrices = ask("livePrices");
export const reportGuard = ask("reportGuard");
