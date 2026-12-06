"use client";

import Link from "next/link";
import { ArrowLeft, ChevronRight, ImageUp, Info, Power, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { deleteScreener, previewScreener, saveScreener, setScreenerOn, type Preview } from "@/app/admin/screeners/actions";
import { SiteFooter } from "@/components/SiteFooter";
import { TopBar } from "@/components/TopBar";
import { loadMe, readMeSnapshot, type Me } from "@/lib/client-data";
import { createClient } from "@/lib/supabase/client";
import "./admin-screeners.css";

export type ScreenerRow = {
  id: number;
  name: string;
  note: string;
  rule: string;
  builtin: string | null;
  exchange: "NSE" | "BSE";
  enabled: boolean;
  position: number;
  last_run: string | null;
  last_count: number | null;
  last_error: string | null;
};

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "Not run yet";

/** Admin → Screeners: the add box on top, each screener as a card below (a card opens its stock list). */
export function AdminScreeners({ demo }: { demo: boolean }) {
  const [me, setMe] = useState<Me | null>(null);
  const [rows, setRows] = useState<ScreenerRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (demo) return setRows([]);
    const { data, error: e } = await createClient()
      .from("screeners")
      .select("id,name,note,rule,builtin,exchange,enabled,position,last_run,last_count,last_error")
      .order("position")
      .order("created_at");
    if (e) setError(e.code === "42P01" ? "Run supabase/screeners.sql in the Supabase SQL editor first." : "Couldn't load the screeners. Try again in a moment.");
    else setRows(data as ScreenerRow[]);
  }, [demo]);

  useEffect(() => {
    void load();
    void loadMe(demo).then(setMe).catch(() => undefined);
  }, [demo, load]);

  const snap = readMeSnapshot();
  return (
    <>
      <TopBar isAdmin viewer={me?.viewer ?? snap?.viewer ?? null} demo={demo} />
      <main className="wrap admin scr-page">
        <Link href="/admin" className="back-link">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Admin
        </Link>
        <h1>Screeners</h1>
        <p className="admin-hint">Only admins see this page. Every screener runs after each scan, on LuxBoom&apos;s own candles.</p>
        {demo && <p className="notice">Demo mode: screeners need the database.</p>}
        {error && (
          <p className="notice" role="alert">
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            {error}
          </p>
        )}
        <AddScreener demo={demo} onSaved={load} />
        <section aria-label="Your screeners" className="scr-grid">
          {rows === null && !error && <div className="skeleton-row" />}
          {rows?.map((s) => <ScreenerCard key={s.id} s={s} onChange={load} />)}
          {rows?.length === 0 && !demo && <p className="admin-hint">No screeners yet. Add one above.</p>}
        </section>
        <SiteFooter />
      </main>
    </>
  );
}

function ScreenerCard({ s, onChange }: { s: ScreenerRow; onChange: () => void }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const act = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) setMsg(r.message);
      else onChange();
    });
  return (
    <article className="scr-card" data-off={s.enabled ? undefined : ""}>
      <Link href={`/admin/screeners/${s.id}`} className="scr-card-main">
        <span className="scr-card-top">
          <strong>{s.name}</strong>
          <span className="scr-count" aria-label={`${s.last_count ?? 0} stocks`}>
            {s.last_count ?? "–"}
          </span>
        </span>
        <span className="scr-note">{s.note || (s.builtin ? "Built in" : s.rule.split("\n")[0].slice(0, 90))}</span>
        <span className="scr-meta">
          {s.exchange} · {s.enabled ? when(s.last_run) : "Switched off"}
          {s.last_error ? " · last run failed" : ""}
        </span>
        <ChevronRight size={18} strokeWidth={1.9} className="scr-go" aria-hidden="true" />
      </Link>
      <div className="scr-card-actions">
        <button type="button" className="button small" disabled={busy} aria-pressed={s.enabled} onClick={() => act(() => setScreenerOn(s.id, !s.enabled))}>
          <Power size={14} strokeWidth={2} aria-hidden="true" /> {s.enabled ? "On" : "Off"}
        </button>
        {!s.builtin && (
          <button
            type="button"
            className="button small danger"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Delete the screener "${s.name}"?`)) act(() => deleteScreener(s.id));
            }}
          >
            <Trash2 size={14} strokeWidth={2} aria-hidden="true" /> Delete
          </button>
        )}
        {msg && <span className="field-hint" role="alert">{msg}</span>}
      </div>
    </article>
  );
}

/** Reads a screenshot's text in the browser with Tesseract (free, open source, served from this site). */
async function readScreenshot(file: File, onProgress: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    workerPath: "/tesseract/worker.min.js",
    corePath: "/tesseract/core",
    langPath: "/tesseract/lang",
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(file);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

/** Screenshots' text tidied into criteria lines: drop blank lines, ticks and "Remove" buttons. */
function tidy(text: string): string {
  return text
    .split("\n")
    .map((l) => l.replace(/[✓✔×✕]|\bremove\b|\bedit\b/gi, "").replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 2 && /[a-z]/i.test(l))
    .join("\n");
}

function AddScreener({ demo, onSaved }: { demo: boolean; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [text, setText] = useState("");
  const [exchange, setExchange] = useState<"NSE" | "BSE">("NSE");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reading, setReading] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  // The preview follows the criteria as they are typed (a moment after the last key).
  useEffect(() => {
    if (!text.trim()) return setPreview(null);
    const t = window.setTimeout(() => void previewScreener(text).then(setPreview).catch(() => undefined), 400);
    return () => window.clearTimeout(t);
  }, [text]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    setReading(0);
    try {
      const raw = await readScreenshot(file, setReading);
      const lines = tidy(raw);
      setText((cur) => (cur.trim() ? `${cur.trim()}\n${lines}` : lines));
      setMsg({ ok: true, text: "Read the screenshot. Check the criteria below and fix any words it misread." });
    } catch (e) {
      console.error("screenshot:", e);
      setMsg({ ok: false, text: "Couldn't read that image. Try a sharper screenshot, or type the criteria." });
    } finally {
      setReading(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <section className="settings-card scr-add" aria-labelledby="scr-add-title">
      <h2 id="scr-add-title">Add a screener</h2>
      <p className="admin-hint">
        Type or paste the criteria (Chartink, TradingView, Trendlyne…), one per line, or read them from a screenshot. LuxBoom shows what it
        understood before you save. Market cap and shareholding aren&apos;t available yet; those lines are skipped.
      </p>
      <div className="field-pair">
        <div className="field">
          <label htmlFor="scr-name">Name</label>
          <input id="scr-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="VCP trend template" />
        </div>
        <div className="field">
          <label htmlFor="scr-note">Note (optional)</label>
          <input id="scr-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="What it looks for" />
        </div>
      </div>
      <div className="field">
        <label htmlFor="scr-rule">Criteria</label>
        <textarea
          id="scr-rule"
          className="scr-text"
          rows={7}
          value={text}
          maxLength={4000}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          placeholder={"close > ema(close, 50)\nweekly ema(weekly close, 13) > weekly ema(weekly close, 26)\nRSI (14) between 50 and 75\nclose >= 0.75 * 52 week high"}
        />
      </div>
      <div className="scr-add-row">
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        <button type="button" className="button" disabled={reading !== null} onClick={() => fileRef.current?.click()}>
          <ImageUp size={15} strokeWidth={2} aria-hidden="true" />
          {reading !== null ? `Reading… ${Math.round(reading * 100)}%` : "Read a screenshot"}
        </button>
        <div className="seg" role="radiogroup" aria-label="Exchange">
          {(["NSE", "BSE"] as const).map((x) => (
            <button key={x} type="button" role="radio" aria-checked={exchange === x} className="seg-btn" onClick={() => setExchange(x)}>
              {x}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="button primary"
          disabled={demo || busy || !preview?.ok || !name.trim()}
          onClick={() =>
            start(async () => {
              const r = await saveScreener({ name, note, text, exchange });
              setMsg({ ok: r.ok, text: r.message });
              if (r.ok) {
                setName("");
                setNote("");
                setText("");
                onSaved();
              }
            })
          }
        >
          Save screener
        </button>
      </div>
      {msg && (
        <p className={msg.ok ? "field-hint" : "field-hint scr-bad"} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </p>
      )}
      {preview && (
        <div className="scr-preview" aria-live="polite">
          <strong>LuxBoom understood</strong>
          {preview.lines.length ? (
            <ul>
              {preview.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          ) : (
            <p className="admin-hint">Nothing yet.</p>
          )}
          {preview.skipped.length > 0 && (
            <>
              <strong className="scr-bad">Skipped (not understood or no data yet)</strong>
              <ul className="scr-skipped">
                {preview.skipped.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
