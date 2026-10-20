import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminPeople, type Person } from "@/components/AdminPeople";
import { TopBar } from "@/components/TopBar";
import { isDemo } from "@/lib/config";
import { getExchanges, getLookbackDays } from "@/lib/data";
import { readOwnProfile } from "@/lib/own-profile";
import { createClient } from "@/lib/supabase/server";
import { ExchangesForm } from "./exchanges-form";
import { LookbackForm } from "./lookback-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · LuxBoom" };

const SAMPLE_PEOPLE: Person[] = [
  { id: "1", email: "rahul.traders@gmail.com", username: null, expires_at: null, full_name: "Rahul S", tradingview_username: "rahul_trades", status: "pending", is_admin: false, created_at: new Date(Date.now() - 2 * 3600e3).toISOString() },
  { id: "2", email: "priya.k@outlook.com", username: null, expires_at: null, full_name: "Priya K", tradingview_username: "priyak", status: "pending", is_admin: false, created_at: new Date(Date.now() - 26 * 3600e3).toISOString() },
  { id: "3", email: "luxbro.admin@example.com", username: null, expires_at: null, full_name: "LuxBro", tradingview_username: "luxbro", status: "approved", is_admin: true, created_at: new Date(Date.now() - 40 * 86400e3).toISOString() },
  { id: "4", email: "vikram@members.luxboom.app", username: "vikram", expires_at: null, full_name: "Vikram", tradingview_username: "vikramswing", status: "approved", is_admin: false, created_at: new Date(Date.now() - 12 * 86400e3).toISOString() },
  { id: "5", email: "deepa@members.luxboom.app", username: "deepa", expires_at: "2026-10-01", full_name: "Deepa M", tradingview_username: null, status: "removed", is_admin: false, created_at: new Date(Date.now() - 30 * 86400e3).toISOString() },
];

async function readPeople(): Promise<Person[]> {
  if (isDemo) return SAMPLE_PEOPLE;
  const supabase = await createClient();
  const order = { ascending: false } as const;
  const withUsername = await supabase
    .from("profiles")
    .select("id, email, username, expires_at, full_name, tradingview_username, status, is_admin, created_at")
    .order("created_at", order);
  if (!withUsername.error) return (withUsername.data ?? []) as Person[];
  // Before the usernames SQL has been run.
  const full = await supabase
    .from("profiles")
    .select("id, email, full_name, tradingview_username, status, is_admin, created_at")
    .order("created_at", order);
  if (!full.error) return (full.data ?? []).map((p) => ({ ...p, username: null, expires_at: null })) as Person[];
  // Before the name and TradingView columns are added, fall back to the basic fields.
  const basic = await supabase.from("profiles").select("id, email, status, is_admin, created_at").order("created_at", order);
  return (basic.data ?? []).map((p) => ({ ...p, username: null, expires_at: null, full_name: null, tradingview_username: null })) as Person[];
}

export default async function AdminPage() {
  // Checked here as well as in the middleware, so the page never renders for non-admins.
  const me = await readOwnProfile();
  if (!me.isAdmin) redirect("/");
  const [people, days, exchanges] = await Promise.all([readPeople(), getLookbackDays(), getExchanges()]);
  const viewer = { id: me.id, name: me.name || null, email: me.email };

  return (
    <>
      <TopBar isAdmin viewer={viewer} demo={isDemo} />
      <main className="wrap admin">
        <Link href="/" className="back-link">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Back to screener
        </Link>
        <h1>Admin</h1>
        {isDemo && <p className="notice">Demo mode: sample people, actions are off.</p>}

        <div className="admin-grid">
          <AdminPeople people={people} demo={isDemo} />

          <aside className="admin-side">
            <section className="admin-panel" aria-labelledby="history-title">
              <h2 id="history-title">History</h2>
              <p className="admin-hint">Signals older than this drop off the screener. Default is 90 days.</p>
              <LookbackForm days={days} demo={isDemo} />
            </section>

            <section className="admin-panel" aria-labelledby="exchanges-title">
              <h2 id="exchanges-title">Exchanges</h2>
              <p className="admin-hint">Switch an exchange off to hide it from members. Scans keep running, so it&apos;s up to date when you switch it back on.</p>
              <ExchangesForm exchanges={exchanges} demo={isDemo} />
            </section>

          </aside>
        </div>
      </main>
    </>
  );
}
