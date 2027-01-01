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
# The Recently listed page: every stock listed within a year, in one file beside the other.
BOARD_PATH = "chart-history/{exchange}/_listed.json"
BOARD_DAYS = 365
# "Doing well": enough days for its averages to mean something, above both, and near its high since listing.
MIN_DAYS = 10
MIN_PRICE = 20
MIN_CRORE = 1.0
NEAR_HIGH = 0.9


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


def board(frames: dict[str, pd.DataFrame], listed: dict[str, str | None], names: dict[str, str], sme: set[str], today: date) -> list[dict]:
    """One row per stock listed within a year, the newest first. In past tests (2021-26) new listings
    marked "good" did about 1.3% better than the average stock over the next month."""
    out = []
    for s, df in frames.items():
        day = listed.get(s)
        if not day or not 0 <= (today - date.fromisoformat(day)).days <= BOARD_DAYS or not len(df):
            continue
        close = df["Close"].astype(float)
        price, n = float(close.iloc[-1]), len(df)
        high = float(df["High"].astype(float).max())
        crore = float((close * df["Volume"].astype(float)).iloc[-20:].mean()) / 1e7
        above = [price > float(close.ewm(span=k, adjust=False).mean().iloc[-1]) for k in (10, 20)]
        out.append({
            "s": s,
            "n": names.get(s) or s,
            "d": day,
            "p": round(price, 2),
            "c": round((price / float(close.iloc[-2]) - 1) * 100, 2) if n > 1 else None,
            "r": round((price / float(close.iloc[0]) - 1) * 100, 1),
            "off": round((1 - price / high) * 100, 1),
            "cr": round(crore, 1),
            "sme": s in sme,
            "good": bool(n >= MIN_DAYS and price > MIN_PRICE and crore >= MIN_CRORE and all(above) and price >= NEAR_HIGH * high),
        })
    return sorted(sorted(out, key=lambda r: r["s"]), key=lambda r: r["d"], reverse=True)
