"use client";

// Short messages after an action ("Added TCS to Watchlist"), gone after a few seconds; one can
// carry an action such as Undo.
export type Toast = { id: number; text: string; tone: "ok" | "error"; action?: { label: string; run: () => void } };

let toasts: Toast[] = [];
let seq = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function toast(text: string, opts: { tone?: "ok" | "error"; action?: Toast["action"]; ms?: number } = {}) {
  const t: Toast = { id: ++seq, text, tone: opts.tone ?? "ok", action: opts.action };
  toasts = [...toasts.slice(-2), t];
  emit();
  window.setTimeout(() => dismiss(t.id), opts.ms ?? (opts.action ? 4500 : 2600));
}
export function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}
export function subscribeToasts(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
export const getToasts = () => toasts;
