import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { TopBar } from "@/components/TopBar";
import { isDemo } from "@/lib/config";
import { getLookbackDays } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/types";
import { setStatus } from "./actions";
import { LookbackForm } from "./lookback-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · LuxBoom" };

type Person = {
  id: string;
  email: string;
  full_name: string | null;
  tradingview_username: string | null;
  status: "pending" | "approved" | "removed";
  is_admin: boolean;
  created_at: string;
};

const SAMPLE_PEOPLE: Person[] = [
  { id: "1", email: "rahul.traders@gmail.com", full_name: "Rahul S", tradingview_username: "rahul_trades", status: "pending", is_admin: false, created_at: new Date(Date.now() - 2 * 3600e3).toISOString() },
  { id: "2", email: "priya.k@outlook.com", full_name: "Priya K", tradingview_username: "priyak", status: "pending", is_admin: false, created_at: new Date(Date.now() - 26 * 3600e3).toISOString() },
  { id: "3", email: "luxbro.admin@example.com", full_name: "LuxBro", tradingview_username: "luxbro", status: "approved", is_admin: true, created_at: new Date(Date.now() - 40 * 86400e3).toISOString() },
  { id: "4", email: "vikram.swing@gmail.com", full_name: "Vikram", tradingview_username: "vikramswing", status: "approved", is_admin: false, created_at: new Date(Date.now() - 12 * 86400e3).toISOString() },
  { id: "5", email: "deepa.m@yahoo.in", full_name: "Deepa M", tradingview_username: null, status: "removed", is_admin: false, created_at: new Date(Date.now() - 30 * 86400e3).toISOString() },
];

const joined = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function PersonRow({ person, demo }: { person: Person; demo: boolean }) {
  const actions: [string, "approved" | "removed" | "pending", string][] =
    person.status === "pending"
      ? [["Approve", "approved", "button small primary"], ["Remove", "removed", "button small danger"]]
      : person.status === "approved"
        ? [["Remove", "removed", "button small danger"]]
        : [["Restore", "approved", "button small"]];

  return (
    <li className="person">
      <div className="person-info">
        <div className="person-name">
          <Avatar name={person.full_name ?? person.email} id={person.id} size={28} />
          <span>{person.full_name ?? "No name yet"}</span>
          {person.is_admin && <span className="badge">Admin</span>}
        </div>
        <div className="person-email">{person.email}</div>
        <div className="person-when">
          {person.tradingview_username ? (
            <>
              TradingView{" "}
              <a href={`https://www.tradingview.com/u/${encodeURIComponent(person.tradingview_username)}/`} target="_blank" rel="noopener noreferrer">
                {person.tradingview_username}
              </a>
            </>
          ) : (
            "No TradingView username yet"
          )}
          {" · "}Signed up {joined.format(new Date(person.created_at))}
        </div>
      </div>
      {!person.is_admin && (
        <div className="person-actions">
          {actions.map(([label, status, cls]) => (
            <form key={label} action={setStatus}>
              <input type="hidden" name="id" value={person.id} />
              <input type="hidden" name="status" value={status} />
              <button type="submit" className={cls} disabled={demo}>
                {label}
              </button>
            </form>
          ))}
        </div>
      )}
    </li>
  );
}

function Section({ title, hint, people, demo, empty }: { title: string; hint?: string; people: Person[]; demo: boolean; empty: string }) {
  return (
    <section className="admin-section">
      <h2>
        {title} <span>{people.length}</span>
      </h2>
      {hint && <p>{hint}</p>}
      <ul className="people">
        {people.length === 0 ? <li className="quiet">{empty}</li> : people.map((p) => <PersonRow key={p.id} person={p} demo={demo} />)}
      </ul>
    </section>
  );
}

export default async function AdminPage() {
  let people: Person[] = SAMPLE_PEOPLE;
  let viewer: Viewer | null = { id: "demo", name: "Demo", email: null };

  if (!isDemo) {
    const supabase = await createClient();
    const [{ data: auth }, full] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("profiles").select("id, email, full_name, tradingview_username, status, is_admin, created_at").order("created_at", { ascending: false }),
    ]);
    // Before the name and TradingView columns are added, fall back to the basic fields.
    const data = full.error
      ? ((await supabase.from("profiles").select("id, email, status, is_admin, created_at").order("created_at", { ascending: false })).data ?? []).map(
          (p) => ({ ...p, full_name: null, tradingview_username: null }),
        )
      : full.data;
    const me = (data ?? []).find((p) => p.id === auth.user?.id);
    viewer = auth.user ? { id: auth.user.id, name: me?.full_name ?? null, email: auth.user.email ?? null } : null;
    people = (data ?? []) as Person[];
  }

  const days = await getLookbackDays();
  const pending = people.filter((p) => p.status === "pending");
  const members = people.filter((p) => p.status === "approved" || p.is_admin);
  const removed = people.filter((p) => p.status === "removed" && !p.is_admin);

  return (
    <>
      <TopBar isAdmin viewer={viewer} demo={isDemo} />
      <main className="wrap admin">
        <Link href="/" className="back-link">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Back to screener
        </Link>
        <h1>Admin</h1>
        <p>Approve members and choose how much history the screener shows.</p>
        {isDemo && <p className="notice">Demo mode: sample people, actions are off.</p>}

        <Section title="Waiting for approval" people={pending} demo={isDemo} empty="Nobody is waiting." />

        <section className="admin-section">
          <h2>History</h2>
          <p>Signals older than this drop off the screener. Default is 90 days.</p>
          <LookbackForm days={days} demo={isDemo} />
        </section>

        <Section title="Members" people={members} demo={isDemo} empty="No members yet." />
        <Section title="Removed" hint="Removed people can't see the screener until you restore them." people={removed} demo={isDemo} empty="Nobody removed." />
      </main>
    </>
  );
}
