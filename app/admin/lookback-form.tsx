"use client";

import { useActionState, useEffect } from "react";
import { saveLookback } from "./actions";

export function LookbackForm({ days, demo, onSaved }: { days: number; demo: boolean; onSaved?: () => void }) {
  const [state, action, pending] = useActionState(saveLookback, null);
  useEffect(() => {
    if (state?.ok) onSaved?.();
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form action={action}>
      <div className="setting">
        <div className="field">
          <label htmlFor="days">Days of history</label>
          <input id="days" name="days" type="number" min={7} max={365} step={1} defaultValue={days} inputMode="numeric" required />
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
