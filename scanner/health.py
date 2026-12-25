"""Market health (top of the Themes tab): is the whole market helping breakouts or working against them?

Counted from the candles the scan already holds, for every session of the last few months at once, so the
history is complete from the first run and needs nothing stored: new 52-week highs and lows, stocks up and
down, big moves (4% or more in a day), the share above the 50-day EMA, and how many stocks are in each stage
week by week.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from rs import pine_ema
from screeners import stage_weekly

DAYS = 60  # sessions shown
WEEKS = 13
BIG = 0.04  # a big move, up or down
YEAR, YEAR_MIN = 252, 200  # a 52-week high needs this many candles behind it
RECENT = 5  # sessions each check looks at
KEYS = ("hi", "lo", "up", "dn", "up4", "dn4", "above", "with50", "n")


def weekly(index: pd.DatetimeIndex, high, low, close, volume) -> tuple[np.ndarray, pd.DataFrame]:
    """screeners.resample(df, "W") without its cost (this runs on every stock): each week's Friday, and its candle."""
    friday = (index + pd.to_timedelta((4 - index.dayofweek) % 7, unit="D")).to_numpy()
    first = np.flatnonzero(np.r_[True, friday[1:] != friday[:-1]])
    last = np.r_[first[1:], len(friday)] - 1
    return friday[first], pd.DataFrame(
        {"High": np.maximum.reduceat(high, first), "Low": np.minimum.reduceat(low, first), "Close": close[last], "Volume": np.add.reduceat(volume, first)}
    )


class Health:
    def __init__(self) -> None:
        self.days: dict[np.datetime64, np.ndarray] = {}
        self.weeks: dict[np.datetime64, list[int]] = {}

    def add(self, df: pd.DataFrame) -> None:
        """One stock's daily candles, oldest first."""
        df = df.dropna(subset=["Close", "High", "Low"])
        if len(df) < 2:
            return
        close, high, low = (df[k].to_numpy(dtype=float) for k in ("Close", "High", "Low"))
        index = pd.DatetimeIndex(df.index).tz_localize(None).normalize()
        change = np.full(len(close), np.nan)
        change[1:] = close[1:] / close[:-1] - 1
        e50 = pine_ema(close, 50)
        top = pd.Series(high).rolling(YEAR, min_periods=YEAR_MIN).max().to_numpy()
        bottom = pd.Series(low).rolling(YEAR, min_periods=YEAR_MIN).min().to_numpy()
        with np.errstate(invalid="ignore"):
            marks = np.column_stack(
                [high >= top, low <= bottom, change > 0, change < 0, change >= BIG - 1e-9, change <= -BIG + 1e-9, close > e50, np.isfinite(e50), np.ones(len(close))]
            ).astype(int)
        for day, row in zip(index[-DAYS - 5 :].to_numpy(), marks[-DAYS - 5 :]):
            if day in self.days:
                self.days[day] += row
            else:
                self.days[day] = row.copy()
        fridays, w = weekly(index, high, low, close, np.nan_to_num(df["Volume"].to_numpy(dtype=float)))
        if len(w) >= 40:
            for friday, stage in zip(fridays[-WEEKS - 1 :], stage_weekly(w)["stage"][-WEEKS - 1 :]):
                if stage:
                    self.weeks.setdefault(friday, [0, 0, 0, 0])[stage - 1] += 1

    def result(self) -> dict | None:
        """What the site shows; None when there's too little to say."""
        if not self.days:
            return None
        # A day only a few stocks have (a special session, a data slip) isn't a session.
        full = max(int(r[-1]) for r in self.days.values())
        days = [d for d in sorted(self.days) if self.days[d][-1] >= full / 2][-DAYS:]
        if len(days) < RECENT:
            return None
        of = {k: [int(self.days[d][i]) for d in days] for i, k in enumerate(KEYS)}
        a50 = [round(100 * a / b) if b else None for a, b in zip(of["above"], of["with50"])]
        most = max((sum(c) for c in self.weeks.values()), default=0)
        weeks = [w for w in sorted(self.weeks) if sum(self.weeks[w]) >= most / 2][-WEEKS:]
        stages = [self.weeks[w] for w in weeks]
        ahead = lambda a, b: sum(of[a][-RECENT:]) > sum(of[b][-RECENT:])  # noqa: E731
        checks = {
            "highs": ahead("hi", "lo"),
            "moves": ahead("up", "dn"),
            "big": ahead("up4", "dn4"),
            "above50": a50[-1] is not None and a50[-1] >= 50,
        }
        if stages:
            checks["stages"] = stages[-1][1] > stages[-1][3]
        good = sum(checks.values())
        return {
            "days": [str(d)[:10] for d in days],
            **{k: of[k] for k in ("hi", "lo", "up", "dn", "up4", "dn4")},
            "a50": a50,
            "weeks": [str(w)[:10] for w in weeks],
            "stages": stages,
            "checks": checks,
            "good": good,
            "verdict": "Healthy" if good >= len(checks) - 1 else "Weak" if good <= 1 else "Mixed",
        }
