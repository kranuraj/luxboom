"use client";

import { useActionState, useEffect } from "react";
import { ALL_EXCHANGES } from "@/lib/config";
import type { Exchange } from "@/lib/types";
import { saveExchanges } from "./actions";

export function ExchangesForm({ exchanges, demo, onSaved }: { exchanges: Exchange[]; demo: boolean; onSaved?: () => void }) {
  const [state, action, pending] = useActionState(saveExchanges, null);
  useEffect(() => {
    if (state?.ok) onSaved?.();
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form action={action}>
      <div className="setting">
        <div className="toggles" role="group" aria-label="Exchanges shown to members">
          {ALL_EXCHANGES.map((ex) => (
            <label key={ex} className="toggle">
              <input type="checkbox" name={ex} defaultChecked={exchanges.includes(ex)} />
              <span>{ex}</span>
            </label>
          ))}
        </div>
        <button type="submit" className="button primary" disabled={pending || demo}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      {state && (
        <p className={state.ok ? "form-msg" : "form-msg error"} role={state.ok ? "status" : "alert"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
