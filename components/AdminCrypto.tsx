"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { cryptoPaper } from "@/app/admin/crypto-actions";
import { TableLoader } from "@/components/TableLoader";
import { PAPER, PAPER_COINS, PAPER_START, paperRun, type PaperRun } from "@/lib/crypto-paper";

type Row = { name: string; run: PaperRun | null };
const DAY = 86_400_000;
const pct = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "");
const rupees = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const usd = (v: number) => `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const date = (t: number) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** Demo: made-up prices that swing above and below their average. */
function sample(): Row[] {
  const today = Math.floor(Date.now() / DAY) * DAY;
  return PAPER_COINS.map(({ name }, k) => {
    const close = Array.from({ length: 260 }, (_, i) => (k ? 2000 : 50_000) * (1 + 0.25 * Math.sin(i / 22 + k) + i / 900));
    const days = { time: close.map((_, i) => today - (259 - i) * DAY), open: close.map((c, i) => close[i - 1] ?? c), close };
    return { name, run: paperRun(days, today - 200 * DAY, Date.now()) };
  });
}

/** Admin → Lab → Crypto paper trading (lib/crypto-paper.ts): pretend money, no orders. */
export function AdminCrypto({ demo }: { demo: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    if (demo) return setRows(sample());
    const res = await cryptoPaper().catch(() => ({ ok: false as const, message: "Couldn't load the paper trades. Try again in a moment." }));
    if (res.ok) setRows(res.runs);
    else {
      setRows((r) => r ?? []);
      setError(res.message);
    }
  }, [demo]);
  useEffect(() => void load(), [load]);

  const ready = (rows ?? []).flatMap((r) => (r.run ? [{ name: r.name, run: r.run }] : []));
  const started = ready.some((r) => r.run.started);
  const trades = ready.flatMap((r) => r.run.trades.map((t) => ({ ...t, name: r.name }))).sort((a, b) => b.bought - a.bought);
  return (
    <section className="admin-panel lab" aria-labelledby="crypto-title" style={{ marginTop: 40 }}>
      <div className="terms-admin-head">
        <div>
          <h2 id="crypto-title">Crypto paper trading</h2>
          <p className="admin-hint">
            Pretend money only: no order is ever placed. The rule: hold the coin while its last finished daily close is above its{" "}
            {PAPER.days}-day average, otherwise stay out. Checked once a day at 5:30 am IST, with {PAPER.fee * 100}% cost on every buy and
            sell, and {rupees(PAPER.cash)} per coin. {demo ? "Sample prices." : `The record starts on ${date(PAPER_START)}.`}
          </p>
        </div>
        <button type="button" className="button" onClick={() => void load()}>
          <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
          Refresh
        </button>
      </div>
      {error && <p className="notice" role="status">{error}</p>}
      {rows === null ? (
        <TableLoader label="Loading the paper trades" />
      ) : (
        ready.length > 0 && (
          <>
            <div className="terms-log-scroll">
              <table className="terms-log lab-table">
                <thead>
                  <tr>
                    <th scope="col">Coin</th>
                    <th scope="col">Rule says</th>
                    <th scope="col" className="num">Price</th>
                    <th scope="col" className="num">{PAPER.days}-day average</th>
                    <th scope="col" className="num">Value now</th>
                    <th scope="col" className="num">Return</th>
                    <th scope="col" className="num">After tax</th>
                    <th scope="col" className="num">Just holding</th>
                    <th scope="col" className="num">Worst fall</th>
                  </tr>
                </thead>
                <tbody>
                  {ready.map(({ name, run }) => (
                    <tr key={name}>
                      <td><strong>{name}</strong></td>
                      <td className="nowrap">{run.above ? "Hold" : "Stay out"}</td>
                      <td className="num">{usd(run.price)}</td>
                      <td className="num">{usd(run.average)}</td>
                      <td className="num">{rupees(run.value)}</td>
                      <td className={`num ${tone(run.ret)}`}>{pct(run.ret)}</td>
                      <td className={`num ${tone(run.afterTax)}`}>{pct(run.afterTax)}</td>
                      <td className={`num ${tone(run.hold)}`}>{pct(run.hold)}</td>
                      <td className="num">{run.worst ? `−${run.worst.toFixed(1)}%` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="admin-hint">
              {!started && `The first check is on ${date(PAPER_START)} at 5:30 am IST. `}
              After tax is an estimate: 30% plus cess on each winning trade, no relief for losses, 1% TDS left out. Returns follow the US
              dollar price, not the rupee. Judge it after several months, not weeks: in past prices only about 1 trade in 4 won.
            </p>
            {trades.length > 0 && (
              <>
                <h3 className="lab-sub">Paper trades</h3>
                <div className="terms-log-scroll">
                  <table className="terms-log lab-table">
                    <thead>
                      <tr>
                        <th scope="col">Coin</th>
                        <th scope="col">Bought</th>
                        <th scope="col" className="num">At</th>
                        <th scope="col">Sold</th>
                        <th scope="col" className="num">At</th>
                        <th scope="col" className="num">Return</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trades.map((t) => (
                        <tr key={`${t.name}-${t.bought}`}>
                          <td><strong>{t.name}</strong></td>
                          <td className="nowrap">{date(t.bought)}</td>
                          <td className="num">{usd(t.buy)}</td>
                          <td className="nowrap">{t.sold === null ? "Still open" : date(t.sold)}</td>
                          <td className="num">{usd(t.sell)}</td>
                          <td className={`num ${tone(t.ret)}`}>{pct(t.ret)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )
      )}
    </section>
  );
}
