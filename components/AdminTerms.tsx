"use client";

import { Download, PencilLine, Search } from "lucide-react";
import { useActionState, useCallback, useEffect, useMemo, useState } from "react";
import { publishTerms } from "@/app/admin/actions";
import { TermsContent, type Terms } from "@/components/TermsContent";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_TERMS_BODY, DEFAULT_TERMS_VERSION } from "@/lib/terms-default";
import type { Person } from "@/lib/types";

type LogEntry = {
  id: number;
  user_id: string | null;
  action: "accepted" | "declined";
  version: number;
  terms_sha256: string;
  accepted_at: string;
  client_time: string | null;
  client_timezone: string | null;
  read_to_end: boolean | null;
  ip: string | null;
  user_agent: string | null;
  session_id: string | null;
  username: string | null;
  full_name: string | null;
  email: string | null;
  confirmed_adult?: boolean | null;
};

const LOG_PAGE = 1000;

const stamp = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "Asia/Kolkata",
});
const istTime = (iso: string) => `${stamp.format(new Date(iso))} IST`;

/** "Chrome on Android" from a user-agent string. */
function device(ua: string | null) {
  if (!ua) return "—";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

/** The member's device clock in its own zone; a zone the browser doesn't know falls back to IST. */
function deviceTime(iso: string, zone: string | null) {
  try {
    return new Date(iso).toLocaleString("en-IN", { timeZone: zone || "Asia/Kolkata", hour12: false });
  } catch {
    return `${istTime(iso)} (zone unknown)`;
  }
}

const who = (e: LogEntry) => e.full_name || (e.username ? `@${e.username}` : e.email ?? "Unknown");

function toCsv(rows: LogEntry[]) {
  const cols: (keyof LogEntry)[] = [
    "accepted_at",
    "action",
    "version",
    "username",
    "full_name",
    "email",
    "user_id",
    "ip",
    "user_agent",
    "client_time",
    "client_timezone",
    "read_to_end",
    "confirmed_adult",
    "session_id",
    "terms_sha256",
    "id",
  ];
  // A leading = + - @ or tab makes spreadsheets run the cell as a formula; a quote in front keeps it text.
  const cell = (v: unknown) => {
    const s = String(v ?? "");
    return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  // The browser tells us these; the rest is recorded by the server.
  const head = cols.map((c) => (c.startsWith("client_") || c === "read_to_end" || c === "confirmed_adult" ? `${c}_reported_by_browser` : c));
  return [head.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}

export function AdminTerms({ demo, people }: { demo: boolean; people: Person[] | undefined }) {
  const [current, setCurrent] = useState<Terms | null>(null);
  const [log, setLog] = useState<LogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [versionFilter, setVersionFilter] = useState<"all" | number>("all");
  const [state, action, pending] = useActionState(publishTerms, null);

  const load = useCallback(async () => {
    if (demo) {
      setCurrent({ version: DEFAULT_TERMS_VERSION, body: DEFAULT_TERMS_BODY, updatedAt: null });
      setLog([]);
      return;
    }
    const supabase = createClient();
    // The whole log, read in pages (Supabase returns at most 1,000 rows per request).
    const readLog = async () => {
      const rows: LogEntry[] = [];
      for (let from = 0; ; from += LOG_PAGE) {
        const page = await supabase.from("terms_acceptances").select("*").order("id", { ascending: false }).range(from, from + LOG_PAGE - 1);
        if (page.error) return { data: null, error: page.error };
        rows.push(...((page.data ?? []) as LogEntry[]));
        if ((page.data ?? []).length < LOG_PAGE) return { data: rows, error: null };
      }
    };
    const [terms, entries] = await Promise.all([
      supabase.from("terms_documents").select("version, body, created_at").order("version", { ascending: false }).limit(1).maybeSingle(),
      readLog(),
    ]);
    if (terms.error || entries.error) setError("Couldn't load the terms data. Run supabase/terms-2.sql in Supabase if you haven't yet.");
    setCurrent(terms.data ? { version: terms.data.version, body: terms.data.body, updatedAt: terms.data.created_at } : { version: DEFAULT_TERMS_VERSION, body: DEFAULT_TERMS_BODY, updatedAt: null });
    setLog((entries.data ?? []) as LogEntry[]);
  }, [demo]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (state?.ok) {
      setEditing(false);
      void load();
    }
  }, [state, load]);

  // Who still has to agree to the current version (approved members, not admins).
  const pendingPeople = useMemo(() => {
    if (!current || !people) return [];
    return people.filter((p) => p.status === "approved" && !p.is_admin && (p.terms_version ?? 0) < current.version);
  }, [people, current]);
  const members = people?.filter((p) => p.status === "approved" && !p.is_admin).length ?? 0;

  const versions = useMemo(() => [...new Set((log ?? []).map((e) => e.version))].sort((a, b) => b - a), [log]);
  const q = query.trim().toLowerCase();
  const shown = (log ?? []).filter(
    (e) =>
      (versionFilter === "all" || e.version === versionFilter) &&
      (!q || [e.username, e.full_name, e.email, e.ip].some((v) => v?.toLowerCase().includes(q))),
  );

  const download = () => {
    const blob = new Blob([toCsv(shown)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `luxboom-terms-agreements-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!current) return <div className="skeleton-row" aria-busy="true" />;

  return (
    <div className="admin-terms">
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      <section className="admin-panel" aria-labelledby="terms-current-title">
        <div className="terms-admin-head">
          <div>
            <h2 id="terms-current-title">Terms of use · version {current.version}</h2>
            <p className="admin-hint">
              {current.updatedAt ? `Published ${istTime(current.updatedAt)}. ` : "The built-in terms. "}
              {people
                ? `${members - pendingPeople.length} of ${members} ${members === 1 ? "member has" : "members have"} agreed to this version.`
                : ""}
            </p>
          </div>
          {!editing && (
            <button
              type="button"
              className="button"
              onClick={() => {
                setDraft(current.body);
                setEditing(true);
              }}
              disabled={demo}
            >
              <PencilLine size={16} strokeWidth={1.75} aria-hidden="true" />
              Edit terms
            </button>
          )}
        </div>
        {pendingPeople.length > 0 && (
          <p className="terms-admin-pending">
            <strong>Not yet agreed:</strong> {pendingPeople.map((p) => p.full_name ?? p.username ?? p.email).join(", ")}
          </p>
        )}
        <a className="text-link terms-admin-view" href="/terms" target="_blank" rel="noopener">
          View the public terms page
        </a>
      </section>

      {editing && (
        <section className="admin-panel" aria-labelledby="terms-edit-title">
          <h2 id="terms-edit-title">Edit terms</h2>
          <p className="admin-hint">
            Format: <code>## </code> starts a section, <code>- </code> a list item, a blank line a new paragraph, <code>**bold**</code>,{" "}
            <code>[text](https://…)</code> a link. Publishing creates version {current.version + 1} and asks every member to agree
            again.
          </p>
          <form
            action={action}
            onSubmit={(e) => {
              if (!window.confirm(`Publish version ${current.version + 1}? Every member will have to agree again.`)) e.preventDefault();
            }}
          >
            <div className="terms-editor">
              <label className="sr-only" htmlFor="terms-body">
                Terms text
              </label>
              <textarea id="terms-body" name="body" value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck />
              <div className="terms-preview terms" aria-label="Preview">
                <TermsContent terms={{ version: current.version + 1, body: draft, updatedAt: null }} withContents={false} />
              </div>
            </div>
            {state && !state.ok && (
              <p className="form-msg error" role="alert">
                {state.message}
              </p>
            )}
            <div className="share-actions">
              <button type="submit" className="button primary" disabled={pending || draft.trim() === current.body.trim()}>
                {pending ? "Publishing…" : `Publish version ${current.version + 1}`}
              </button>
              <button type="button" className="button" onClick={() => setEditing(false)} disabled={pending}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}
      {state?.ok && (
        <p className="form-msg" role="status">
          {state.message}
        </p>
      )}

      <section className="admin-panel" aria-labelledby="terms-log-title">
        <div className="terms-admin-head">
          <div>
            <h2 id="terms-log-title">Agreement log</h2>
            <p className="admin-hint">Every answer to the terms, recorded on our server at the moment of the click. Entries can&apos;t be changed or
              deleted. Device time, &ldquo;read to the end&rdquo; and &ldquo;18+ confirmed&rdquo; are reported by the member&apos;s browser.
              {log && log.length > 0 && ` ${log.length.toLocaleString("en-IN")} ${log.length === 1 ? "entry" : "entries"} in all.`}</p>
          </div>
          <button type="button" className="button" onClick={download} disabled={!shown.length}>
            <Download size={16} strokeWidth={1.75} aria-hidden="true" />
            Download CSV
          </button>
        </div>
        <div className="admin-tools">
          <label className="search admin-search">
            <span className="sr-only">Search the log</span>
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            <input type="search" placeholder="Search name, username, email or IP" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label className="terms-version-filter">
            <span className="sr-only">Version</span>
            <select value={String(versionFilter)} onChange={(e) => setVersionFilter(e.target.value === "all" ? "all" : Number(e.target.value))}>
              <option value="all">All versions</option>
              {versions.map((v) => (
                <option key={v} value={v}>
                  Version {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        {log === null ? (
          <div className="skeleton-row" />
        ) : shown.length === 0 ? (
          <p className="quiet">{log.length ? "No entries match." : "No one has answered the terms yet."}</p>
        ) : (
          <div className="terms-log-scroll">
            <table className="terms-log">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Member</th>
                  <th scope="col">Answer</th>
                  <th scope="col">Version</th>
                  <th scope="col">IP</th>
                  <th scope="col">Device</th>
                  <th scope="col">Device time (reported)</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id}>
                    <td className="nowrap">{istTime(e.accepted_at)}</td>
                    <td>
                      <div className="terms-log-who">{who(e)}</div>
                      {e.username && e.full_name && <div className="terms-log-sub">@{e.username}</div>}
                    </td>
                    <td>
                      <span className={e.action === "accepted" ? "log-pill agreed" : "log-pill declined"}>
                        {e.action === "accepted" ? "Agreed" : "Declined"}
                      </span>
                      {e.read_to_end && <div className="terms-log-sub">Read to the end</div>}
                      {e.confirmed_adult && <div className="terms-log-sub">18+ confirmed</div>}
                    </td>
                    <td>v{e.version}</td>
                    <td className="nowrap mono">{e.ip ?? "—"}</td>
                    <td title={e.user_agent ?? undefined}>{device(e.user_agent)}</td>
                    <td className="nowrap">
                      {e.client_time ? deviceTime(e.client_time, e.client_timezone) : "—"}
                      {e.client_timezone && <div className="terms-log-sub">{e.client_timezone}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
