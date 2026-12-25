"use client";

import { ArrowDown, ArrowUp, PencilLine, Plus, Search, Trash2, TriangleAlert, X } from "lucide-react";
import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deleteTheme, moveTheme, saveTheme, setThemesVisible, type ThemeState } from "@/app/admin/actions";
import { createClient } from "@/lib/supabase/client";
import type { ThemeFeed } from "@/lib/themes";
import { useModalFocus } from "@/lib/use-modal-focus";
import "./admin-themes.css";

type ThemeRow = { id: number; name: string; symbols: string[]; position: number };

// Demo mode: a few baskets so the tab can be seen without a database.
const DEMO_THEMES: ThemeRow[] = [
  { id: 1, name: "Defence", symbols: ["HAL", "BEL", "BDL", "MAZDOCK", "COCHINSHIP", "GRSE", "BEML", "DATAPATTNS"], position: 1 },
  { id: 2, name: "Railways", symbols: ["IRFC", "RVNL", "IRCON", "RAILTEL", "IRCTC", "TITAGARH", "JWL"], position: 2 },
  { id: 3, name: "PSU Banks", symbols: ["SBIN", "BANKBARODA", "PNB", "CANBK", "UNIONBANK", "INDIANB"], position: 3 },
  { id: 4, name: "IT Services", symbols: ["TCS", "INFY", "HCLTECH", "WIPRO", "TECHM", "LTIM", "PERSISTENT", "COFORGE"], position: 4 },
  { id: 5, name: "Capital Markets", symbols: ["BSE", "MCX", "CDSL", "ANGELONE", "CAMS", "KFINTECH", "OLDNAME"], position: 5 },
];
const DEMO_MISSING: Record<string, string[]> = { "Capital Markets": ["OLDNAME"] };

const stamp = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Kolkata",
});

/** Same rules as the server: commas, spaces or new lines; "NSE:" dropped; no repeats. */
function parseSymbols(raw: string) {
  return [...new Set(raw.split(/[\s,;]+/).map((s) => s.trim().toUpperCase().replace(/^NSE:/, "")).filter(Boolean))];
}

export function AdminThemes({ demo, visible, onSettingsSaved }: { demo: boolean; visible: boolean; onSettingsSaved: () => void }) {
  const [themes, setThemes] = useState<ThemeRow[] | null>(null);
  const [missing, setMissing] = useState<Record<string, string[]>>({});
  const [readAt, setReadAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<ThemeRow | "new" | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [shown, setShown] = useState(visible);
  const [savingVisible, setSavingVisible] = useState(false);

  useEffect(() => setShown(visible), [visible]);

  const load = useCallback(async () => {
    if (demo) {
      setThemes(DEMO_THEMES);
      setMissing(DEMO_MISSING);
      setReadAt(new Date().toISOString());
      return;
    }
    const supabase = createClient();
    const [list, feed] = await Promise.all([
      supabase.from("themes").select("id, name, symbols, position").order("position").order("name"),
      supabase.from("theme_feed").select("updated_at, data").eq("exchange", "NSE").maybeSingle(),
    ]);
    if (list.error) {
      setError("Couldn't load the themes. Run supabase/themes.sql in Supabase if you haven't yet.");
      setThemes([]);
      return;
    }
    setError(null);
    setThemes((list.data ?? []) as ThemeRow[]);
    const data = feed.data?.data as ThemeFeed | undefined;
    setReadAt(feed.data?.updated_at ?? null);
    setMissing(Object.fromEntries((data?.themes ?? []).filter((t) => t.missing?.length).map((t) => [t.name, t.missing])));
  }, [demo]);

  useEffect(() => {
    void load();
  }, [load]);

  const q = query.trim().toUpperCase();
  const shownThemes = useMemo(
    () => (themes ?? []).filter((t) => !q || t.name.toUpperCase().includes(q) || t.symbols.some((s) => s.includes(q))),
    [themes, q],
  );

  const toggleVisible = async (next: boolean) => {
    setShown(next);
    setSavingVisible(true);
    const result = await setThemesVisible(next);
    setSavingVisible(false);
    setNotice(result);
    if (result.ok) onSettingsSaved();
    else setShown(!next);
  };

  const remove = async (t: ThemeRow) => {
    if (!window.confirm(`Delete the ${t.name} theme? Its readings disappear after the next scan.`)) return;
    setBusy(t.id);
    const result = await deleteTheme(t.id);
    setBusy(null);
    setNotice(result);
    if (result.ok) await load();
  };

  const move = async (t: ThemeRow, direction: "up" | "down") => {
    setBusy(t.id);
    const result = await moveTheme(t.id, direction);
    setBusy(null);
    if (!result.ok) setNotice(result);
    await load();
  };

  return (
    <div className="admin-themes">
      <section className="admin-panel" aria-labelledby="themes-admin-title">
        <div className="themes-admin-head">
          <div>
            <h2 id="themes-admin-title">Themes</h2>
            <p className="admin-hint">
              Baskets of NSE stocks for the Themes page. Changes show after the next scan.
              {readAt ? ` Last readings: ${stamp.format(new Date(readAt))} IST.` : " No readings yet; they appear after the next scan."}
            </p>
          </div>
          <label className="themes-visible">
            <input type="checkbox" checked={shown} onChange={(e) => void toggleVisible(e.target.checked)} disabled={demo || savingVisible} />
            <span>
              Show the Themes page to members
              <span className="themes-visible-sub">Admins always see it.</span>
            </span>
          </label>
        </div>
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
        {notice && notice.message && (
          <p className={notice.ok ? "form-msg" : "form-msg error"} role={notice.ok ? "status" : "alert"}>
            {notice.message}
          </p>
        )}
      </section>

      <section className="admin-panel" aria-labelledby="themes-list-title">
        <h2 id="themes-list-title" className="sr-only">
          Theme baskets
        </h2>
        <div className="admin-tools">
          <label className="search admin-search">
            <span className="sr-only">Search themes</span>
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            <input type="search" placeholder="Search theme or symbol" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <button type="button" className="button primary add-member" onClick={() => setEditing("new")} disabled={demo}>
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            Add theme
          </button>
        </div>

        {themes === null ? (
          <div className="loading" aria-busy="true">
            <span className="sr-only">Loading themes</span>
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="skeleton-row" />
            ))}
          </div>
        ) : shownThemes.length === 0 ? (
          <p className="quiet">{themes.length ? "No theme matches that search." : "No themes yet. Add one to get started."}</p>
        ) : (
          <ul className="theme-admin-list" aria-label="Themes">
            {shownThemes.map((t, i) => {
              const gone = missing[t.name] ?? [];
              return (
                <li key={t.id} className="theme-admin-row" aria-busy={busy === t.id}>
                  <div className="theme-admin-info">
                    <div className="theme-admin-name">
                      <span>{t.name}</span>
                      <span className="theme-admin-count">
                        {t.symbols.length} {t.symbols.length === 1 ? "stock" : "stocks"}
                      </span>
                    </div>
                    <p className="theme-admin-symbols">{t.symbols.join(", ")}</p>
                    {gone.length > 0 && (
                      <p className="theme-admin-missing">
                        <TriangleAlert size={14} strokeWidth={1.75} aria-hidden="true" />
                        Not found: {gone.join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="theme-admin-actions">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${t.name} up`}
                      onClick={() => void move(t, "up")}
                      disabled={demo || busy !== null || i === 0 || Boolean(q)}
                    >
                      <ArrowUp size={15} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${t.name} down`}
                      onClick={() => void move(t, "down")}
                      disabled={demo || busy !== null || i === shownThemes.length - 1 || Boolean(q)}
                    >
                      <ArrowDown size={15} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    <button type="button" className="button small" onClick={() => setEditing(t)} disabled={demo || busy !== null}>
                      <PencilLine size={14} strokeWidth={1.75} aria-hidden="true" />
                      Edit
                    </button>
                    <button type="button" className="button small danger" onClick={() => void remove(t)} disabled={demo || busy !== null}>
                      <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ThemeDrawer
        theme={editing}
        onClose={() => setEditing(null)}
        onSaved={async (message) => {
          setNotice({ ok: true, message });
          setEditing(null);
          await load();
        }}
      />
    </div>
  );
}

function ThemeDrawer({ theme, onClose, onSaved }: { theme: ThemeRow | "new" | null; onClose: () => void; onSaved: (message: string) => Promise<void> }) {
  const open = theme !== null;
  const existing = theme && theme !== "new" ? theme : null;
  const [state, action, pending] = useActionState<ThemeState, FormData>(saveTheme, null);
  const [symbols, setSymbols] = useState("");
  const [formKey, setFormKey] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(open, panel);

  // A fresh form each time the drawer opens, prefilled when editing.
  useEffect(() => {
    if (!open) return;
    setSymbols(existing ? existing.symbols.join(", ") : "");
    setFormKey((k) => k + 1);
  }, [theme]); // eslint-disable-line react-hooks/exhaustive-deps

  // An error belongs to the form it came from, not to the next time the drawer opens.
  const [errorKey, setErrorKey] = useState(-1);
  useEffect(() => {
    if (state?.ok) void onSaved(state.message);
    else if (state) setErrorKey(formKey);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const count = parseSymbols(symbols).length;
  const showError = state && !state.ok && errorKey === formKey;

  return (
    <div className="drawer" data-open={open} aria-hidden={!open} inert={!open}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="theme-drawer-title" ref={panel}>
        <div className="drawer-head">
          <h2 id="theme-drawer-title">{existing ? `Edit ${existing.name}` : "Add theme"}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {open && (
          <form action={action} key={formKey} className="member-form theme-form">
            {existing && <input type="hidden" name="id" value={existing.id} />}
            <div className="field">
              <label htmlFor="theme-name">Name</label>
              <input id="theme-name" name="name" type="text" required minLength={2} maxLength={40} defaultValue={existing?.name ?? ""} placeholder="e.g. Defence" />
            </div>
            <div className="field">
              <label htmlFor="theme-symbols">Symbols</label>
              <textarea
                id="theme-symbols"
                name="symbols"
                rows={8}
                value={symbols}
                onChange={(e) => setSymbols(e.target.value)}
                spellCheck={false}
                autoCapitalize="characters"
                aria-describedby="theme-symbols-hint"
                placeholder="HAL, BEL, BDL"
              />
              <p className="field-hint" id="theme-symbols-hint">
                NSE symbols separated by commas or new lines, e.g. HAL, BEL, BDL. Up to 60.{" "}
                <span className={count > 60 ? "theme-count over" : "theme-count"} aria-live="polite">
                  {count} {count === 1 ? "symbol" : "symbols"}
                </span>
              </p>
            </div>
            {showError && (
              <p className="form-msg error" role="alert">
                {state.message}
              </p>
            )}
            <button type="submit" className="button primary" disabled={pending}>
              {pending ? "Saving…" : existing ? "Save changes" : "Add theme"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
