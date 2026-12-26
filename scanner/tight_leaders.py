"""The "Tight leaders" scan (screeners.py, built-in "tightlead"): strong stocks in an uptrend, near their highs, whose
daily swings have shrunk well below their usual size.

Unlike the other scans it compares the stocks with each other (strength is a rank), so it takes them all at once.
Tested before it was built on NSE prices from March 2020 to December 2026, delisted companies included: bought at the
next open, new names on the list did 1.3% better than the average liquid stock over 20 sessions, and 2.6% over 60.
"""

from __future__ import annotations

from datetime import timedelta

import numpy as np
import pandas as pd

MIN_PRICE = 20
MIN_TURNOVER = 1e7   # ₹1 crore a day, the middle day of the last 50
STALE_DAYS = 7       # a stock that hasn't traded for a week isn't in a "today" scan
YEAR = 252
STRONG = 0.80        # in the top fifth of these stocks over the last year, the latest quarter counted twice
NEAR_HIGH = 0.85     # within 15% of the 52-week high
TIGHT = 0.70         # the last 5 days' average range is at most this much of the last 50 days'
# An overnight jump no trading day makes: a price record that wasn't adjusted, so its history can't be trusted.
JUMP = (0.65, 1.25)


def reading(df: pd.DataFrame, newest: pd.Timestamp) -> dict | None:
    """One stock's numbers, or None when it is too thin, too new or out of date."""
    if len(df) <= YEAR or newest - pd.Timestamp(df.index[-1]) > timedelta(days=STALE_DAYS):
        return None
    o, h, l, c, v = (df[k].to_numpy(float)[-YEAR - 1 :] for k in ("Open", "High", "Low", "Close", "Volume"))
    if not np.isfinite([o, h, l, c]).all() or not (c > 0).all():
        return None
    if c[-1] < MIN_PRICE or not np.median(c[-50:] * np.nan_to_num(v[-50:])) >= MIN_TURNOVER:
        return None
    gap = o[1:] / c[:-1]
    if (gap < JUMP[0]).any() or (gap > JUMP[1]).any():
        return None
    grew = lambda n: c[-1] / c[-1 - n] - 1  # noqa: E731
    swing = np.maximum(h[1:], c[:-1]) - np.minimum(l[1:], c[:-1])
    swing = swing / c[1:]
    s50, s150, s200 = (c[-n:].mean() for n in (50, 150, 200))
    return {
        "strength": 0.4 * grew(63) + 0.2 * (grew(126) + grew(189) + grew(250)),
        "up": bool(c[-1] > s50 > s150 > s200),
        "high": float(c[-1] / h[-YEAR:].max()),
        "now": float(swing[-5:].mean()),
        "usual": float(swing[-50:].mean()),
    }


def hits(data: dict[str, pd.DataFrame], newest: pd.Timestamp) -> list[tuple[str, dict]]:
    """The stocks on the list, tightest first."""
    read = {}
    for sym, df in data.items():
        if sym.startswith("^") or df is None or not len(df):
            continue
        try:
            r = reading(df, pd.Timestamp(newest))
        except Exception:  # noqa: BLE001  (one odd stock never stops the scan)
            continue
        if r and np.isfinite(r["strength"]):
            read[sym] = r
    if not read:
        return []
    rank = pd.Series({s: r["strength"] for s, r in read.items()}).rank(pct=True)
    out = []
    for sym, r in read.items():
        if rank[sym] < STRONG or not r["up"] or r["high"] < NEAR_HIGH or not 0 < r["now"] <= TIGHT * r["usual"]:
            continue
        out.append((sym, {
            "now": round(r["now"] * 100, 1),
            "usual": round(r["usual"] * 100, 1),
            "width": round(r["now"] / r["usual"] * 100),
            "high52": round((r["high"] - 1) * 100, 1),
        }))
    return sorted(out, key=lambda x: (x[1]["width"], x[0]))
