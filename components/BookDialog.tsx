"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { bookFolders, FOLDERS, MAX_FOLDER, MAX_NOTE } from "@/lib/model-book";
import { useModalFocus } from "@/lib/use-modal-focus";
import "./model-book.css";

export type BookForm = { folder: string; note: string; shared: boolean; day: string };

/** Save a chart to the Model Book, or change one there: its folder, its note and (saving) its day. */
export function BookDialog({
  title,
  start,
  days,
  demo,
  isAdmin,
  onSave,
  onClose,
}: {
  title: string;
  start: BookForm;
  /** Saving from a chart: the first and last day it has. Left out: the day stays as saved. */
  days?: { min: string; max: string };
  demo: boolean;
  isAdmin: boolean;
  onSave: (form: BookForm) => Promise<void>;
  onClose: () => void;
}) {
  const panel = useRef<HTMLFormElement>(null);
  useModalFocus(true, panel);
  const [form, setForm] = useState(start);
  const [folders, setFolders] = useState(FOLDERS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    bookFolders(demo).then(
      (used) => live && setFolders([...new Set([...used, ...FOLDERS])]),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [demo]);

  useEffect(() => {
    // Caught before the page's own keys: Escape closes this, not the chart's replay or drawing under it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const folder = form.folder.trim();
    if (!folder) return setError("Pick a folder, or type a new one.");
    setBusy(true);
    setError(null);
    try {
      await onSave({ ...form, folder, note: form.note.trim() });
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="share-dialog book-dialog" role="dialog" aria-modal="true" aria-labelledby="book-title">
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- keeps typing from reaching the chart's shortcuts */}
      <form className="share-panel book-form" ref={panel} onSubmit={save} onKeyDown={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h2 id="book-title">{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {days && (
          <label className="book-field">
            <span>Day to study</span>
            <input type="date" required min={days.min} max={days.max} value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} />
          </label>
        )}
        <div className="book-field">
          <label htmlFor="book-folder">Folder</label>
          <input id="book-folder" type="text" maxLength={MAX_FOLDER} autoComplete="off" value={form.folder} onChange={(e) => setForm({ ...form, folder: e.target.value })} />
          <div className="book-folders" role="group" aria-label="Folders">
            {folders.map((f) => (
              <button key={f} type="button" className="chip" aria-pressed={form.folder.trim() === f} onClick={() => setForm({ ...form, folder: f })}>
                {f}
              </button>
            ))}
          </div>
        </div>
        <label className="book-field">
          <span>Note</span>
          <textarea rows={4} maxLength={MAX_NOTE} placeholder="What made it work, or not?" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </label>
        {isAdmin && (
          <label className="book-share">
            <input type="checkbox" checked={form.shared} onChange={(e) => setForm({ ...form, shared: e.target.checked })} />
            Share with all members as an example
          </label>
        )}
        {error && (
          <p className="form-msg error" role="alert">
            {error}
          </p>
        )}
        <div className="book-actions">
          {days && (
            <Link href="/model-book" className="button">
              Open Model Book
            </Link>
          )}
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
