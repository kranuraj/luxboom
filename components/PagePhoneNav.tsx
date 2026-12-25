"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PhoneNav, type PhoneSection } from "@/components/PhoneNav";
import { lastChartUrl } from "@/lib/chart/last";
import { cache, readMeSnapshot } from "@/lib/client-data";
import { screenerHref } from "@/lib/kept";
import { lastList } from "@/lib/section";

const CHART: PhoneSection[] = ["chart"];

/**
 * Phones: the same bottom bar on the pages opened from Menu (Model Book, profile, Help, Admin), so it never
 * goes missing. `member` false: a page visitors can read too, where the bar shows only to someone signed in.
 */
export function PagePhoneNav({ all = false, member = true }: { all?: boolean; member?: boolean }) {
  const router = useRouter();
  const [seen, setSeen] = useState({ signedIn: member || all, themes: all });
  const [hrefs, setHrefs] = useState<Partial<Record<PhoneSection, string>>>({ today: "/", setups: "/?tab=breakout", themes: "/?tab=themes", menu: "/?menu=1" });
  useEffect(() => {
    const me = cache.me ?? readMeSnapshot();
    setSeen({ signedIn: member || all || Boolean(me), themes: all || Boolean(me?.isAdmin || me?.themesVisible) });
    setHrefs((h) => ({ ...h, today: screenerHref("today"), setups: screenerHref(lastList()), themes: screenerHref("themes") }));
  }, [all, member]);
  if (!seen.signedIn) return null;
  return (
    <div className="page-nav">
      <PhoneNav section="menu" showThemes={seen.themes} hrefs={hrefs} on={{ chart: () => router.push(lastChartUrl("NSE", null)) }} leaving={CHART} />
    </div>
  );
}
