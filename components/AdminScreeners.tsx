"use client";

import Link from "next/link";
import { ArrowLeft, ImageUp } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { previewScreener, saveScreener, type Preview } from "@/app/admin/screeners/actions";
import { SiteFooter } from "@/components/SiteFooter";
import { PagePhoneNav } from "@/components/PagePhoneNav";
import { TopBar } from "@/components/TopBar";
import { loadMe, readMeSnapshot, type Me } from "@/lib/client-data";
import "./admin-screeners.css";

export type ScreenerRow = {
  id: number;
  name: string;
  note: string;
  rule: string;
  builtin: string | null;
  exchange: "NSE" | "BSE";
  enabled: boolean;
  /** Shown on members' Scan tab (supabase/scan-members.sql). */
  members?: boolean;
  position: number;
  last_run: string | null;
  last_count: number | null;
  last_error: string | null;
};

/** Admin → Screeners: make a new screener here; its stocks show on the Scan tab. */
export function AdminScreeners({ demo }: { demo: boolean }) {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    void loadMe(demo).then(setMe).catch(() => undefined);
  }, [demo]);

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
        <AddScreener demo={demo} onSaved={() => undefined} />
        <p className="admin-hint">
          Saved screeners show on the <Link href="/?tab=scan">Scans list</Link>, one chip each, after the next scan.
        </p>
        <SiteFooter />
      </main>
      <PagePhoneNav all />
    </>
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
