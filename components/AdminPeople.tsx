"use client";

import { KeyRound, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { setStatus } from "@/app/admin/actions";
import { Avatar } from "@/components/Avatar";
import { AddMember, LoginEditor } from "@/components/MemberLogin";
import { todayIST } from "@/lib/dates";
import { isMemberEmail } from "@/lib/members";

export type Person = {
  id: string;
  email: string;
  username: string | null;
  /** Last day of access (India time), or null for no expiry. */
  expires_at: string | null;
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
  const [editing, setEditing] = useState(false);
  return (
    <li className="person">
      <Avatar name={person.full_name ?? person.email} id={person.id} size={36} />
      <div className="person-info">
        <div className="person-name">
          <span>{person.full_name ?? (person.username ? `@${person.username}` : "No name yet")}</span>
          {person.is_admin && <span className="badge">Admin</span>}
        </div>
        <div className="person-email">
          {person.username && person.full_name ? <>@{person.username}</> : null}
          {person.username && person.full_name && !isMemberEmail(person.email) ? " · " : null}
          {isMemberEmail(person.email) ? null : person.email}
        </div>
        <div className="person-when">
          {person.tradingview_username ? (
            <a href={`https://www.tradingview.com/u/${encodeURIComponent(person.tradingview_username)}/`} target="_blank" rel="noopener noreferrer">
              TV: {person.tradingview_username}
            </a>
          ) : (
            "No TradingView username"
          )}
          {" · "}Joined {joined.format(new Date(person.created_at))}
          {person.expires_at && (
            <span className={person.expires_at < todayIST() ? "expiry expired" : "expiry"}>
              {" · "}
              {person.expires_at < todayIST() ? "Expired" : "Until"} {joined.format(new Date(`${person.expires_at}T00:00:00+05:30`))}
            </span>
          )}
        </div>
      </div>
      {!person.is_admin && (
        <div className="person-actions">
          {person.status !== "removed" && (
            <button type="button" className="button small" onClick={() => setEditing((v) => !v)} disabled={demo} aria-expanded={editing}>
              <KeyRound size={14} strokeWidth={1.75} aria-hidden="true" />
              Login
            </button>
          )}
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
      {editing && <LoginEditor id={person.id} username={person.username} expires={person.expires_at} onClose={() => setEditing(false)} />}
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
    (p) => !q || [p.full_name, p.username, isMemberEmail(p.email) ? null : p.email, p.tradingview_username].some((v) => v?.toLowerCase().includes(q)),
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
      <div className="people-head">
        <h2 id="people-title">People</h2>
        <AddMember demo={demo} />
      </div>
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
          <input type="search" placeholder="Search name, username or TradingView" value={query} onChange={(e) => setQuery(e.target.value)} />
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
