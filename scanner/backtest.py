"""Backtest (Admin → Lab): how past setups would have traded, per setup and entry style.

Setups (the event day; its "base low" sets the stop and cancels a waiting order):
  - gd: GD Breakout (the purple candle); base low: the GD candle's low;
  - lux: LuxSuper breakout, the first close above the LuxSuper top (47 EMA of the highs) after a close at or
    below it; base low: that candle's low;
  - gd_lux: a GD Breakout whose candle also closes above the LuxSuper top;
  - dot_lux: a green dot whose candle closes above the LuxSuper top; base low: the dot candle's low.
Entries, for each event over the stored three years:
  - next_open: the open of the day after the breakout (baseline);
  - ema10 / ema1020 / ema20: a buy order resting at yesterday's 10 EMA, the middle of the 10 and 20 EMA,
    or the 20 EMA, for up to WINDOW sessions after the breakout. Filled at that price when the day's low
    reaches it (at the open when the day opens below it). Cancelled, as on the RT tab, once a close goes
    below the 50 EMA or below the GD candle's low before it fills.
Exits (the first one hit):
  - stop: the higher of the GD candle's low and STOP_PCT below the entry, on the day's low (at the open
    when the day gaps below it);
  - trend: the first close below the 50 EMA, sold at the next day's open;
  - time: MAX_DAYS sessions after the entry, at that day's close.
Trades still open on the last candle are counted at the last close and marked open.
Costs and the market: every trade is also judged after COST_PCT and against the benchmark index over the
same number of sessions. The older years and the latest settled year are totalled apart, so an entry
that only looked best on the older ones shows up.
"""

from __future__ import annotations

import math
from bisect import bisect_right
from datetime import date, timedelta

from retest import ema

WINDOW = 15
LUX = 47  # LuxSuper: EMAs of the highs and lows (lib/chart/aura.ts)
SETUPS = ("gd", "lux", "gd_lux", "dot_lux")
STOP_PCT = 8.0
MAX_DAYS = 60
# Buying and selling, in % of the trade: taxes and charges about 0.25 (STT 0.1 each way, stamp duty,
# exchange and depository fees), and 0.10 each way for getting a slightly worse price.
COST_PCT = 0.45
# Signals this recent (calendar days) may still have open trades: losers close first, so counting them
# would make the latest year look worse than it was. WINDOW + MAX_DAYS sessions.
SETTLE_DAYS = 110
ENTRIES = ("next_open", "ema10", "ema1020", "ema20")


def _r(x: float, p: int = 2) -> float:
    return round(x, p)


def events(o, h, l, c, signals) -> dict[str, list[tuple[int, float]]]:
    """Each setup's event days: (index, base low)."""
    top = ema(h, LUX)
    above = lambda i: math.isfinite(top[i]) and c[i] > top[i]  # noqa: E731
    gd = [(s.index, l[s.dot_index]) for s in signals if s.kind == "breakout"]
    dots = [(s.index, l[s.index]) for s in signals if s.kind == "green_dot"]
    lux = [(i, l[i]) for i in range(1, len(c)) if above(i) and math.isfinite(top[i - 1]) and c[i - 1] <= top[i - 1]]
    return {
        "gd": gd,
        "lux": lux,
        "gd_lux": [e for e in gd if above(e[0])],
        "dot_lux": [e for e in dots if above(e[0])],
    }


def trades(dates, o, h, l, c, signals) -> list[dict]:
    """Every simulated trade for one stock's daily candles, for every setup and entry."""
    n = len(c)
    if n < 60:
        return []
    e10, e20, e50 = ema(c, 10), ema(c, 20), ema(c, 50)
    out: list[dict] = []
    for setup, evs in events(o, h, l, c, signals).items():
        for b, base_low in evs:
            if b + 1 >= n or not all(math.isfinite(x) for x in (e10[b], e20[b], e50[b])):
                continue
            for kind in ENTRIES:
                fill = _entry(kind, b, base_low, o, l, c, e10, e20, e50)
                if fill is None:
                    continue
                j, price = fill
                if price <= 0:
                    continue
                exit_i, exit_p, why = _exit(j, price, base_low, o, l, c, e50)
                window = range(j, exit_i + 1)
                out.append(
                    {
                        "setup": setup,
                        "entry_kind": kind,
                        "signal_date": dates[b],
                        "entry_date": dates[j],
                        "entry": _r(price),
                        "exit_date": dates[exit_i],
                        "exit": _r(exit_p),
                        "ret": _r((exit_p / price - 1) * 100),
                        "days": exit_i - j,
                        "reason": why,
                        "mfe": _r((max(h[k] for k in window) / price - 1) * 100),
                        "mae": _r((min(l[k] for k in window) / price - 1) * 100),
                    }
                )
    return out


def counts(o, h, l, c, signals) -> dict[str, int]:
    """How many events each setup had (for the fill rate)."""
    return {k: len(v) for k, v in events(o, h, l, c, signals).items()}


def _entry(kind, b, gd_low, o, l, c, e10, e20, e50):
    n = len(c)
    if kind == "next_open":
        return b + 1, o[b + 1]
    for j in range(b + 1, min(n, b + 1 + WINDOW)):
        level = {"ema10": e10[j - 1], "ema20": e20[j - 1], "ema1020": (e10[j - 1] + e20[j - 1]) / 2}[kind]
        if l[j] <= level:
            return j, min(o[j], level)
        # Not filled today: cancelled if the setup broke (close below the 50 EMA or the GD candle's low).
        if c[j] < e50[j] or c[j] < gd_low:
            return None
    return None


def _exit(j, price, gd_low, o, l, c, e50):
    n = len(c)
    stop = max(gd_low, price * (1 - STOP_PCT / 100))
    # The entry day: only the stop counts after the fill (the close decides the trend exit).
    for k in range(j, n):
        if k > j and o[k] <= stop:
            return k, o[k], "stop"
        if l[k] <= stop and not (k == j and stop >= price):
            return k, stop, "stop"
        if c[k] < e50[k] and k + 1 < n:
            return k + 1, o[k + 1], "trend"
        if k - j >= MAX_DAYS:
            return k, c[k], "time"
    return n - 1, c[n - 1], "open"


def add_market(rows: list[dict], dates: list[str], closes: list[float]) -> None:
    """Each trade's `market`: the index's return from the entry day's close to the exit day's close (%), the
    same number of sessions as the trade. None where the index has no close by then."""
    known = [(d, float(c)) for d, c in zip(dates, closes) if c is not None and math.isfinite(float(c)) and float(c) > 0]
    days = [d for d, _ in known]

    def at(day: str) -> float | None:
        k = bisect_right(days, day) - 1
        return known[k][1] if k >= 0 else None

    for r in rows:
        a, b = at(r["entry_date"]), at(r["exit_date"])
        r["market"] = _r((b / a - 1) * 100) if a and b else None


def _against_market(rows: list[dict]) -> dict:
    """After costs, and after costs minus the index, for these trades."""
    got = [r for r in rows if r.get("market") is not None]
    if not got:
        return {"trades": len(rows)}
    n = len(got)
    ret, market = sum(r["ret"] for r in got) / n, sum(r["market"] for r in got) / n
    return {"trades": n, "net": _r(ret - COST_PCT), "market": _r(market), "edge": _r(ret - COST_PCT - market)}


def versus_market(closed: list[dict], last_day: str) -> dict:
    """The fuller picture: overall, how many months beat the index, and older years against the latest one."""
    end = (date.fromisoformat(last_day) - timedelta(days=SETTLE_DAYS)).isoformat()
    split = (date.fromisoformat(end) - timedelta(days=365)).isoformat()
    settled = [r for r in closed if r["signal_date"] <= end]
    months: dict[str, list[float]] = {}
    for r in settled:
        if r.get("market") is not None:
            months.setdefault(r["signal_date"][:7], []).append(r["ret"] - COST_PCT - r["market"])
    ahead = [sum(v) / len(v) > 0 for v in months.values()]
    return {
        **_against_market(closed),
        "cost": COST_PCT,
        "months": len(ahead),
        "months_ahead": sum(ahead),
        "older": _against_market([r for r in settled if r["signal_date"] <= split]),
        "recent": {**_against_market([r for r in settled if r["signal_date"] > split]), "from": split, "to": end},
    }


def summary(rows: list[dict], last_day: str | None = None) -> dict:
    """Totals for one entry style (closed trades only; open ones are counted apart)."""
    closed = [r for r in rows if r["reason"] != "open"]
    rets = [r["ret"] for r in closed]
    wins = [x for x in rets if x > 0]
    losses = [x for x in rets if x <= 0]
    if not rets:
        return {"trades": 0, "open": len(rows)}
    gross_win, gross_loss = sum(wins), -sum(losses)
    # Equal-sized trades taken one after another in date order: the worst fall from a peak.
    eq, peak, dd = 0.0, 0.0, 0.0
    for r in sorted(closed, key=lambda r: r["exit_date"]):
        eq += r["ret"]
        peak = max(peak, eq)
        dd = min(dd, eq - peak)
    srt = sorted(r["days"] for r in closed)
    return {
        "trades": len(rets),
        "open": len(rows) - len(closed),
        "win_rate": _r(len(wins) / len(rets) * 100, 1),
        "avg_ret": _r(sum(rets) / len(rets)),
        "avg_win": _r(gross_win / len(wins)) if wins else None,
        "avg_loss": _r(-gross_loss / len(losses)) if losses else None,
        "profit_factor": _r(gross_win / gross_loss) if gross_loss else None,
        "median_days": srt[len(srt) // 2],
        "max_dd_pts": _r(dd, 1),
        "by_reason": {k: sum(1 for r in closed if r["reason"] == k) for k in ("stop", "trend", "time")},
        "by_year": {
            y: {"trades": len(g), "win_rate": _r(sum(1 for x in g if x > 0) / len(g) * 100, 1), "avg_ret": _r(sum(g) / len(g))}
            for y in sorted({r["exit_date"][:4] for r in closed})
            for g in [[r["ret"] for r in closed if r["exit_date"][:4] == y]]
        },
        **({"vs": versus_market(closed, last_day)} if last_day and any(r.get("market") is not None for r in closed) else {}),
    }
