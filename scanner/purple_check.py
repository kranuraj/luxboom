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
            day = None
            if date_col is not None and pd.notna(row[date_col]):
                try:
                    day = pd.Timestamp(row[date_col]).strftime("%Y-%m-%d")
                except Exception:  # noqa: BLE001
                    day = None
            found[sym] = day
    return found


def main() -> int:
    if os.environ.get("SKIP_CHECK") == "1":
        return 0
    OUT.mkdir(exist_ok=True)
    universe = scan._nse_list()
    names = {s: n for s, n, _ in universe}
    symbols = sorted(names)
    say(f"## Purple check · NSE · last {LOOKBACK} sessions")
    say(f"Universe: **{len(symbols)}** NSE stocks (series EQ and BE), as in the live scan.")

    data: dict[str, pd.DataFrame] = {}
    for start in range(0, len(symbols), scan.BATCH):
        data.update(scan.download(symbols[start : start + scan.BATCH], ".NS"))
        print(f"downloaded {min(start + scan.BATCH, len(symbols))}/{len(symbols)}", flush=True)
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

    # ── Every breakout, not just the first ─────────────────────────────────────────
    # The engine keeps only the first close above each GD's high. Rebuild the rule from the engine's own
    # GDs, check it reproduces the engine's first breakouts, then count re-crosses too: a later close back
    # above the same GD's high after closing below it (until the next GD takes over).
    agree = disagree = 0
    rules = {"first": {}, "recross": {}, "above": {}}
    rule_samples = []
    for sym, df in data.items():
        dates = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index]
        o = [scan.to_float(v) for v in df["Open"]]
        h = [scan.to_float(v) for v in df["High"]]
        c = [scan.to_float(v) for v in df["Close"]]
        v = [scan.to_float(x) for x in df["Volume"]]
        sigs = scan.find_signals(o, h, c, v)
        dots = sorted(s.index for s in sigs if s.kind != "breakout")
        engine_first = {s.dot_index: s.index for s in sigs if s.kind == "breakout"}
        for k, d in enumerate(dots):
            end = dots[k + 1] if k + 1 < len(dots) else len(c)
            level = h[d]
            crosses = [i for i in range(d + 1, end) if c[i] > level and c[i - 1] <= level]
            # The rule check: our first crossing vs the engine's first breakout (whole history).
            mine = crosses[0] if crosses else None
            if d in engine_first or mine is not None:
                if engine_first.get(d) == mine:
                    agree += 1
                else:
                    disagree += 1
                    if len(rule_samples) < 15:
                        rule_samples.append(f"{sym} GD {dates[d]}: engine {dates[engine_first[d]] if d in engine_first else '-'}, rule {dates[mine] if mine is not None else '-'}")
            for i in crosses:
                if dates[i] in window:
                    rules["recross"].setdefault(dates[i], set()).add(sym)
                    if i == mine:
                        rules["first"].setdefault(dates[i], set()).add(sym)
            for i in range(d + 1, end):
                if c[i] > level and dates[i] in window:
                    rules["above"].setdefault(dates[i], set()).add(sym)

    say(f"\n### Every breakout, not just the first")
    say(f"Rule check (close crossing above the GD's high): matches the engine's first breakout on **{agree}** GDs, differs on **{disagree}** ({agree / max(1, agree + disagree):.1%} agreement).")
    if rule_samples:
        say("Differences, first few: " + "; ".join(rule_samples))
    say("\n| Day | Engine (first only) | Rule: first | Rule: every re-cross | Closed above GD high |\n|---|---|---|---|---|")
    for d in reversed(days):
        say(f"| {d} | {sum(d in x for x in ours_bo.values())} | {len(rules['first'].get(d, ()))} | {len(rules['recross'].get(d, ()))} | {len(rules['above'].get(d, ()))} |")
    last = days[-1]
    with open(OUT / f"breakouts-{last}.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["symbol", "engine_first", "recross", "above"])
        for sym in sorted(rules["above"].get(last, set()) | rules["recross"].get(last, set())):
            w.writerow([sym, sym in ours_bo and last in ours_bo[sym], sym in rules["recross"].get(last, set()), True])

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
    with open(OUT / "pine-compare.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["symbol", "pine_date", "ours", "result"])
        w.writeheader()
        w.writerows(compare)
        for sym in extra:
            w.writerow({"symbol": sym, "pine_date": "", "ours": ";".join(ours_bo[sym]), "result": "ours-only"})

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
