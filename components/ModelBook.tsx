"use client";

import Link from "next/link";
import { Pencil, Play, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BookDialog, type BookForm } from "@/components/BookDialog";
import { StockLogo } from "@/components/StockLogo";
import { bookDate, bookUrl, canEdit, changeBook, listBook, removeFromBook, UNIT, type BookEntry, type BookPic } from "@/lib/model-book";
import { useKept } from "@/lib/kept";
import { toast } from "@/lib/toast";
import "./model-book.css";

const ALL = "";
const EXAMPLES = "\u0000examples"; // never a folder's name

/** The Model Book page: saved charts by folder; opening one shows it as it stood that day, ready to play forward. */
export function ModelBook({ demo, isAdmin }: { demo: boolean; isAdmin: boolean }) {
  const [list, setList] = useState<BookEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useKept<string>("book.folder", ALL);
  const [editing, setEditing] = useState<BookEntry | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const closeEdit = useCallback(() => setEditing(null), []);

  const load = useCallback(() => {
    setError(null);
    listBook(demo).then(setList, (e: Error) => setError(e.message));
  }, [demo]);
  useEffect(load, [load]);

  const folders = useMemo(() => {
    const count = new Map<string, number>();
    for (const e of list ?? []) count.set(e.folder, (count.get(e.folder) ?? 0) + 1);
    return [...count].sort((a, b) => a[0].localeCompare(b[0]));
  }, [list]);
  const examples = (list ?? []).filter((e) => e.shared).length;
  // A folder that has gone (its last chart moved or removed): everything.
  const folder = picked === EXAMPLES ? (examples ? picked : ALL) : folders.some(([f]) => f === picked) ? picked : ALL;
  const shown = (list ?? []).filter((e) => folder === ALL || (folder === EXAMPLES ? e.shared : e.folder === folder));

  const save = async (form: BookForm) => {
    if (!editing) return;
    const change = { folder: form.folder, note: form.note, shared: form.shared };
    await changeBook(demo, editing.id, change);
    setList((l) => l?.map((e) => (e.id === editing.id ? { ...e, ...change } : e)) ?? l);
    toast("Saved");
  };
  const remove = async (e: BookEntry) => {
    try {
      await removeFromBook(demo, e.id);
      setList((l) => l?.filter((x) => x.id !== e.id) ?? l);
      toast(`${e.symbol} removed`);
    } catch (err) {
      toast((err as Error).message, { tone: "error" });
    }
    setRemoving(null);
  };

  if (error) {
    return (
      <div className="book-empty" role="alert">
        <p>{error}</p>
        <button type="button" className="button" onClick={load}>
          Try again
        </button>
      </div>
    );
  }
  if (!list) return <div className="skeleton-row" role="status" aria-label="Loading" />;
  if (list.length === 0) {
    return (
      <div className="book-empty">
        <p>
          <strong>Your Model Book is empty.</strong>
        </p>
        <p>Open any chart and press the book button (on phones: ⋯, then Model Book). Pick the day, a folder and what you learned from it.</p>
      </div>
    );
  }

  return (
    <>
      <div className="chips book-chips" role="group" aria-label="Folders">
        <button type="button" className="chip" aria-pressed={folder === ALL} onClick={() => setPicked(ALL)}>
          All {list.length}
        </button>
        {folders.map(([f, n]) => (
          <button key={f} type="button" className="chip" aria-pressed={folder === f} onClick={() => setPicked(f)}>
            {f} {n}
          </button>
        ))}
        {examples > 0 && (
          <button type="button" className="chip" aria-pressed={folder === EXAMPLES} onClick={() => setPicked(EXAMPLES)}>
            LuxBoom examples {examples}
          </button>
        )}
      </div>
      <ul className="book-grid" aria-label="Saved charts">
        {shown.map((e) => (
          <li key={e.id} className="book-card">
            <Link href={bookUrl(e)} prefetch={false} className="book-open" aria-label={`Open ${e.symbol} on ${bookDate(e.day)}`}>
              <Pic pic={e.pic} />
            </Link>
            <div className="book-body">
              <div className="book-head">
                <StockLogo symbol={e.symbol} size={22} />
                <strong>{e.symbol}</strong>
                <span className="book-day">
                  {bookDate(e.day)}
                  {e.tf !== "D" && (e.tf === "W" ? " · weekly" : " · monthly")}
                </span>
              </div>
              <p className="book-tags">
                <span className="book-tag">{e.folder}</span>
                {e.shared && <span className="book-tag shared">LuxBoom example</span>}
              </p>
              {e.note && <p className="book-note">{e.note}</p>}
              <p className="book-after">
                {e.seen > 0 && e.best != null && e.worst != null ? (
                  <>
                    Next {e.seen} {UNIT[e.tf]}: best <strong className="up">+{e.best.toFixed(1)}%</strong>, worst{" "}
                    <strong className={e.worst < 0 ? "down" : undefined}>
                      {e.worst < 0 ? "−" : ""}
                      {Math.abs(e.worst).toFixed(1)}%
                    </strong>
                  </>
                ) : (
                  "What happened next fills in when you open it later"
                )}
              </p>
              {removing === e.id ? (
                <div className="book-row" role="group" aria-label={`Remove ${e.symbol}?`}>
                  <span>Remove it?</span>
                  <button type="button" className="button danger" onClick={() => remove(e)}>
                    Remove
                  </button>
                  <button type="button" className="button" onClick={() => setRemoving(null)}>
                    Keep
                  </button>
                </div>
              ) : (
                <div className="book-row">
                  <Link href={bookUrl(e)} prefetch={false} className="button">
                    <Play size={14} aria-hidden="true" /> Study
                  </Link>
                  {canEdit(e, isAdmin) && (
                    <>
                      <button type="button" className="icon-button" aria-label={`Edit ${e.symbol}`} title="Edit" onClick={() => setEditing(e)}>
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button type="button" className="icon-button" aria-label={`Remove ${e.symbol}`} title="Remove" onClick={() => setRemoving(e.id)}>
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      {editing && <BookDialog title={`${editing.symbol}, ${bookDate(editing.day)}`} start={editing} demo={demo} isAdmin={isAdmin} onSave={save} onClose={closeEdit} />}
    </>
  );
}

/** Small candles; the ones after the saved day sit behind a light shade. */
function Pic({ pic }: { pic: BookPic | null }) {
  if (!pic) return <span className="book-pic" />;
  const n = pic.b.length / 4;
  const step = 300 / n;
  const y = (v: number) => 114 - (v / 999) * 108;
  return (
    <svg className="book-pic" viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true">
      <rect className="book-later" x={(pic.at + 1) * step} y="0" width={300 - (pic.at + 1) * step} height="120" />
      {Array.from({ length: n }, (_, i) => {
        const [o, h, l, c] = pic.b.slice(i * 4, i * 4 + 4);
        const x = i * step;
        return (
          <g key={i} className={c >= o ? "up" : "down"}>
            <line x1={x + step / 2} x2={x + step / 2} y1={y(h)} y2={y(l)} />
            <rect x={x + step * 0.15} width={step * 0.7} y={y(Math.max(o, c))} height={Math.max(1, y(Math.min(o, c)) - y(Math.max(o, c)))} />
          </g>
        );
      })}
      <line className="book-cut" x1={(pic.at + 1) * step} x2={(pic.at + 1) * step} y1="0" y2="120" />
    </svg>
  );
}
