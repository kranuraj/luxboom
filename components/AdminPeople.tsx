"use client";

import { KeyRound, Search, UserPlus } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { deleteMember, setStatus } from "@/app/admin/actions";
import { Avatar } from "@/components/Avatar";
import { AddMemberDrawer, LoginEditor } from "@/components/MemberLogin";
import { todayIST } from "@/lib/dates";
import { isMemberEmail } from "@/lib/members";
import type { Person } from "@/lib/types";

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

type RowProps = { person: Person; demo: boolean; onChanged: () => Promise<void> };

function PersonRow({ person, demo, onChanged }: RowProps) {
  const [editing, setEditing] = useState(false);
  const [busy, startTransition] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const today = todayIST();
  const realEmail = isMemberEmail(person.email) ? null : person.email;
  const title = person.full_name ?? (person.username ? person.username : realEmail ?? "No name yet");
  const tv = person.tradingview_username;

  const handle = person.username ? `@${person.username}` : title;

  const run = (action: (fd: FormData) => Promise<{ ok: boolean; message: string }>, fields: Record<string, string>) =>
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", person.id);
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      try {
        const result = await action(fd);
        setProblem(result.ok ? null : result.message);
        if (result.ok) await onChanged();
      } catch {
        setProblem("Something went wrong. Check your connection and try again.");
      }
    });

  const changeStatus = (status: Person["status"]) => {
    if (status === "removed" && !window.confirm(`Remove ${handle}? They'll lose access to LuxBoom straight away. You can restore them later.`)) return;
    run(setStatus, { status });
  };

  const erase = () => {
    if (!window.confirm(`Delete ${handle} permanently? Their login and details are erased. Their terms agreement records are kept as evidence.`)) return;
    run(deleteMember, {});
  };

  return (
    <li className="person" aria-busy={busy}>
      <Avatar name={title} id={person.id} size={36} />
      <div className="person-info">
        <div className="person-name">
          <span>{title}</span>
          {person.is_admin && <span className="badge">Admin</span>}
        </div>
        {(person.full_name && person.username) || (realEmail && realEmail !== title) ? (
          <div className="person-email">{person.full_name && person.username ? `@${person.username}` : realEmail}</div>
        ) : null}
        <div className="person-when">
          {tv ? (
            <a href={`https://www.tradingview.com/u/${encodeURIComponent(tv)}/`} target="_blank" rel="noopener noreferrer">
              {tv === person.username ? "TradingView" : `TV: ${tv}`}
            </a>
          ) : (
            "No TradingView username"
          )}
          {" · "}Joined {joined.format(new Date(person.created_at))}
          {person.expires_at && (
            <span className={person.expires_at < today ? "expiry expired" : "expiry"}>
              {" · "}
              {person.expires_at < today ? "Expired" : "Until"} {joined.format(new Date(`${person.expires_at}T00:00:00+05:30`))}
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
            <button key={label} type="button" className={cls} disabled={demo || busy} onClick={() => changeStatus(status)}>
              {label}
            </button>
          ))}
          {person.status === "removed" && (
            <button type="button" className="button small danger" disabled={demo || busy} onClick={erase}>
              Delete
            </button>
          )}
        </div>
      )}
      {problem && (
        <p className="form-msg error person-problem" role="alert">
          {problem}
        </p>
      )}
      {editing && (
        <LoginEditor
          id={person.id}
          username={person.username}
          expires={person.expires_at}
          onChanged={onChanged}
          onClose={() => setEditing(false)}
        />
      )}
    </li>
  );
}

export function AdminPeople({ people, demo, onChanged }: { people: Person[]; demo: boolean; onChanged: () => Promise<void> }) {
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
  const [adding, setAdding] = useState(false);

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
    <section className="admin-panel" aria-label="People">
      <div className="admin-tools">
        <div className="segmented" role="tablist" aria-label="People">
          {labels.map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={view === value} aria-pressed={view === value} onClick={() => setView(value)}>
              {label} <span className="seg-count">{groups[value].length}</span>
            </button>
          ))}
        </div>
        <button type="button" className="button primary add-member" onClick={() => setAdding(true)} disabled={demo}>
          <UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />
          Add member
        </button>
        <label className="search admin-search">
          <span className="sr-only">Search people</span>
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <input type="search" placeholder="Search username, name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      {view === "removed" && <p className="admin-hint">Removed people can&apos;t see the screener until you restore them.</p>}
      <ul className="people">
        {list.length === 0 ? (
          <li className="quiet">{q ? "No one matches that search." : empty[view]}</li>
        ) : (
          list.map((p) => <PersonRow key={p.id} person={p} demo={demo} onChanged={onChanged} />)
        )}
      </ul>
      <AddMemberDrawer
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={async () => {
          setView("members");
          await onChanged();
        }}
      />
    </section>
  );
}
