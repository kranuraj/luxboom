"use client";

import { useActionState, useEffect, useState } from "react";
import { saveRsBenchmark, setRsVisible } from "@/app/admin/actions";
import { RS_BENCHMARKS } from "@/lib/rs";
import "./admin-themes.css";

type Props = {
  demo: boolean;
  visible: boolean;
  benchmark: { symbol: string; name: string };
  onSettingsSaved: () => void;
};

/** Admin → RS: the benchmark the RS line is measured against, and whether members see the tab. */
export function AdminRs({ demo, visible, benchmark, onSettingsSaved }: Props) {
  const preset = RS_BENCHMARKS.find((b) => b.symbol === benchmark.symbol);
  const [choice, setChoice] = useState<string>(preset ? preset.symbol : "other");
  const [otherSymbol, setOtherSymbol] = useState(preset ? "" : benchmark.symbol);
  const [otherName, setOtherName] = useState(preset ? "" : benchmark.name);
  const [state, action, pending] = useActionState(saveRsBenchmark, null);
  const [shown, setShown] = useState(visible);
  const [savingVisible, setSavingVisible] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => setShown(visible), [visible]);
  useEffect(() => {
    if (state?.ok) onSettingsSaved();
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const picked = choice === "other" ? { symbol: otherSymbol.trim(), name: otherName.trim() } : RS_BENCHMARKS.find((b) => b.symbol === choice)!;

  const toggleVisible = async (next: boolean) => {
    setShown(next);
    setSavingVisible(true);
    const result = await setRsVisible(next);
    setSavingVisible(false);
    setNotice(result);
    if (result.ok) onSettingsSaved();
    else setShown(!next);
  };

  return (
    <div className="admin-themes">
      <section className="admin-panel" aria-labelledby="rs-admin-title">
        <div className="themes-admin-head">
          <div>
            <h2 id="rs-admin-title">RS</h2>
            <p className="admin-hint">
              The Strength list (RS) measures every stock against a benchmark index, as in the LuxRS indicator. Currently{" "}
              <strong>
                {benchmark.name} ({benchmark.symbol})
              </strong>
              .
            </p>
          </div>
          <label className="themes-visible">
            <input type="checkbox" checked={shown} onChange={(e) => void toggleVisible(e.target.checked)} disabled={demo || savingVisible} />
            <span>
              Show the Strength list to members
              <span className="themes-visible-sub">Admins always see it.</span>
            </span>
          </label>
        </div>
        {notice && notice.message && (
          <p className={notice.ok ? "form-msg" : "form-msg error"} role={notice.ok ? "status" : "alert"}>
            {notice.message}
          </p>
        )}
      </section>

      <section className="admin-panel" aria-labelledby="rs-benchmark-title">
        <h2 id="rs-benchmark-title">Benchmark</h2>
        <p className="admin-hint">
          Takes effect at the next scan. If the symbol can&apos;t be downloaded, the scan falls back to Nifty 500.
        </p>
        <form action={action} className="rs-benchmark-form">
          <fieldset className="rs-benchmark-options">
            <legend className="sr-only">Benchmark index</legend>
            {RS_BENCHMARKS.map((b) => (
              <label key={b.symbol} className="rs-benchmark-option">
                <input type="radio" name="choice" value={b.symbol} checked={choice === b.symbol} onChange={() => setChoice(b.symbol)} disabled={demo} />
                <span>
                  {b.name}
                  <span className="rs-benchmark-symbol">{b.symbol}</span>
                </span>
              </label>
            ))}
            <label className="rs-benchmark-option">
              <input type="radio" name="choice" value="other" checked={choice === "other"} onChange={() => setChoice("other")} disabled={demo} />
              <span>
                Other index
                <span className="rs-benchmark-symbol">Any Yahoo Finance symbol</span>
              </span>
            </label>
          </fieldset>

          {choice === "other" && (
            <div className="rs-benchmark-other">
              <div className="field">
                <label htmlFor="rs-symbol">Yahoo Finance symbol</label>
                <input
                  id="rs-symbol"
                  type="text"
                  value={otherSymbol}
                  onChange={(e) => setOtherSymbol(e.target.value)}
                  placeholder="e.g. ^NSEMDCP50"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={31}
                  aria-describedby="rs-symbol-hint"
                  disabled={demo}
                />
                <span className="field-hint" id="rs-symbol-hint">
                  Index symbols start with ^. Look them up on finance.yahoo.com.
                </span>
              </div>
              <div className="field">
                <label htmlFor="rs-name">Name</label>
                <input id="rs-name" type="text" value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder="e.g. Nifty Midcap 50" maxLength={40} disabled={demo} />
              </div>
            </div>
          )}

          <input type="hidden" name="symbol" value={picked.symbol} />
          <input type="hidden" name="name" value={picked.name} />
          {state && (
            <p className={state.ok ? "form-msg" : "form-msg error"} role={state.ok ? "status" : "alert"}>
              {state.message}
            </p>
          )}
          <button
            type="submit"
            className="button primary"
            disabled={demo || pending || (picked.symbol === benchmark.symbol && picked.name === benchmark.name)}
          >
            {pending ? "Saving…" : "Save benchmark"}
          </button>
        </form>
      </section>
    </div>
  );
}
