"use client";

import { useActionState, useEffect, useState } from "react";
import type { ChartLink } from "@/lib/config";
import { saveChartLinks, setMiniLuxSuper } from "./actions";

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

/** On / off for everyone: LuxSuper's channel in the screeners' small charts (grid view). */
export function MiniLuxSuperToggle({ on, demo }: { on: boolean; demo: boolean }) {
  const [value, setValue] = useState(on);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  useEffect(() => setValue(on), [on]);
  return (
    <div>
      <div className="setting">
        <label className="toggle">
          <input
            type="checkbox"
            checked={value}
            disabled={busy || demo}
            onChange={async (e) => {
              const next = e.target.checked;
              setValue(next);
              setBusy(true);
              const r = await setMiniLuxSuper(next);
              setBusy(false);
              if (!r.ok) setValue(!next);
              setMsg(r);
            }}
          />
          <span>LuxSuper channel in the small charts (grid view)</span>
        </label>
      </div>
      {msg && (
        <p className={msg.ok ? "form-msg" : "form-msg error"} role={msg.ok ? "status" : "alert"}>
          {msg.message}
        </p>
      )}
    </div>
  );
}
