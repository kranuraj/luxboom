"use client";

import { useActionState, useEffect } from "react";
import type { ChartLink } from "@/lib/config";
import { saveChartLinks } from "./actions";

const LABELS: Record<ChartLink, string> = { lux: "LuxChart", tv: "TradingView" };

export function ChartLinksForm({ links, demo, onSaved }: { links: ChartLink[]; demo: boolean; onSaved?: () => void }) {
  const [state, action, pending] = useActionState(saveChartLinks, null);
  useEffect(() => {
    if (state?.ok) onSaved?.();
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form action={action}>
      <div className="setting">
        <div className="toggles" role="group" aria-label="Charts members can open">
          {(Object.keys(LABELS) as ChartLink[]).map((c) => (
            <label key={c} className="toggle">
              <input type="checkbox" name={c} defaultChecked={links.includes(c)} />
              <span>{LABELS[c]}</span>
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
