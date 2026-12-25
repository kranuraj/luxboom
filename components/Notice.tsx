"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Info, X } from "lucide-react";

// Messages at the top of the page that a member can close. A closed one stays closed on this
// device; its id says which message it was, so the next holiday (or the next late update) shows again.

const KEY = "lb_closed_notices";
const KEEP = 20;
const listeners = new Set<() => void>();
/** Closed since the page opened: closing still works when the browser blocks storage. */
let here: string[] = [];

function closedIds(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return [...here, ...(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [])];
  } catch {
    return here;
  }
}

function close(id: string) {
  const ids = [...new Set([id, ...closedIds()])].slice(0, KEEP);
  here = ids;
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Storage is blocked: it stays closed until the page is reloaded.
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange); // closed in another tab
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function Notice({ id, role, children }: { id: string; role?: "status" | "alert"; children: ReactNode }) {
  const closed = useSyncExternalStore(subscribe, () => closedIds().includes(id), () => false);
  if (closed) return null;
  return (
    <div className="notice">
      <Info size={15} strokeWidth={1.75} aria-hidden="true" />
      <span role={role}>{children}</span>
      <button type="button" className="notice-close" aria-label="Close this message" onClick={() => close(id)}>
        <X size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
