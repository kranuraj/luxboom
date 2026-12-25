"""Four pattern scans on daily candles (screeners.py, built-ins "upside", "oops", "reclaim", "tight3"):

- Upside reversal: went under the day before's low, then closed above the day before's close, near the day's high,
  on at least its average volume.
- Oops reversal: opened under the day before's low, then closed back above that low, in the upper half of its day.
- 10/20/50 reclaim: closed above its 10, 20 and 50-day EMAs, having closed below all three the day before.
- 3 weeks tight: three weekly closes in a row close together, after a good rise.

The first three are looked for today and in the two sessions before it. The reversals only count in a stock
above its 50-day EMA, and none of the three once the price has gone under that day's low.
"""

from __future__ import annotations

from datetime import timedelta

import numpy as np
import pandas as pd

KINDS = ("upside", "oops", "reclaim", "tight3")
DAYS = 3             # today and the two sessions before it
MIN_PRICE = 20
MIN_TURNOVER = 1e7   # ₹1 crore a day, the middle day of the last 50: below it one order draws the candle
STALE_DAYS = 7       # a stock that hasn't traded for a week isn't in a "today" scan
MIN_BARS = 60
NEAR_HIGH = 0.6      # an upside reversal closes in the top 40% of its day
TIGHT = 0.015        # each weekly close within 1.5% of the one before
RISE, RISE_WEEKS = 0.20, 12  # up this much from the lowest low of the weeks before the tight ones


def hit(df: pd.DataFrame, kind: str, newest: pd.Timestamp | None = None) -> dict | None:
    """What the Scan tab shows for a stock in this scan, or None."""
    last = pd.Timestamp(df.index[-1])
    if newest is not None and pd.Timestamp(newest) - last > timedelta(days=STALE_DAYS):
        return None
    c = df["Close"].to_numpy(float)
    v = np.nan_to_num(df["Volume"].to_numpy(float))
    if len(c) < MIN_BARS or not c[-1] >= MIN_PRICE or not np.nanmedian(c[-50:] * v[-50:]) >= MIN_TURNOVER:
        return None
    if kind == "tight3":
        return tight3(df, newest)
    o, h, l = (df[k].to_numpy(float) for k in ("Open", "High", "Low"))
    ema = [df["Close"].astype(float).ewm(span=n, adjust=False).mean().to_numpy() for n in (10, 20, 50)]
    for ago in range(DAYS):
        i = len(c) - 1 - ago
        size = h[i] - l[i]
        if not size > 0 or c[-1] < l[i]:
            continue
        avg = v[max(0, i - 50) : i].mean()
        shut = (c[i] - l[i]) / size  # where in the day's range it closed
        if kind == "upside":
            found = l[i] < l[i - 1] and c[i] > c[i - 1] and shut >= NEAR_HIGH and v[i] >= avg and c[i] > ema[2][i]
        elif kind == "oops":
            found = o[i] < l[i - 1] < c[i] and shut >= 0.5 and c[i] > ema[2][i]
        else:
            found = all(c[i - 1] < e[i - 1] and c[i] > e[i] for e in ema)
        if not found:
            continue
        return {
            "days": ago,
            "range": round(float(shut) * 100),
            "under": round(float(min(l[i], o[i]) / l[i - 1] - 1) * 100, 1) if kind != "reclaim" else None,
            "low": round(float(l[i]), 2),
            "vol": round(float(v[i] / avg), 1) if avg > 0 else None,
        }
    return None


def whole_weeks(df: pd.DataFrame, newest: pd.Timestamp | None = None) -> pd.DataFrame:
    """Weekly candles, without a week that still has sessions to come."""
    days = pd.DatetimeIndex(df.index)
    week = days.to_period("W-FRI")
    out = df.groupby(week).agg({"High": "max", "Low": "min", "Close": "last"})
    now = pd.Timestamp(newest if newest is not None else days[-1])
    if now.weekday() < 4 and out.index[-1] == pd.Period(now, "W-FRI"):
        out = out.iloc[:-1]
    return out


def tight3(df: pd.DataFrame, newest: pd.Timestamp | None = None) -> dict | None:
    w = whole_weeks(df, newest)
    if len(w) < RISE_WEEKS + 3:
        return None
    c, h, l = (w[k].to_numpy(float) for k in ("Close", "High", "Low"))
    if any(abs(c[i] / c[i - 1] - 1) > TIGHT for i in (-1, -2)):
        return None
    if c[-3] < l[-3 - RISE_WEEKS : -3].min() * (1 + RISE):
        return None
    day = df["Close"].astype(float)
    now, pivot, floor = float(day.iloc[-1]), float(h[-3:].max()), float(l[-3:].min())
    # Still a base: over its 50-day average and not under the three weeks' low.
    if now < floor or now <= float(day.iloc[-50:].mean()):
        return None
    return {"pivot": round(pivot, 2), "to": round((pivot / now - 1) * 100, 1), "tight": round(float(c[-3:].max() / c[-3:].min() - 1) * 100, 1), "rise": round(float(c[-3] / l[-3 - RISE_WEEKS : -3].min() - 1) * 100)}
