"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { loadFeed, loadMe } from "@/lib/client-data";
import { saveList } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { DEFAULT_LOOKBACK_DAYS } from "@/lib/config";

// The app's splash (it continues the Android splash: same white screen, same logo), then the first stock of
// the latest session's GD Breakout list on the chart. Back from the chart goes to the screener.
export function OpenChart({ demo }: { demo: boolean }) {
  const router = useRouter();
  const logo = useRef<HTMLDivElement>(null);
  // The logo builds itself (circle, frame, diamond), then the diamond turns and a ripple goes out, on a
  // loop until the chart is ready. A free, open-source Lottie player; the still logo shows until it loads.
  useEffect(() => {
    let anim: { destroy(): void } | null = null;
    let gone = false;
    (async () => {
      const [{ default: lottie }, data] = await Promise.all([
        import("lottie-web/build/player/lottie_light"),
        fetch("/lottie/splash.json").then((r) => r.json()),
      ]);
      const box = logo.current;
      if (gone || !box) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const a = lottie.loadAnimation({ container: box, renderer: "svg", loop: false, autoplay: !still, animationData: data });
      anim = a;
      a.addEventListener("DOMLoaded", () => box.classList.add("splash-live"));
      if (still) a.goToAndStop(40, true);
      else a.addEventListener("complete", () => a.playSegments([40, 120], true));
      a.loop = !still;
    })().catch(() => {});
    return () => {
      gone = true;
      anim?.destroy();
    };
  }, []);
  useEffect(() => {
    let done = false;
    const go = (to: string) => {
      if (done) return;
      done = true;
      router.replace(to);
    };
    (async () => {
      try {
        const me = await loadMe(demo);
        const exchange = me.exchanges[0] ?? "NSE";
        const { rows } = await loadFeed(demo, exchange, me.lookbackDays || DEFAULT_LOOKBACK_DAYS);
        const breakouts = rows.filter((r) => r.type === "breakout");
        const latest = breakouts.reduce((d, r) => (r.date > d ? r.date : d), "");
        const items = breakouts.filter((r) => r.date === latest).map((r) => ({ exchange: r.exchange, symbol: r.symbol }));
        if (!items.length) return go("/");
        saveList("GD Breakout", items);
        // The screener takes this page's place in the history, so Back from the chart leads there.
        // A full load of the chart (the splash stays up until it arrives), so Back loads the screener afresh.
        done = true;
        window.history.replaceState(null, "", "/");
        window.location.assign(chartUrl(items[0].exchange, items[0].symbol));
      } catch {
        go("/");
      }
    })();
    // Never stuck on the splash.
    const t = setTimeout(() => go("/"), 15000);
    return () => clearTimeout(t);
  }, [demo, router]);

  return (
    <main className="splash" aria-label="Opening LuxBoom">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div ref={logo} className="splash-logo" aria-hidden="true">
        <img src="/app-icons/icon-512-bw.png" alt="" width={128} height={128} />
      </div>
      <p className="splash-name">LuxBoom</p>
    </main>
  );
}
