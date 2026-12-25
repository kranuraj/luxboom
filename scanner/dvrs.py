"""DVRS for the RS tab: a port of lib/chart/dvrs.ts (keep the two in step; test_dvrs.py and
tests/unit/dvrs-golden.spec.ts check both against the same numbers).

The line is the stock's close over the benchmark's close, unadjusted. Everything here is read off that line
and its own 21-bar EMA: the green zone, the crosses, the new highs and the two scores.
"""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

LENGTH = 21  # the line's average (EMA)
DIRECTION_BARS = 5  # the average's direction is read over this many bars
SCORE_BARS, SCORE_MIN, SCORE_SMOOTH = 63, 21, 3
YOUNG_MIN = 20  # younger than a year: against the highest since listing, from this bar
STRONG = 60


def _before(s: np.ndarray, year: int) -> np.ndarray:
    """The highest of the bars before each one: over a year, or since listing for a young stock."""
    prev = pd.Series(s).shift(1)
    roll = prev.rolling(year, min_periods=year).max().to_numpy()
    young = prev.expanding(min_periods=1).max().to_numpy().copy()
    young[: YOUNG_MIN - 1] = np.nan
    at = np.arange(len(s))
    return np.where(at >= year - 1, roll, young)


def _clamp(v: float) -> float:
    return max(-100.0, min(100.0, v))


def _trend_at(rs: np.ndarray, avg: np.ndarray, i: int) -> float:
    if i < DIRECTION_BARS:
        return math.nan
    part = rs[max(0, i - SCORE_BARS + 1) : i + 1]
    part = part[np.isfinite(part)]
    before = avg[i - DIRECTION_BARS]
    if len(part) < SCORE_MIN or not math.isfinite(rs[i]) or not avg[i] > 0 or not before > 0:
        return math.nan
    usual = float(np.std(part[1:] / part[:-1] - 1))
    low, high = float(part.min()), float(part.max())
    if not usual > 0 or not high > low:
        return 0.0
    reach = usual * math.sqrt(LENGTH - 1) / 2
    drift = usual * DIRECTION_BARS * math.sqrt(LENGTH - 1) / (LENGTH + 1)
    distance = _clamp((rs[i] / avg[i] - 1) / reach * 50)
    slope = _clamp((avg[i] / before - 1) / drift * 50)
    place = (rs[i] - low) / (high - low) * 200 - 100
    return (distance + slope + place) / 3


def readings(close: np.ndarray, base_rs: np.ndarray, year: int, keep: int, ema, rsi) -> list[dict]:
    """The last `keep` bars, oldest first, as the dv_ columns of rs_daily / rs_weekly.
    `ema` and `rsi` are rs.py's (Pine's own)."""
    n = len(close)
    line = np.where(np.isfinite(base_rs), base_rs, np.nan)
    avg = ema(line, LENGTH)
    before = np.full(n, np.nan)
    before[DIRECTION_BARS:] = avg[:-DIRECTION_BARS]
    with np.errstate(invalid="ignore"):
        green = (line > avg) & (avg > before)
        above = line > avg
        prev_line, prev_avg = np.roll(line, 1), np.roll(avg, 1)
        up = above & (prev_line <= prev_avg)
        up[0] = False
        high = line > _before(line, year)
        early = high & (close <= _before(close, year))
    real = np.flatnonzero(np.isfinite(line))
    ms = np.full(n, np.nan)
    if len(real) and n - real[0] >= SCORE_MIN:
        ms[real[0] :] = (rsi(line[real[0] :]) - 50) * 2
    first = max(0, n - keep)
    raw = {i: _trend_at(line, avg, i) for i in range(max(0, first - SCORE_SMOOTH), n)}
    ts = {i: sum(raw.get(i - k, math.nan) for k in range(SCORE_SMOOTH)) / SCORE_SMOOTH for i in raw}

    def score(v: float) -> float | None:
        return round(v, 1) if math.isfinite(v) else None

    out = []
    for i in range(first, n):
        now, was = ts[i], ts.get(i - 1, math.nan)
        out.append(
            {
                "dv_ts": score(now),
                "dv_ms": score(ms[i]) if i >= SCORE_MIN - 1 else None,
                "dv_nh": bool(high[i]),
                "dv_before": bool(early[i]),
                "dv_green": bool(green[i]),
                "dv_started": bool(green[i] and not (i > 0 and green[i - 1])),
                "dv_line_up": bool(up[i]),
                "dv_trend_up": bool(now > 0 and was <= 0),
                "dv_strong": bool(now > STRONG and was <= STRONG),
            }
        )
    return out
