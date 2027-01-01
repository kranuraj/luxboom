"""The "Double bottom" scan (screeners.py, built-in "doublebottom"): a W-shaped base, bought as it breaks out.

After a rise of 30% or more, the price falls 12 to 45%, bounces, falls a little under that first low, then
closes above the middle of the W on 1.4 times its usual volume, no more than 7% past it. Only strong stocks
(strength 80 or more). Each is marked "up" or not by the market that day (the average liquid stock above its
50-day average): only the "up" ones passed the test.

The list keeps every breakout of the last 60 sessions with how it has done since: bought at the next open,
sold 8% lower, or at the open after a close under the 50-day average.

Tested with this code on NSE prices 2021 to 2026, costs included. Market up: 275 trades, 32% rose, 4.0% on
average (2.8% in 2024–26), against 2.2% for any 10-day breakout with the same filters; 2022 and 2024 made
nothing. Market down: 89 trades, 1.5% (−0.8% in 2024–26). Six patterns were tried, so it may be partly luck.

Each also shows its momentum rank that day. Market up, 80 or more: 115 trades, 9.2% on average against -2.2% under
70. Found by looking back, and mostly a few big winners (2.5% without the best 5), so it only informs.
"""

from __future__ import annotations

from datetime import timedelta

import numpy as np
import pandas as pd

import big_movers

KEEP = 60            # sessions a breakout stays on the list
GAP = 15             # sessions before the same stock can break out again
MIN_PRICE = 20
MIN_TURNOVER = 1e7   # ₹1 crore a day, the average of the last 50
STRONG = 80
STALE_DAYS = 7
MIN_BARS = 150
LOOK = 325           # how far back the left side of the W may be (65 weeks)
STOP = 0.08
JUMP = (0.65, 1.25)  # an overnight jump no trading day makes: an unadjusted price record


def breakout(o, h, l, c, i: int) -> float | None:
    """The middle of the W, when session i closes above it for the first time; else None."""
    lo_ = max(1, i - LOOK)
    if i - 5 <= lo_:
        return None
    a = lo_ + int(h[lo_ : i - 5].argmax())          # the left side
    top = h[a]
    if i - a < 35 or a < 40 or not top >= 1.3 * l[max(0, a - 130) : a].min():
        return None
    b = a + int(l[a:i].argmin())                    # the second low: the lowest of the base
    depth = 1 - l[b] / top
    if not (0.12 <= depth <= 0.45 and b - a >= 20 and i - b >= 10 and b - 9 > a):
        return None
    f = a + int(l[a : b - 9].argmin())              # the first low, a little above it
    if not (f > a + 4 and l[b] < l[f] <= l[b] * 1.08):
        return None
    middle = h[f:b].max()
    if not (middle < top * 0.97 and middle >= l[f] * 1.08):
        return None
    return float(middle) if c[i - 1] <= middle < c[i] <= middle * 1.07 else None


def found(df: pd.DataFrame) -> list[tuple[int, float]]:
    """(position, middle of the W) of each breakout in the last KEEP sessions."""
    o, h, l, c, v = (df[k].to_numpy(float) for k in ("Open", "High", "Low", "Close", "Volume"))
    n = len(c)
    if n <= MIN_BARS or not np.isfinite(c).all():
        return []
    h = np.where(np.isfinite(h), h, c)
    l = np.where(np.isfinite(l), l, c)
    v = np.nan_to_num(v)
    out, last = [], -GAP - 1
    for i in range(max(MIN_BARS, n - KEEP - GAP), n):
        before = v[i - 50 : i].mean()
        if not (c[i] > MIN_PRICE and (c[i - 49 : i + 1] * v[i - 49 : i + 1]).mean() >= MIN_TURNOVER):
            continue
        if not (before > 0 and v[i] >= 1.4 * before and c[i] > h[i - 5 : i].max()):
            continue
        middle = breakout(o, h, l, c, i)
        if middle is None or i - last <= GAP:
            continue
        last = i
        if i >= n - KEEP:
            out.append((i, middle))
    return out


def since(df: pd.DataFrame, i: int) -> dict:
    """How it has done since the breakout at i, by the tested way out."""
    o, l, c = (df[k].to_numpy(float) for k in ("Open", "Low", "Close"))
    n = len(c)
    if i + 1 >= n:
        return {"state": "new", "since": None}
    average = pd.Series(c).rolling(50, min_periods=40).mean().to_numpy()
    paid = o[i + 1] if np.isfinite(o[i + 1]) else c[i + 1]
    for d in range(i + 1, n):
        if l[d] <= paid * (1 - STOP):
            sold = min(o[d], paid * (1 - STOP)) if np.isfinite(o[d]) else paid * (1 - STOP)
            return {"state": "stopped", "since": round((sold / paid - 1) * 100, 1)}
        if c[d] < average[d] and d + 1 < n:
            sold = o[d + 1] if np.isfinite(o[d + 1]) else c[d + 1]
            return {"state": "below50", "since": round((sold / paid - 1) * 100, 1)}
    return {"state": "open", "since": round((c[-1] / paid - 1) * 100, 1)}


def rising_market(data: dict[str, pd.DataFrame]) -> pd.Series:
    """Each day: is the average liquid stock above its 50-day average? (Each day's move capped at 20%.)"""
    stocks = {s: d for s, d in data.items() if not s.startswith("^") and d is not None and len(d) > 50}
    close = pd.DataFrame({s: d["Close"].astype(float) for s, d in stocks.items()}).sort_index()
    volume = pd.DataFrame({s: d["Volume"].astype(float) for s, d in stocks.items()}).reindex(close.index)
    liquid = (close * volume).rolling(50).mean() >= MIN_TURNOVER
    moves = close.pct_change(fill_method=None).clip(-0.2, 0.2).where(liquid)
    market = (1 + moves.mean(axis=1).fillna(0)).cumprod()
    return market > market.rolling(50).mean()


def momentum(data: dict[str, pd.DataFrame], days: set[str]) -> dict[str, pd.Series]:
    """Each wanted day's momentum rank, 1 to 99, among liquid stocks: the rise over 126 sessions divided by how
    much the price jumps about from day to day (its standard deviation over the same sessions)."""
    stocks = {s: d for s, d in data.items() if not s.startswith("^") and d is not None and len(d) > 126}
    close = pd.DataFrame({s: d["Close"].astype(float) for s, d in stocks.items()}).sort_index()
    volume = pd.DataFrame({s: d["Volume"].astype(float) for s, d in stocks.items()}).reindex(close.index)
    liquid = ((close * volume).rolling(50).mean() >= MIN_TURNOVER) & (close > MIN_PRICE)
    held = close.ffill()
    jumpy = close.pct_change(fill_method=None).rolling(126, min_periods=100).std()
    score = (held / held.shift(126) - 1) / jumpy
    out = {}
    for day in days:
        i = close.index.get_indexer([pd.Timestamp(day)], method="pad")[0]
        if i >= 126:
            out[day] = (score.iloc[i].where(liquid.iloc[i]).rank(pct=True) * 99).round()
    return out


def hits(data: dict[str, pd.DataFrame], newest: pd.Timestamp) -> list[tuple[str, dict]]:
    """The breakouts of the last 60 sessions, newest first."""
    found_at = []
    for sym, df in data.items():
        if sym.startswith("^") or df is None or not len(df):
            continue
        if pd.Timestamp(newest) - pd.Timestamp(df.index[-1]) > timedelta(days=STALE_DAYS):
            continue
        try:
            c, o = df["Close"].to_numpy(float), df["Open"].to_numpy(float)
            jumps = o[1:] / c[:-1]
            if ((jumps < JUMP[0]) | (jumps > JUMP[1]))[-LOOK:].any():
                continue
            found_at += [(sym, df, i, middle) for i, middle in found(df)]
        except Exception:  # noqa: BLE001  (one odd stock never stops the scan)
            continue
    if not found_at:
        return []
    market = rising_market(data)
    days = {pd.Timestamp(df.index[i]).date().isoformat() for _, df, i, _ in found_at}
    ranks, speeds = big_movers._strength(data, days), momentum(data, days)
    out = []
    for sym, df, i, middle in found_at:
        day = pd.Timestamp(df.index[i])
        rank = ranks.get(day.date().isoformat(), {}).get(sym)
        if rank is None or not rank >= STRONG:
            continue
        speed = speeds.get(day.date().isoformat(), {}).get(sym)
        out.append((sym, {"mom": int(speed) if speed is not None and speed == speed else None, "days": len(df) - 1 - i, "pivot": round(middle, 2), "rank": int(rank), "up": bool(market.asof(day)), **since(df, i)}))
    # One row a stock, its newest breakout: the database keeps one, and refuses the whole list otherwise.
    newest_of: dict[str, dict] = {}
    for sym, info in out:
        if sym not in newest_of or info["days"] < newest_of[sym]["days"]:
            newest_of[sym] = info
    return sorted(newest_of.items(), key=lambda x: (x[1]["days"], -x[1]["rank"], x[0]))
