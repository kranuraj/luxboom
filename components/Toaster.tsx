"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { dismiss, getToasts, subscribeToasts } from "@/lib/toast";

const none: never[] = [];

/** The page's toasts: bottom centre, above everything. */
export function Toaster() {
  const list = useSyncExternalStore(subscribeToasts, getToasts, () => none);
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          {t.tone === "error" ? <CircleAlert size={16} strokeWidth={2} aria-hidden="true" /> : <CircleCheck size={16} strokeWidth={2} aria-hidden="true" />}
          <span className="toast-text" title={t.text}>
            {t.text}
          </span>
          {t.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" className="toast-close" aria-label="Close" onClick={() => dismiss(t.id)}>
            <X size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
