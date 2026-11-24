"""Reference outputs for the chart page's TypeScript indicator port (tests/charts).

For a handful of NSE stocks it saves the exact candles the scan uses (NSE's daily files, split / bonus
adjusted, three years) and what the scanner computes from them:

  * the live signal engine's Green Dots and GD Breakouts (daily and weekly candles), with dot shade;
  * LuxRS (rs.py) for every session: Trend Score, Momentum Score, RS new high, RS before price, background;
  * the info values on the last bar: ADR %, RSI, % from 52-week high, EMA order, deviation channel.

Writes tests/fixtures/charts/<SYMBOL>.json. Nothing is written to the database (no database secrets).
"""

from __future__ import annotations

import dataclasses
import datetime as dt
import json
import math
import os
from pathlib import Path

import pandas as pd

import nse_prices
import scan
import rs as luxrs

SYMBOLS = os.environ.get(
    "CHART_SYMBOLS",
    "RELIANCE,TCS,HDFCBANK,PIDILITIND,APTUS,HALDYNGL,ARIS,EUROTEXIND,HMAAGRO,MRF,BAJFINANCE,IRFC,SUZLON,TATAMOTORS,TRENT",
).split(",")
OUT = Path(os.environ.get("OUT_DIR", Path(__file__).parent.parent / "tests" / "fixtures" / "charts"))


def num(x):
    try:
        f = float(x)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def candles(df: pd.DataFrame) -> dict:
    return {
        "date": [pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index],
        "open": [num(v) for v in df["Open"]],
        "high": [num(v) for v in df["High"]],
        "low": [num(v) for v in df["Low"]],
        "close": [num(v) for v in df["Close"]],
        "volume": [num(v) for v in df["Volume"]],
    }


def signals(df: pd.DataFrame) -> list[dict]:
    o, h, c, v = ([scan.to_float(x) for x in df[k]] for k in ("Open", "High", "Close", "Volume"))
    out = []
    for s in scan.find_signals(o, h, c, v):
        d = dataclasses.asdict(s) if dataclasses.is_dataclass(s) else dict(vars(s))
        out.append({k: (num(val) if isinstance(val, float) else val) for k, val in d.items()})
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    today = dt.date.today()
    ref = scan.download(["^NSEI"], "").get("^NSEI")
    start = pd.Timestamp(ref.index[0]).date() if ref is not None and len(ref) else today - dt.timedelta(days=3 * 365)
    hist = nse_prices.history(start, today)
    bench = scan.download([scan.DEFAULT_RS_BENCHMARK["symbol"]], "").get(scan.DEFAULT_RS_BENCHMARK["symbol"])
    bench_close = bench["Close"] if bench is not None else None
    luxrs.RS_DAYS = 10**6  # every session, not just the last ten

    for sym in SYMBOLS:
        df = hist.get(sym)
        if df is None or len(df) < scan.MIN_CANDLES:
            print(f"{sym}: no NSE data")
            continue
        closes = [scan.to_float(x) for x in df["Close"]]
        highs = [scan.to_float(x) for x in df["High"]]
        lows = [scan.to_float(x) for x in df["Low"]]
        fit = scan.channel(closes)
        wk = scan.weekly(df)
        doc = {
            "symbol": sym,
            "candles": candles(df),
            "signals": signals(df),
            "weekly": {"candles": candles(wk), "signals": signals(wk)},
            "info": {
                "ema_order": scan.ema_order(closes),
                "adr_pct": num(scan.adr_pct(highs, lows)),
                "rsi": num(scan.rsi(closes)),
                "from_high52": num(scan.from_high52(highs, closes[-1])),
                "channel": [num(x) for x in fit] if fit else None,
            },
        }
        if bench_close is not None:
            doc["benchmark"] = {
                "symbol": scan.DEFAULT_RS_BENCHMARK["symbol"],
                "date": [pd.Timestamp(d).strftime("%Y-%m-%d") for d in bench_close.index],
                "close": [num(v) for v in bench_close],
            }
            doc["rs"] = luxrs.luxrs(df, bench_close) or []
        (OUT / f"{sym}.json").write_text(json.dumps(doc, separators=(",", ":")))
        print(f"{sym}: {len(df)} candles, {len(doc['signals'])} signals")


if __name__ == "__main__":
    main()
