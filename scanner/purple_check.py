"""Purple check: our GD Breakouts (purple candle + diamond) against TradingView's Pine Screener.

Runs the live signal engine over every NSE stock, exactly as the scan does, but writes nothing to the
database. It lists every GD Breakout (and GD) in the last LOOKBACK sessions, then, when Pine Screener
exports are present in scanner/pine-results/*.csv (one row per stock; a "Symbol" or "symbol" column,
optionally a date column), compares the two lists and explains each stock Pine found that we didn't:

  not-in-universe  the stock isn't in our NSE list (series other than EQ / BE, SME, BSE-only, ...)
  no-data          Yahoo returned no or too few candles
  dot-only         our engine sees the GD but no breakout in the window
  date-differs     our breakout is outside the window Pine used
  engine-none      our engine finds neither a GD nor a breakout in the window

Results: the run's summary page, plus purple-check.csv and pine-compare.csv as a downloadable artifact.
"""

from __future__ import annotations

import csv
import glob
import os
import re
import sys
from collections import Counter
from pathlib import Path

import pandas as pd

import scan  # the live engine, universe and downloader (nothing is written)

LOOKBACK = int(os.environ.get("LOOKBACK", "10"))
OUT = Path(os.environ.get("OUT_DIR", "out"))
SUMMARY = os.environ.get("GITHUB_STEP_SUMMARY")


def say(text: str = "") -> None:
    print(text)
    if SUMMARY:
        with open(SUMMARY, "a") as f:
            f.write(text + "\n")


def pine_symbols() -> dict[str, str | None]:
    """Symbol -> date (YYYY-MM-DD or None) from every Pine Screener export in pine-results/."""
    found: dict[str, str | None] = {}
    for path in sorted(glob.glob(str(Path(__file__).with_name("pine-results") / "*.csv"))):
        df = pd.read_csv(path)
        cols = {c.lower().strip(): c for c in df.columns}
        sym_col = cols.get("symbol") or cols.get("ticker") or df.columns[0]
        date_col = next((cols[c] for c in cols if "date" in c or c == "time"), None)
        for _, row in df.iterrows():
            raw = str(row[sym_col]).strip().upper()
            sym = re.sub(r"^(NSE|BSE):", "", raw).split()[0]
            if not sym or sym == "NAN":
                continue
            # Exports without a date column are from the latest session (Pine Screener reads the last candle).
            day = os.environ.get("PINE_DAY") or None
            if date_col is not None and pd.notna(row[date_col]):
                try:
                    day = pd.Timestamp(row[date_col]).strftime("%Y-%m-%d")
                except Exception:  # noqa: BLE001
                    day = None
            found[sym] = day
    return found


def main() -> int:
    OUT.mkdir(exist_ok=True)
    universe = scan._nse_list()
    names = {s: n for s, n, _ in universe}
    symbols = sorted(names)
    say(f"## Purple check · NSE · last {LOOKBACK} sessions")
    say(f"Universe: **{len(symbols)}** NSE stocks (main board EQ / BE and SME SM / ST), as in the scan.")

    data: dict[str, pd.DataFrame] = {}
    if os.environ.get("PRICE_SOURCE") == "nse":
        # NSE's own end-of-day files, three years back (split / bonus adjusted).
        import datetime as dt
        import nse_prices
        today = dt.date.today()
        hist = nse_prices.history(today - dt.timedelta(days=3 * 365), today)
        # The live scan's own path: NSE files, Yahoo for today's candle and for anything NSE lacks.
        stats = {"recent": 0, "full": 0, "nse": 0, "today": 0}
        for start in range(0, len(symbols), scan.BATCH):
            data.update(scan.nse_batch(symbols[start : start + scan.BATCH], hist, today, {}, None, stats))
        say(f"Scan path: {stats['nse']} from NSE's files, {stats['today']} with today's candle from Yahoo, {stats['full']} from Yahoo only.")
        say(f"Price source: **NSE end-of-day files** ({len(hist)} symbols in the files).")
    else:
        for start in range(0, len(symbols), scan.BATCH):
            data.update(scan.download(symbols[start : start + scan.BATCH], ".NS"))
            print(f"downloaded {min(start + scan.BATCH, len(symbols))}/{len(symbols)}", flush=True)
        # Second pass for anything missing (Yahoo sometimes refuses a burst), in small batches with pauses.
        import time
        missing = [x for x in symbols if x not in data]
        for start in range(0, len(missing), 25):
            time.sleep(3)
            data.update(scan.download(missing[start : start + 25], ".NS"))
        say("Price source: **Yahoo**.")
    sme = {x for x in symbols if x not in {m for m, _, _ in scan._nse_main_list()}}
    say(f"SME stocks: {len(sme)}, with candles: {len(sme & set(data))}.")
    say(f"Candles downloaded for **{len(data)}** of {len(symbols)} ({len(symbols) - len(data)} with no or too few candles).")

    # The last LOOKBACK trading days in the data (by the reference index's calendar).
    ref = scan.download(["^NSEI"], "").get("^NSEI")
    days = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in ref.index][-LOOKBACK:]
    window = set(days)

    rows = []
    per_dot = Counter()
    ours_bo: dict[str, list[str]] = {}
    ours_dot: dict[str, list[str]] = {}
    for sym, df in data.items():
        dates = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index]
        o = [scan.to_float(v) for v in df["Open"]]
        h = [scan.to_float(v) for v in df["High"]]
        c = [scan.to_float(v) for v in df["Close"]]
        v = [scan.to_float(x) for x in df["Volume"]]
        for s in scan.find_signals(o, h, c, v):
            day = dates[s.index]
            if s.kind == "breakout":
                per_dot[(sym, s.dot_index)] += 1
            if day not in window:
                continue
            (ours_bo if s.kind == "breakout" else ours_dot).setdefault(sym, []).append(day)
            rows.append({"symbol": sym, "kind": s.kind, "date": day, "gd_date": dates[s.dot_index] if s.kind == "breakout" else ""})

    # ── The Pine indicator's own rule (LuxBoom V5.02), rebuilt independently ─────────
    # GD: MACD line (EMA 12 − EMA 26) crosses over its 9-bar SMA. Breakout: the first candle after the
    # LATEST GD that closes above that GD's high and is green (close > open); a new GD resets it.
    def pine_signals(o, h, c):
        e12, e26 = scan._engine.ema(c, 12), scan._engine.ema(c, 26)
        x1 = [a - b for a, b in zip(e12, e26)]
        x2 = scan._engine.sma(x1, 9)
        gd, bo = [], []
        level, gbar, broken = None, None, False
        for i in range(1, len(c)):
            ok = all(v == v for v in (x1[i], x2[i], x1[i - 1], x2[i - 1]))
            if ok and x1[i] > x2[i] and x1[i - 1] <= x2[i - 1]:
                gd.append(i)
                level, gbar, broken = h[i], i, False
            if level is not None and not broken and i > gbar and c[i] > level and c[i] > o[i]:
                bo.append(i)
                broken = True
        return gd, bo

    same_gd = diff_gd = same_bo = diff_bo = 0
    pine_bo: dict[str, set] = {}
    samples = []
    for sym, df in data.items():
        dates = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index]
        o = [scan.to_float(v) for v in df["Open"]]
        h = [scan.to_float(v) for v in df["High"]]
        c = [scan.to_float(v) for v in df["Close"]]
        v = [scan.to_float(x) for x in df["Volume"]]
        sigs = scan.find_signals(o, h, c, v)
        e_gd = {x.index for x in sigs if x.kind != "breakout"}
        e_bo = {x.index for x in sigs if x.kind == "breakout"}
        p_gd, p_bo = pine_signals(o, h, c)
        same_gd += len(e_gd & set(p_gd)); diff_gd += len(e_gd ^ set(p_gd))
        same_bo += len(e_bo & set(p_bo)); diff_bo += len(e_bo ^ set(p_bo))
        if e_bo ^ set(p_bo) and len(samples) < 12:
            only_e = sorted(dates[i] for i in e_bo - set(p_bo))[-2:]
            only_p = sorted(dates[i] for i in set(p_bo) - e_bo)[-2:]
            samples.append(f"{sym}: engine-only {only_e or '-'}, pine-only {only_p or '-'}")
        for i in p_bo:
            if dates[i] in window:
                pine_bo.setdefault(dates[i], set()).add(sym)

    say("\n### Engine vs the Pine indicator's rule (whole history, our Yahoo candles)")
    say(f"GDs: same **{same_gd}**, different {diff_gd}. Breakouts: same **{same_bo}**, different {diff_bo} ({same_bo / max(1, same_bo + diff_bo):.2%} agreement).")
    if samples:
        say("Examples: " + "; ".join(samples))
    say("\n| Day | Engine | Pine rule |\n|---|---|---|")
    for d in reversed(days):
        say(f"| {d} | {sum(d in x for x in ours_bo.values())} | {len(pine_bo.get(d, ()))} |")

    with open(OUT / "purple-check.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["symbol", "kind", "date", "gd_date"])
        w.writeheader()
        w.writerows(sorted(rows, key=lambda r: (r["date"], r["symbol"]), reverse=True))

    say(f"\nOur engine, {days[0]} to {days[-1]}: **{len(ours_bo)}** stocks with a GD Breakout, **{len(ours_dot)}** with a GD.")
    say("\n| Day | GD Breakouts | GDs |\n|---|---|---|")
    for d in reversed(days):
        say(f"| {d} | {sum(d in v for v in ours_bo.values())} | {sum(d in v for v in ours_dot.values())} |")
    multi = sum(1 for n in per_dot.values() if n > 1)
    say(f"\nGDs followed by more than one breakout candle (whole history): {multi}.")

    pine = pine_symbols()
    if not pine:
        say("\nNo Pine Screener exports in `scanner/pine-results/` yet: add them and push to compare.")
        return 0

    reasons = Counter()
    compare = []
    for sym, pday in sorted(pine.items()):
        if sym in ours_bo and (pday is None or pday in ours_bo[sym]):
            why = "match"
        elif sym not in names:
            why = "not-in-universe"
        elif sym not in data:
            why = "no-data"
        elif sym in ours_bo:
            why = "date-differs"
        elif sym in ours_dot:
            why = "dot-only"
        else:
            why = "engine-none"
        reasons[why] += 1
        compare.append({"symbol": sym, "pine_date": pday or "", "ours": ";".join(ours_bo.get(sym, [])), "result": why})
    extra = sorted(set(ours_bo) - set(pine))
    last_day = days[-1]
    say(f"\nOurs on {last_day} but not in Pine: " + (", ".join(sorted(x for x in ours_bo if last_day in ours_bo[x] and x not in pine)) or "none"))
    with open(OUT / "pine-compare.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["symbol", "pine_date", "ours", "result"])
        w.writeheader()
        w.writerows(compare)
        for sym in extra:
            w.writerow({"symbol": sym, "pine_date": "", "ours": ";".join(ours_bo[sym]), "result": "ours-only"})

    # Details for each stock Pine found and we didn't on that day.
    say("\n| Stock | Result | Our last GD | Our breakouts in window | Last candle |\n|---|---|---|---|---|")
    for r in compare:
        if r["result"] == "match":
            continue
        sym = r["symbol"]
        gd = ";".join(ours_dot.get(sym, [])) or "-"
        last = pd.Timestamp(data[sym].index[-1]).strftime("%Y-%m-%d") if sym in data else "-"
        say(f"| {sym} | {r['result']} | {gd} | {r['ours'] or '-'} | {last} |")
    # Candle-level detail for chosen stocks: their last GDs (with the high to beat) and recent candles.
    for sym in [x for x in os.environ.get("DETAIL", "").split(",") if x in data]:
        df = data[sym]
        dates = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index]
        o = [scan.to_float(v) for v in df["Open"]]; h = [scan.to_float(v) for v in df["High"]]
        c = [scan.to_float(v) for v in df["Close"]]; vv = [scan.to_float(x) for x in df["Volume"]]
        sigs = scan.find_signals(o, h, c, vv)
        gds = [x.index for x in sigs if x.kind != "breakout"][-2:]
        bos = [x.index for x in sigs if x.kind == "breakout"][-2:]
        say(f"\n**{sym}**: last GDs " + ", ".join(f"{dates[i]} (high {h[i]:.2f})" for i in gds) + "; last breakouts " + (", ".join(dates[i] for i in bos) or "-"))
        say("candles: " + "; ".join(f"{dates[i]} O {o[i]:.2f} H {h[i]:.2f} C {c[i]:.2f}" for i in range(len(c) - 8, len(c))))
    total = len(pine)
    say(f"\n### Against Pine Screener ({total} stocks)")
    say(f"Matched **{reasons['match']}** ({reasons['match'] / total:.1%}). Ours only: {len(extra)}.")
    say("\n| Result | Stocks |\n|---|---|")
    for why, n in reasons.most_common():
        say(f"| {why} | {n} |")
    for why in ("not-in-universe", "no-data", "dot-only", "engine-none", "date-differs"):
        syms = [r["symbol"] for r in compare if r["result"] == why]
        if syms:
            say(f"\n**{why}**: {', '.join(syms[:80])}{' …' if len(syms) > 80 else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
