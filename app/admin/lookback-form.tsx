"use client";

import { useActionState } from "react";
import { saveLookback } from "./actions";

export function LookbackForm({ days, demo }: { days: number; demo: boolean }) {
  const [state, action, pending] = useActionState(saveLookback, null);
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
