"""The "Gap-up follow-through" scan (screeners.py, built-in "gapfollow"): don't buy the gap, buy the next breakout.

A stock opens at least 5% up on twice its usual volume. Over the next 2 to 7 sessions it never closes under that
day's low or its 21-day average. Then, after a quiet day (a close within 1.5% of the one before), it closes above
the previous day's high, near the top of a wider range than that day's, on above-average volume.

The list keeps every such breakout of the last 30 sessions with how it has done since: bought at the next open,
sold 5% lower, or on the first close under the 21-day average.

Tested on NSE prices July 2021 to December 2026, costs of 0.4% included: 367 breakouts (about one a week). 20
sessions later they were 1.5% up on average against 0.5% for the average stock, and about 1.2% ahead of one picked at
random. Traded the way above: 0.7% a trade, but only 3 in 10 made money; a few big winners pay for the rest.
Many rules were tried and this one did best, so it may be partly luck. The gap's news is not checked.
"""

from __future__ import annotations

from datetime import timedelta

import numpy as np
import pandas as pd

KEEP = 30            # sessions a breakout stays on the list
MIN_PRICE = 20
MIN_TURNOVER = 1e7   # ₹1 crore a day, the average of the last 50
GAP = 0.05           # the open over the close before
GAP_VOLUME = 2       # times the average of the 50 sessions before
AFTER = (2, 7)       # how many sessions after the gap the breakout may come
QUIET = 0.015
AGAIN = 10           # sessions before the same stock can be listed again
STOP = 0.05
STALE_DAYS = 7
MIN_BARS = 60
JUMP = (0.65, 1.8)   # an open this far from the close before is an unadjusted split or bonus


def found(df: pd.DataFrame) -> list[tuple[int, int]]:
    """(position of the breakout, position of its gap-up) for each breakout in the last KEEP sessions."""
    o, h, l, c, v = (df[k].to_numpy(float) for k in ("Open", "High", "Low", "Close", "Volume"))
    n = len(c)
    if n < MIN_BARS or not np.isfinite(c).all():
        return []
    o = np.where(np.isfinite(o), o, c)
    h = np.where(np.isfinite(h), h, c)
    l = np.where(np.isfinite(l), l, c)
    v = np.nan_to_num(v)
    before = pd.Series(v).shift(1).rolling(50).mean().to_numpy()
    turnover = pd.Series(c * v).rolling(50).mean().to_numpy()
    e21 = pd.Series(c).ewm(span=21, adjust=False).mean().to_numpy()
    liquid = (turnover >= MIN_TURNOVER) & (c > MIN_PRICE)
    ranges = (h - l) / c
    out: dict[int, int] = {}
    for t in range(50, n):
        if not (liquid[t] and o[t] / c[t - 1] - 1 >= GAP and v[t] > GAP_VOLUME * before[t]):
            continue
        if not JUMP[0] <= o[t] / c[t - 1] <= JUMP[1]:
            continue
        for d in range(t + 1, min(t + AFTER[1] + 1, n)):
            if c[d] < l[t] or c[d] < e21[d]:
                break
            if d < t + AFTER[0] or not liquid[d] or not h[d] > l[d]:
                continue
            quiet = abs(c[d - 1] / c[d - 2] - 1) <= QUIET
            if quiet and c[d] > h[d - 1] and (c[d] - l[d]) / (h[d] - l[d]) >= 0.7 and ranges[d] > ranges[d - 1] and v[d] > before[d]:
                out.setdefault(d, t)
                break
    kept, last = [], -AGAIN
    for d in sorted(out):
        if d - last >= AGAIN:
            last = d
            kept.append((d, out[d]))
    return [(d, t) for d, t in kept if d >= n - KEEP]


def since(df: pd.DataFrame, i: int) -> dict:
    """How it has done since the breakout at i, by the tested way out."""
    o, l, c = (df[k].to_numpy(float) for k in ("Open", "Low", "Close"))
    n = len(c)
    if i + 1 >= n:
        return {"state": "new", "since": None}
    e21 = pd.Series(c).ewm(span=21, adjust=False).mean().to_numpy()
    paid = o[i + 1] if np.isfinite(o[i + 1]) else c[i + 1]
    for d in range(i + 1, n):
        if l[d] <= paid * (1 - STOP):
            sold = min(o[d], paid * (1 - STOP)) if np.isfinite(o[d]) else paid * (1 - STOP)
            return {"state": "stopped", "since": round((sold / paid - 1) * 100, 1)}
        if c[d] < e21[d]:
            return {"state": "below21", "since": round((c[d] / paid - 1) * 100, 1)}
    return {"state": "open", "since": round((c[-1] / paid - 1) * 100, 1)}


def hits(data: dict[str, pd.DataFrame], newest: pd.Timestamp) -> list[tuple[str, dict]]:
    """The breakouts of the last 30 sessions, newest first."""
    out = []
    for sym, df in data.items():
        if sym.startswith("^") or df is None or not len(df):
            continue
        if pd.Timestamp(newest) - pd.Timestamp(df.index[-1]) > timedelta(days=STALE_DAYS):
            continue
        try:
            got = found(df)
            if not got:
                continue
            d, t = got[-1]  # one row a stock: the database keeps one
            o, c, v = (df[k].to_numpy(float) for k in ("Open", "Close", "Volume"))
            out.append((sym, {
                "days": len(df) - 1 - d,
                "gap": round((o[t] / c[t - 1] - 1) * 100, 1),
                "wait": d - t,
                "vol": round(float(v[d] / np.nanmean(v[d - 50:d])), 1),
                **since(df, d),
            }))
        except Exception:  # noqa: BLE001  (one odd stock never stops the scan)
            continue
    return sorted(out, key=lambda x: (x[1]["days"], -x[1]["gap"], x[0]))
