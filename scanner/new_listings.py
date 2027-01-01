"""Stocks too new for the scan (fewer than MIN_CANDLES days of trading): the chart still gets their
candles, and the chart's search finds them through one small file next to the chart history.
No signals, ratings or scans: those need the longer record.
"""

from __future__ import annotations

from datetime import date

import pandas as pd

# In the members-only chart-history bucket; no stock's file has this name.
PATH = "chart-history/{exchange}/_new.json"
# A stock that last traded longer ago than this isn't a new listing waiting for the scan.
RECENT_DAYS = 10


def pick(hist: dict[str, pd.DataFrame], symbols: list[str], scanned: set[str], today: date, min_candles: int) -> dict[str, pd.DataFrame]:
    """Listed stocks the scan left out only because they are too new."""
    out = {}
    for s in symbols:
        df = hist.get(s)
        if s in scanned or df is None or not 0 < len(df) < min_candles:
            continue
        if (today - pd.Timestamp(df.index[-1]).date()).days <= RECENT_DAYS:
            out[s] = df
    return out


def just_listed(listed: dict[str, str | None], have: set[str], today: date) -> list[str]:
    """Stocks listed in the last few days with no candle yet: NSE's file for a listing day is only out in
    the evening, so the scan asks Yahoo for these."""
    return sorted(s for s, d in listed.items() if s not in have and d and 0 <= (today - date.fromisoformat(d)).days <= RECENT_DAYS)


def rows(young: dict[str, pd.DataFrame], names: dict[str, str]) -> list[list]:
    """[[symbol, name, last price, the day's change in % or null], …]"""
    out = []
    for s, df in sorted(young.items()):
        close = [float(v) for v in df["Close"].iloc[-2:]]
        pct = round((close[-1] / close[0] - 1) * 100, 2) if len(close) > 1 and close[0] > 0 else None
        out.append([s, names.get(s) or s, round(close[-1], 2), pct])
    return out
