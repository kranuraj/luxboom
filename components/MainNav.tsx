"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { lastChartUrl } from "@/lib/chart/last";
import { chartUrl } from "@/lib/chart/url";
import { cache, readMeSnapshot } from "@/lib/client-data";
import { screenerHref } from "@/lib/kept";
import { lastList, type Section, useOnPage } from "@/lib/section";

/** Computers: the main menu in the top bar. Links on every page; the start page itself switches without loading. */
export function MainNav({ isAdmin }: { isAdmin: boolean }) {
  const page = useOnPage();
  const [known, setKnown] = useState(false);
  const [hrefs, setHrefs] = useState<Record<Section, string>>({ today: "/", stocks: "/?tab=breakout", themes: "/?tab=themes" });
  useEffect(() => {
    setKnown(Boolean((cache.me ?? readMeSnapshot())?.themesVisible));
    setHrefs({ today: screenerHref("today"), stocks: screenerHref(lastList()), themes: screenerHref("themes") });
  }, [page?.section]);
  const items: [Section, string][] = [
    ["today", "Today"],
    ["stocks", "Stocks"],
    ...((page ? page.showThemes : isAdmin || known) ? [["themes", "Themes"] as [Section, string]] : []),
  ];
  // A real link, as a pop-up blocker can stop a scripted new tab. The last chart is only known in the
  // browser, so the address is set as the press starts, for any kind of click.
  const aim = (e: React.SyntheticEvent<HTMLAnchorElement>) => {
    e.currentTarget.href = lastChartUrl(page?.exchange ?? "NSE", page?.symbol ?? null);
  };
  return (
    <nav className="mainnav" aria-label="Main">
      {items.map(([id, label]) => (
        <Link
          key={id}
          href={hrefs[id]}
          prefetch={false}
          className="mainnav-item"
          aria-current={page?.section === id ? "page" : undefined}
          onClick={(e) => {
            if (!page || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            page.go(id);
          }}
        >
          {label}
        </Link>
      ))}
      <Link
        className="mainnav-item"
        href={chartUrl(page?.exchange ?? "NSE", page?.symbol ?? "RELIANCE")}
        target="_blank"
        rel="noopener"
        prefetch={false}
        title="Open LuxChart in a new tab"
        onPointerDown={aim}
        onClick={aim}
      >
        Chart
        <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
      </Link>
    </nav>
  );
}
