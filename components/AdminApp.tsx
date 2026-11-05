"use client";

import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ExchangesForm } from "@/app/admin/exchanges-form";
import { LookbackForm } from "@/app/admin/lookback-form";
import { AdminPeople } from "@/components/AdminPeople";
import { AdminRs } from "@/components/AdminRs";
import { AdminPerformance } from "@/components/AdminPerformance";
import { AdminStrategy } from "@/components/AdminStrategy";
import { AdminSecurity } from "@/components/AdminSecurity";
import { AdminTerms } from "@/components/AdminTerms";
import { AdminThemes } from "@/components/AdminThemes";
import { SiteFooter } from "@/components/SiteFooter";
import { TopBar } from "@/components/TopBar";
import { cache, loadMe, loadPeople, type Me } from "@/lib/client-data";
import type { Person } from "@/lib/types";

type Tab = "people" | "history" | "exchanges" | "terms" | "themes" | "rs" | "strategy" | "performance" | "security";

const TABS: [Tab, string][] = [
  ["people", "People"],
  ["history", "History"],
  ["exchanges", "Exchanges"],
  ["terms", "Terms"],
  ["themes", "Themes"],
  ["rs", "RS"],
  ["strategy", "Strategy"],
  ["performance", "Performance"],
  ["security", "Security"],
];

// Loads in the browser, straight from the database, like the screener: no wait on the server.
// The middleware only lets admins reach this page, and the database only returns everyone's rows to admins.
export function AdminApp({ demo }: { demo: boolean }) {
  const [tab, setTab] = useState<Tab>("people");
  const [me, setMe] = useState<Me | undefined>(cache.me);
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
    if (m.termsOutdated) window.location.assign("/welcome");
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
      <TopBar isAdmin viewer={me?.viewer ?? null} demo={demo} />
      <main className="wrap admin">
        <Link href="/" className="back-link">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Back to screener
        </Link>
        <h1>Admin</h1>
        {demo && <p className="notice">Demo mode: sample people, actions are off.</p>}
        {error && (
          <p className="notice" role="alert">
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            {error}
          </p>
        )}

        <div className="tabs admin-tabs" role="tablist" aria-label="Admin">
          {TABS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              className="tab"
              aria-selected={tab === value}
              aria-controls={`admin-${value}`}
              onClick={() => setTab(value)}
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

          {tab === "history" && (
            <section id="admin-history" role="tabpanel" className="admin-panel admin-setting" aria-labelledby="history-title">
              <h2 id="history-title">History</h2>
              <p className="admin-hint">Signals older than this drop off the screener. Default is 90 days.</p>
              {me ? <LookbackForm days={me.lookbackDays} demo={demo} onSaved={settingsSaved} /> : <div className="skeleton-row" />}
            </section>
          )}

          {tab === "exchanges" && (
            <section id="admin-exchanges" role="tabpanel" className="admin-panel admin-setting" aria-labelledby="exchanges-title">
              <h2 id="exchanges-title">Exchanges</h2>
              <p className="admin-hint">
                A switched-off exchange is hidden from members and not scanned. With one exchange on, data updates by 10:00, 12:00
                and 14:00 during market hours and by 16:45 after the close. With both on, by 13:00 and 16:45. An exchange you switch
                back on catches up at its next update.
              </p>
              {me ? <ExchangesForm exchanges={me.exchanges} demo={demo} onSaved={settingsSaved} /> : <div className="skeleton-row" />}
            </section>
          )}

          {tab === "terms" && (
            <div id="admin-terms" role="tabpanel">
              <AdminTerms demo={demo} people={people} />
            </div>
          )}

          {tab === "themes" && (
            <div id="admin-themes" role="tabpanel">
              <AdminThemes demo={demo} visible={me?.themesVisible ?? false} onSettingsSaved={settingsSaved} />
            </div>
          )}

          {tab === "rs" && (
            <div id="admin-rs" role="tabpanel">
              {me ? (
                <AdminRs demo={demo} visible={me.rsVisible} benchmark={me.rsBenchmark} onSettingsSaved={settingsSaved} />
              ) : (
                <div className="skeleton-row" />
              )}
            </div>
          )}

          {tab === "strategy" && (
            <div id="admin-strategy" role="tabpanel">
              <AdminStrategy demo={demo} />
            </div>
          )}

          {tab === "performance" && (
            <div id="admin-performance" role="tabpanel">
              <AdminPerformance demo={demo} />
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
    </>
  );
}
