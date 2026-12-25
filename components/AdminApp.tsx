"use client";

import { BackToScreener } from "@/components/BackToScreener";
import { termsOutdated } from "@/lib/terms-check";
import Link from "next/link";
import { ChartCandlestick, ChevronLeft, ChevronRight, Globe, History, Info, Layers, ListFilter, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChartLinksForm, MiniLuxSuperToggle } from "@/app/admin/chart-links-form";
import { ExchangesForm } from "@/app/admin/exchanges-form";
import { LookbackForm } from "@/app/admin/lookback-form";
import { AdminLab } from "@/components/AdminLab";
import { AdminBacktest } from "@/components/AdminBacktest";
import { AdminCrypto } from "@/components/AdminCrypto";
import { AdminPeople } from "@/components/AdminPeople";
import { AdminRs } from "@/components/AdminRs";
import { AdminSecurity } from "@/components/AdminSecurity";
import { AdminTerms } from "@/components/AdminTerms";
import { AdminThemes } from "@/components/AdminThemes";
import { SiteFooter } from "@/components/SiteFooter";
import { PagePhoneNav } from "@/components/PagePhoneNav";
import { TopBar } from "@/components/TopBar";
import { cache, readMeSnapshot, loadMe, loadPeople, type Me } from "@/lib/client-data";
import { useSlide } from "@/lib/motion";
import type { Person } from "@/lib/types";

type Tab = "people" | "settings" | "lab" | "terms" | "security";

const TABS: [Tab, string][] = [
  ["people", "People"],
  ["settings", "Settings"],
  ["lab", "Lab"],
  ["terms", "Terms"],
  ["security", "Security"],
];

type Section = "history" | "exchanges" | "charts" | "rs" | "themes";

/** The Settings tab: a list of cards, each opening its own page (with a back button). */
const SETTING_SECTIONS: { id: Section; label: string; hint: string; Icon: typeof History }[] = [
  { id: "history", label: "History", hint: "How many days of signals the screener keeps", Icon: History },
  { id: "exchanges", label: "Exchanges", hint: "NSE and BSE: shown to members and scanned", Icon: Globe },
  { id: "charts", label: "Charts", hint: "What a stock name opens: LuxChart, TradingView or both", Icon: ChartCandlestick },
  { id: "rs", label: "RS", hint: "Strength list visibility and benchmark index", Icon: TrendingUp },
  { id: "themes", label: "Themes", hint: "Themes page visibility and theme baskets", Icon: Layers },
];

// Loads in the browser, straight from the database, like the screener: no wait on the server.
// The middleware only lets admins reach this page, and the database only returns everyone's rows to admins.
export function AdminApp({ demo }: { demo: boolean }) {
  const [tab, setTab] = useState<Tab>("people");
  const tabRow = useRef<HTMLDivElement>(null);
  useSlide(tabRow, "::after");
  const [section, setSection] = useState<Section | null>(null);
  const openSection = (s: Section | null) => {
    setSection(s);
    window.scrollTo({ top: 0 });
  };
  const [me, setMe] = useState<Me | undefined>(cache.me);
  // A refresh paints this device's last-known profile at once (same avatar and tabs); the fresh copy
  // replaces it as soon as it loads.
  // (Admin: only the avatar; the settings forms wait for the fresh copy.)
  const [snap, setSnap] = useState<Me | undefined>(undefined);
  useLayoutEffect(() => {
    if (!cache.me && !demo) setSnap(readMeSnapshot());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [people, setPeople] = useState<Person[] | undefined>(cache.people);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await loadPeople(demo);
      cache.people = list;
      setPeople(list);
      setError(null);
    } catch {
      setError("Couldn't load people. Check your connection and try again.");
    }
  }, [demo]);

  const refreshMe = useCallback(async () => {
    const m = await loadMe(demo);
    if (m.termsOutdated) termsOutdated();
    cache.me = m;
    setMe(m);
  }, [demo]);

  useEffect(() => {
    void refresh();
    if (!cache.me) void refreshMe();
  }, [refresh, refreshMe]);

  // Settings changed: the screener re-reads them on its next visit.
  const settingsSaved = () => {
    cache.me = undefined;
    cache.feeds = {};
    void refreshMe();
  };

  return (
    <>
      <TopBar isAdmin viewer={me?.viewer ?? snap?.viewer ?? null} demo={demo} />
      <main className="wrap admin">
        <BackToScreener label="Back to screener" />
        <h1>Admin</h1>
        {demo && <p className="notice">Demo mode: sample people, actions are off.</p>}
        {error && (
          <p className="notice" role="alert">
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            {error}
          </p>
        )}

        <div className="tabs admin-tabs" ref={tabRow} role="tablist" aria-label="Admin">
          {TABS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              className="tab"
              aria-selected={tab === value}
              aria-controls={`admin-${value}`}
              onClick={() => {
                setTab(value);
                setSection(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="admin-body">
          {tab === "people" && (
            <div id="admin-people" role="tabpanel">
              {people ? (
                <AdminPeople people={people} demo={demo} onChanged={refresh} />
              ) : (
                <div className="loading" aria-busy="true">
                  <span className="sr-only">Loading people</span>
                  {Array.from({ length: 5 }, (_, i) => (
                    <div key={i} className="skeleton-row" />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "settings" && (
            <div id="admin-settings" role="tabpanel" className="settings-page">
              {section === null ? (
                <nav className="settings-menu" aria-label="Settings">
                  {SETTING_SECTIONS.map(({ id, label, hint, Icon }) => (
                    <button key={id} type="button" className="settings-entry" onClick={() => openSection(id)}>
                      <span className="settings-entry-icon" aria-hidden="true">
                        <Icon size={18} strokeWidth={1.9} />
                      </span>
                      <span className="settings-entry-text">
                        <strong>{label}</strong>
                        <span>{hint}</span>
                      </span>
                      <ChevronRight size={18} strokeWidth={1.9} className="settings-entry-go" aria-hidden="true" />
                    </button>
                  ))}
                  <Link href="/admin/screeners" className="settings-entry">
                    <span className="settings-entry-icon" aria-hidden="true">
                      <ListFilter size={18} strokeWidth={1.9} />
                    </span>
                    <span className="settings-entry-text">
                      <strong>Screeners</strong>
                      <span>Your own screeners and VCP, admins only</span>
                    </span>
                    <ChevronRight size={18} strokeWidth={1.9} className="settings-entry-go" aria-hidden="true" />
                  </Link>
                </nav>
              ) : (
                <div className="settings-detail">
                  <button type="button" className="settings-back" onClick={() => openSection(null)}>
                    <ChevronLeft size={17} strokeWidth={2} aria-hidden="true" />
                    Settings
                  </button>

                  {section === "history" && (
                    <section className="settings-card admin-setting" aria-labelledby="settings-history-title">
                      <h2 id="settings-history-title">History</h2>
                      <p className="admin-hint">Signals older than this drop off the screener. Default is 90 days.</p>
                      {me ? <LookbackForm days={me.lookbackDays} demo={demo} onSaved={settingsSaved} /> : <div className="skeleton-row" />}
                    </section>
                  )}

                  {section === "exchanges" && (
                    <section className="settings-card admin-setting" aria-labelledby="settings-exchanges-title">
                      <h2 id="settings-exchanges-title">Exchanges</h2>
                      <p className="admin-hint">
                        A switched-off exchange is hidden from members and not scanned. With one exchange on, data updates by 10:00, 12:00
                        and 14:00 during market hours and by 16:45 after the close. With both on, by 13:00 and 16:45. An exchange you
                        switch back on catches up at its next update.
                      </p>
                      {me ? <ExchangesForm exchanges={me.exchanges} demo={demo} onSaved={settingsSaved} /> : <div className="skeleton-row" />}
                    </section>
                  )}

                  {section === "charts" && (
                    <section className="settings-card admin-setting" aria-labelledby="settings-charts-title">
                      <h2 id="settings-charts-title">Charts</h2>
                      <p className="admin-hint">
                        With both on, tapping a stock asks members which chart to open. With one on, it opens that chart straight
                        away. While LuxChart is off, members can&apos;t open it at all; admins still can.
                      </p>
                      {me ? <ChartLinksForm links={me.chartLinks} demo={demo} onSaved={settingsSaved} /> : <div className="skeleton-row" />}
                      {me && <MiniLuxSuperToggle on={me.miniLuxSuper !== false} demo={demo} />}
                    </section>
                  )}

                  {section === "rs" && (
                    <section className="settings-group" aria-label="RS settings">
                      {me ? (
                        <AdminRs demo={demo} visible={me.rsVisible} benchmark={me.rsBenchmark} onSettingsSaved={settingsSaved} />
                      ) : (
                        <div className="skeleton-row" />
                      )}
                    </section>
                  )}

                  {section === "themes" && (
                    <section className="settings-group" aria-label="Themes settings">
                      <AdminThemes demo={demo} visible={me?.themesVisible ?? false} onSettingsSaved={settingsSaved} />
                    </section>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "lab" && (
            <div id="admin-lab" role="tabpanel">
              <AdminLab demo={demo} />
              <AdminBacktest demo={demo} />
              <AdminCrypto demo={demo} />
            </div>
          )}

          {tab === "terms" && (
            <div id="admin-terms" role="tabpanel">
              <AdminTerms demo={demo} people={people} />
            </div>
          )}

          {tab === "security" && (
            <div id="admin-security" role="tabpanel">
              <AdminSecurity demo={demo} />
            </div>
          )}
        </div>
        <SiteFooter />
      </main>
      <PagePhoneNav all />
    </>
  );
}
