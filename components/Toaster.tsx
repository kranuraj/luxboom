"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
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
          <span>{t.text}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
