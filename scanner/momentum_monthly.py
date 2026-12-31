"""The "Monthly momentum" scan (screeners.py, built-in "momentum20"): the 20 strongest stocks, changed once a month.

On each month's last session, among stocks that trade ₹5 crore a day (the average of the last 50), cost over ₹20
and close above their 200 EMA, the rise over 126 sessions divided by how much the price jumps about from day to
day ranks them. The top 20 are held; one is sold only when it drops out of the top 40, and the empty places are
filled from the top. Buys and sells are at the next session's open.

The list is worked out again from the candles on every run, replaying each month end, so nothing needs saving.

Tested on NSE company shares 2021 to 2026, costs included: 45% a year in 2021–23 and 18% in 2024–26, against 36% and 5%
for the average liquid stock. It fell 40% at its worst and lost money in 2022 and 2025. Many versions of momentum
were tried, so part of it may be luck.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

HOLD = 20            # stocks held
KEEP = 40            # a holding stays while it is in this many
RISE = 126           # sessions the rise is measured over
MIN_PRICE = 20
MIN_TURNOVER = 5e7   # ₹5 crore a day
JUMP = (0.65, 1.25)  # an overnight jump no trading day makes: an unadjusted price record


def month_ends(days: pd.DatetimeIndex) -> list[int]:
    """Positions of each finished month's last session. The newest session counts when no weekday is left in its month."""
    ends = [i for i in range(len(days) - 1) if (days[i].year, days[i].month) != (days[i + 1].year, days[i + 1].month)]
    if len(days) and (days[-1] + pd.offsets.BDay(1)).month != days[-1].month:
        ends.append(len(days) - 1)
    return ends


def tables(data: dict[str, pd.DataFrame]) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """(open, close, score) by day and stock; the score is blank for a stock that doesn't qualify that day."""
    stocks = {s: d for s, d in data.items() if not s.startswith("^") and d is not None and len(d) > RISE}
    close = pd.DataFrame({s: d["Close"].astype(float) for s, d in stocks.items()}).sort_index()
    opened = pd.DataFrame({s: d["Open"].astype(float) for s, d in stocks.items()}).reindex(close.index)
    volume = pd.DataFrame({s: d["Volume"].astype(float) for s, d in stocks.items()}).reindex(close.index)
    held = close.ffill()
    moves = close.pct_change(fill_method=None)
    jumps = opened / close.shift(1)
    odd = ((jumps < JUMP[0]) | (jumps > JUMP[1])).rolling(RISE, min_periods=1).max() > 0
    eligible = (
        ((close * volume).rolling(50).mean() >= MIN_TURNOVER)
        & (close > MIN_PRICE)
        & (close > held.ewm(span=200, adjust=False).mean())
        & ~odd
    )
    score = (held / held.shift(RISE) - 1) / moves.rolling(RISE, min_periods=100).std()
    return opened, close, score.where(eligible)


def holdings(score: pd.DataFrame, ends: list[int]) -> tuple[dict[str, int], dict[str, int], pd.Series]:
    """Replays the month ends. Returns (held: stock → the month end it was picked, sold at the newest month end:
    stock → the month end it had been picked, that day's places: stock → 1 for the best)."""
    held: dict[str, int] = {}
    sold: dict[str, int] = {}
    places = pd.Series(dtype=float)
    for t in ends:
        row = score.iloc[t].dropna()
        if not len(row):
            continue
        order = row.sort_values(ascending=False, kind="stable")
        places = pd.Series(np.arange(1, len(order) + 1), index=order.index)
        top = set(order.index[:KEEP])
        sold = {s: k for s, k in held.items() if s not in top}
        held = {s: k for s, k in held.items() if s in top}
        for s in order.index:
            if len(held) >= HOLD:
                break
            if s not in held:
                held[s] = t
    return held, sold, places


def hits(data: dict[str, pd.DataFrame]) -> list[tuple[str, dict]]:
    """Each stock to buy, hold or sell after the newest month end."""
    opened, close, score = tables(data)
    ends = [t for t in month_ends(close.index) if t >= RISE]
    held, sold, places = holdings(score, ends)
    if not held and not sold:
        return []
    last, newest = ends[-1], len(close) - 1

    def gain(sym: str, picked: int, left: int | None) -> float | None:
        """Bought at the open after it was picked; sold at the open after it dropped out, else valued now."""
        if picked >= newest:
            return None
        paid = opened[sym].iloc[picked + 1]
        worth = opened[sym].iloc[left + 1] if left is not None and left < newest else close[sym].ffill().iloc[-1]
        return round(float(worth / paid - 1) * 100, 1) if paid > 0 and worth == worth else None

    out = []
    for group, turn in ((held, None), (sold, "sell")):
        for sym, picked in group.items():
            place = places.get(sym)
            out.append(
                (
                    sym,
                    {
                        "turn": turn or ("buy" if picked == last else "hold"),
                        "place": int(place) if place == place and place is not None else None,
                        "picked": close.index[picked].date().isoformat(),
                        "fresh": last == newest,
                        "gain": gain(sym, picked, last if turn else None),
                    },
                )
            )
    order = {"buy": 0, "hold": 1, "sell": 2}
    return sorted(out, key=lambda x: (order[x[1]["turn"]], x[1]["place"] or 10_000, x[0]))
