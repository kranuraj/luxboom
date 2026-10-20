"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { setStatus } from "@/app/admin/actions";
import { Avatar } from "@/components/Avatar";

export type Person = {
  id: string;
  email: string;
  full_name: string | null;
  tradingview_username: string | null;
  status: "pending" | "approved" | "removed";
  is_admin: boolean;
  created_at: string;
};

type View = "pending" | "members" | "removed";

const joined = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

const ACTIONS: Record<Person["status"], [string, Person["status"], string][]> = {
  pending: [
    ["Approve", "approved", "button small primary"],
    ["Remove", "removed", "button small danger"],
  ],
  approved: [["Remove", "removed", "button small danger"]],
  removed: [["Restore", "approved", "button small"]],
};

function PersonRow({ person, demo }: { person: Person; demo: boolean }) {
  return (
    <li className="person">
      <Avatar name={person.full_name ?? person.email} id={person.id} size={36} />
      <div className="person-info">
        <div className="person-name">
          <span>{person.full_name ?? "No name yet"}</span>
          {person.is_admin && <span className="badge">Admin</span>}
        </div>
        <div className="person-email">{person.email}</div>
        <div className="person-when">
          {person.tradingview_username ? (
            <a href={`https://www.tradingview.com/u/${encodeURIComponent(person.tradingview_username)}/`} target="_blank" rel="noopener noreferrer">
              TV: {person.tradingview_username}
            </a>
          ) : (
            "No TradingView username"
          )}
          {" · "}Joined {joined.format(new Date(person.created_at))}
        </div>
      </div>
      {!person.is_admin && (
        <div className="person-actions">
          {ACTIONS[person.status].map(([label, status, cls]) => (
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

export function AdminPeople({ people, demo }: { people: Person[]; demo: boolean }) {
  const groups = useMemo(
    () => ({
      pending: people.filter((p) => p.status === "pending" && !p.is_admin),
      members: people.filter((p) => p.status === "approved" || p.is_admin),
      removed: people.filter((p) => p.status === "removed" && !p.is_admin),
    }),
    [people],
  );
  const [view, setView] = useState<View>(groups.pending.length ? "pending" : "members");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const list = groups[view].filter(
    (p) => !q || [p.full_name, p.email, p.tradingview_username].some((v) => v?.toLowerCase().includes(q)),
  );

  const labels: [View, string][] = [
    ["pending", "Waiting"],
    ["members", "Members"],
    ["removed", "Removed"],
  ];
  const empty: Record<View, string> = {
    pending: "Nobody is waiting for approval.",
    members: "No members yet.",
    removed: "Nobody has been removed.",
  };

  return (
    <section className="admin-panel" aria-labelledby="people-title">
      <h2 id="people-title">People</h2>
      <div className="admin-tools">
        <div className="segmented" role="tablist" aria-label="People">
          {labels.map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={view === value} aria-pressed={view === value} onClick={() => setView(value)}>
              {label} <span className="seg-count">{groups[value].length}</span>
            </button>
          ))}
        </div>
        <label className="search admin-search">
          <span className="sr-only">Search people</span>
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <input type="search" placeholder="Search name, email or TradingView" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      {view === "removed" && <p className="admin-hint">Removed people can&apos;t see the screener until you restore them.</p>}
      <ul className="people">
        {list.length === 0 ? (
          <li className="quiet">{q ? "No one matches that search." : empty[view]}</li>
        ) : (
          list.map((p) => <PersonRow key={p.id} person={p} demo={demo} />)
        )}
      </ul>
    </section>
  );
}
