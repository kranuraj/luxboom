"""Theme readings for the Themes tab: which baskets of NSE stocks are gaining or losing strength.

Pure functions over price lists, so they can be tested without downloading anything. scan.py
collects each theme stock's candles during the NSE scan and calls build_feed() at the end.

Every figure is worked out "as of" three points (now, 5 sessions ago, 21 sessions ago) from the
same history, so rank changes are available from the very first run.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from statistics import median

PERIODS = {"d": 1, "t": 3, "w": 5, "m": 21, "q": 63}  # today, 3 days, 1 week, 1 month, 3 months
SIGNAL_WINDOW = 10  # sessions in which a Green Dot / GD Breakout counts towards a theme
HIGH_WINDOW = 5  # sessions in which a new 52-week high counts

# LuxBoom fit: the screener's own checklist, applied to every stock in a theme.
FIT_RSI = 55  # RSI 14 at or above
FIT_ADR = 4  # ADR % above
FIT_VOL = 2  # latest volume ÷ the previous 21 sessions' average, at or above
FIT_MIN = 3  # checks (of 4) a stock needs to count as a fit

# Ignition: a cluster of LuxBoom signals in one theme.
IGNITION_WINDOW = 5  # sessions
IGNITION_DOTS = 3  # Green Dots within the window, or
IGNITION_BREAKOUTS = 2  # GD Breakouts within the window
TIMELINE = 20  # sessions of signal history shown per theme

# Theme timeline: the state on each of the last 20 sessions. Each day needs the score a week before it.
TRAIL = tuple(range(19, -1, -1))
# Rank history: one point a week for 12 weeks (sparkline, "established leader").
RANK_WEEKS = tuple(range(55, -1, -5))
BACKS = sorted({0, 5, 21, *TRAIL, *(b + 5 for b in TRAIL), *RANK_WEEKS})

LEADER_TOP = 5  # top-5 rank on each of the last 3 weekly points
THRUST_LOW, THRUST_HIGH, THRUST_DAYS = 30, 60, 10  # % above 20 EMA: below 30 within 10 sessions, now 60+

# What the strength score is made of; each part is ranked against the other themes (0..1).
WEIGHTS = {"rs_m": 0.30, "rs_w": 0.15, "breadth50": 0.20, "stacked": 0.10, "signals": 0.15, "highs": 0.10}


# Early signals. Rank jumper: up JUMP_PLACES+ in 4 weeks from the bottom half. Quiet accumulation: share
# above the 20 EMA up ACCUM_POINTS+ over 2 weeks while the theme still trails Nifty over the month.
JUMP_PLACES, ACCUM_POINTS = 8, 20
# Stock: RS line (close ÷ Nifty) at a 52-week high in 5 sessions / within RS_NEAR of it; tight = the last
# 10 sessions' range at most TIGHT_MAX % and under TIGHT_SHRINK × the 20 sessions before.
RS_NEAR, TIGHT_MAX, TIGHT_SHRINK = 0.95, 8.0, 0.6


def rs_line(closes: list[float], nifty: list[float]) -> dict:
    k = min(len(closes), len(nifty), 252)
    if k < 120:
        return {"rsHigh": False, "rsNear": False}
    line = [c / n for c, n in zip(closes[-k:], nifty[-k:]) if n]
    top = max(line)
    return {"rsHigh": max(line[-5:]) >= top, "rsNear": line[-1] >= RS_NEAR * top}


def tight_range(closes: list[float], highs: list[float]) -> bool:
    if len(closes) < 31 or not closes[-1]:
        return False
    span = lambda a, b: (max(highs[a:b]) - min(closes[a:b])) / closes[-1] * 100  # noqa: E731
    now, before = span(-10, None), span(-30, -10)
    return now <= TIGHT_MAX and before > 0 and now < TIGHT_SHRINK * before


@dataclass
class StockData:
    symbol: str
    name: str
    dates: list[str]
    closes: list[float]
    highs: list[float]
    volumes: list[float]
    ema_order: str | None = None
    rsi: float | None = None
    adr: float | None = None
    # Daily lows (the Lab's worst move after a pick); optional.
    lows: list[float] = field(default_factory=list)
    # Dates (YYYY-MM-DD) of this stock's signals within the screener's history window.
    dot_dates: list[str] = field(default_factory=list)
    breakout_dates: list[str] = field(default_factory=list)


def ema(values: list[float], length: int) -> float | None:
    """The latest EMA, seeded with the SMA of the first `length` values (as in Pine)."""
    clean = [v for v in values if v is not None and math.isfinite(v)]
    if len(clean) < length:
        return None
    prev = sum(clean[:length]) / length
    alpha = 2.0 / (length + 1)
    for v in clean[length:]:
        prev = alpha * v + (1 - alpha) * prev
    return prev


def pct(now: float, then: float) -> float | None:
    if not then or not math.isfinite(now) or not math.isfinite(then) or then <= 0:
        return None
    return (now / then - 1) * 100


def returns(closes: list[float]) -> dict[str, float | None]:
    out: dict[str, float | None] = {}
    for key, n in PERIODS.items():
        out[key] = pct(closes[-1], closes[-1 - n]) if len(closes) > n else None
    return out


def mean(values) -> float | None:
    vals = [v for v in values if v is not None and math.isfinite(v)]
    return sum(vals) / len(vals) if vals else None


def stock_reading(s: StockData, back: int) -> dict | None:
    """One stock's figures as of `back` sessions ago (0 = latest)."""
    n = len(s.closes) - back
    if n < 22:
        return None
    closes, highs, volumes, dates = s.closes[:n], s.highs[:n], s.volumes[:n], s.dates[:n]
    last = closes[-1]
    e10, e20, e50, e200 = (ema(closes, k) for k in (10, 20, 50, 200))
    window_start = dates[max(0, n - SIGNAL_WINDOW)]
    in_window = lambda ds: max((d for d in ds if window_start <= d <= dates[-1]), default=None)  # noqa: E731
    year = highs[-252:]
    recent_high = max(highs[-HIGH_WINDOW:])
    prior_high = max(year[:-HIGH_WINDOW]) if len(year) > HIGH_WINDOW else None
    vol5 = mean(volumes[-5:])
    vol50 = mean(volumes[-50:])
    return {
        "ret": returns(closes),
        "above20": e20 is not None and last > e20,
        "above50": e50 is not None and last > e50,
        "stacked": None not in (e10, e20, e50, e200) and e10 > e20 > e50 > e200,
        "newHigh": prior_high is not None and len(year) >= 200 and recent_high >= prior_high,
        "volRatio": round(vol5 / vol50, 2) if vol5 and vol50 else None,
        "dot": in_window(s.dot_dates),
        "breakout": in_window(s.breakout_dates),
        "close": last,
    }


def latest_rvol(s: StockData) -> float | None:
    """Latest volume ÷ the previous 21 sessions' average (as the screener's volume column)."""
    prior = mean(s.volumes[-22:-1])
    return s.volumes[-1] / prior if prior and s.volumes and math.isfinite(s.volumes[-1]) else None


def fit_checks(s: StockData, stacked: bool) -> dict[str, bool]:
    """The four checklist items for a stock's latest day."""
    rvol = latest_rvol(s)
    return {
        "ema": bool(stacked),
        "rsi": s.rsi is not None and s.rsi >= FIT_RSI,
        "adr": s.adr is not None and s.adr > FIT_ADR,
        "vol": rvol is not None and rvol >= FIT_VOL,
    }


def signal_timeline(stocks: list[StockData]) -> tuple[list[dict], dict]:
    """Green Dots and GD Breakouts per session over the last TIMELINE sessions, and whether they
    cluster into an Ignition (and the day it first did)."""
    calendar = max((s.dates for s in stocks), key=len, default=[])[-TIMELINE:]
    timeline = [
        {
            "d": d,
            "dots": sum(1 for s in stocks if d in s.dot_dates),
            "breakouts": sum(1 for s in stocks if d in s.breakout_dates),
        }
        for d in calendar
    ]
    window = timeline[-IGNITION_WINDOW:]
    dots = sum(t["dots"] for t in window)
    breakouts = sum(t["breakouts"] for t in window)
    lit = dots >= IGNITION_DOTS or breakouts >= IGNITION_BREAKOUTS
    since = None
    if lit:
        run_d = run_b = 0
        for t in window:
            run_d += t["dots"]
            run_b += t["breakouts"]
            if run_d >= IGNITION_DOTS or run_b >= IGNITION_BREAKOUTS:
                since = t["d"]
                break
    return timeline, {"on": lit, "since": since, "dots": dots, "breakouts": breakouts}


def percentiles(values: list[float | None]) -> list[float]:
    """Each value's rank among the others, 0 (lowest) to 1 (highest); missing values count as 0."""
    present = sorted(v for v in values if v is not None)
    if len(present) <= 1:
        return [0.5 if v is not None else 0.0 for v in values]
    out = []
    for v in values:
        if v is None:
            out.append(0.0)
            continue
        below = sum(1 for p in present if p < v)
        equal = sum(1 for p in present if p == v)
        out.append((below + (equal - 1) / 2) / (len(present) - 1))
    return out


def theme_reading(stocks: list[dict], nifty: dict[str, float | None]) -> dict:
    count = len(stocks)
    share = lambda key: round(100 * sum(1 for s in stocks if s[key]) / count) if count else 0  # noqa: E731
    ret = {k: mean(s["ret"].get(k) for s in stocks) for k in PERIODS}
    rs = {k: (ret[k] - nifty[k]) if ret[k] is not None and nifty.get(k) is not None else None for k in PERIODS}
    vols = [s["volRatio"] for s in stocks if s["volRatio"] is not None]
    dots = sum(1 for s in stocks if s["dot"])
    breakouts = sum(1 for s in stocks if s["breakout"])
    return {
        "ret": ret,
        "rs": rs,
        "breadth20": share("above20"),
        "breadth50": share("above50"),
        "stacked": share("stacked"),
        "newHighs": share("newHigh"),
        "volRatio": round(median(vols), 2) if vols else None,
        "dots": dots,
        "breakouts": breakouts,
        # Signals per stock, so big and small baskets compare fairly.
        "signalDensity": (dots + breakouts) / count if count else None,
    }


def scores(readings: list[dict]) -> list[float]:
    """Strength 0–100 per theme, relative to the other themes."""
    parts = {
        "rs_m": percentiles([r["rs"]["m"] for r in readings]),
        "rs_w": percentiles([r["rs"]["w"] for r in readings]),
        "breadth50": percentiles([r["breadth50"] for r in readings]),
        "stacked": percentiles([r["stacked"] for r in readings]),
        "signals": percentiles([r["signalDensity"] for r in readings]),
        "highs": percentiles([r["newHighs"] for r in readings]),
    }
    return [round(100 * sum(WEIGHTS[k] * parts[k][i] for k in WEIGHTS)) for i in range(len(readings))]


def ranks(values: list[float]) -> list[int]:
    order = sorted(range(len(values)), key=lambda i: -values[i])
    out = [0] * len(values)
    for position, i in enumerate(order, start=1):
        out[i] = position
    return out


def state(rs_month: float | None, score: float, before: float | None) -> str:
    """Rotation, as on a relative rotation chart: ahead of or behind Nifty over the month, and whether
    the theme's strength rose or fell over the last week."""
    ahead = rs_month is not None and rs_month > 0
    rising = before is None or score >= before
    if ahead:
        return "leading" if rising else "fading"
    return "emerging" if before is not None and score > before else "lagging"


def rounded(v: float | None, places: int = 2) -> float | None:
    return round(v, places) if v is not None and math.isfinite(v) else None


def build_feed(
    themes: list[dict],
    data: dict[str, StockData],
    nifty_closes: list[float],
    updated_at: str,
    as_of: str,
    status: str,
    breadth: dict | None = None,
    vix_closes: list[float] | None = None,
    gold_closes: list[float] | None = None,
) -> dict:
    """The ThemeFeed document (see lib/themes.ts). `themes` rows: {id, name, symbols}."""
    nifty = {back: returns(nifty_closes[: len(nifty_closes) - back]) if len(nifty_closes) > back + 1 else {} for back in BACKS}
    usable = []
    for t in themes:
        symbols = list(dict.fromkeys(t.get("symbols") or []))
        present = [s for s in symbols if s in data]
        if present:
            usable.append((t, symbols, present))

    by_back: dict[int, list[dict]] = {}
    stock_now: dict[str, dict] = {}
    for back in BACKS:
        rows = []
        for _, _, present in usable:
            pairs = [(s, stock_reading(data[s], back)) for s in present]
            readings = [r for _, r in pairs if r]
            if back == 0:
                stock_now.update({s: r for s, r in pairs if r})
            rows.append(theme_reading(readings, {k: nifty[back].get(k) for k in PERIODS}) if readings else None)
        by_back[back] = rows

    # Score each point in time over the themes that have readings then.
    results: dict[int, list[float | None]] = {}
    rank_at: dict[int, list[int | None]] = {}
    for back, rows in by_back.items():
        idx = [i for i, r in enumerate(rows) if r]
        sc = scores([rows[i] for i in idx])
        rk = ranks(sc)
        results[back] = [None] * len(rows)
        rank_at[back] = [None] * len(rows)
        for j, i in enumerate(idx):
            results[back][i] = sc[j]
            rank_at[back][i] = rk[j]

    out = []
    for i, (t, symbols, present) in enumerate(usable):
        now = by_back[0][i]
        if not now or results[0][i] is None:
            continue
        stocks = []
        for s in present:
            r = stock_now.get(s)
            if not r:
                continue
            d = data[s]
            checks = fit_checks(d, r["stacked"])
            rvol = latest_rvol(d)
            stocks.append(
                {
                    "symbol": s,
                    "name": d.name,
                    "close": rounded(r["close"]),
                    "ret": {k: rounded(v) for k, v in r["ret"].items()},
                    "above20": r["above20"],
                    "above50": r["above50"],
                    "emaOrder": d.ema_order,
                    "rsi": rounded(d.rsi, 1),
                    "dot": r["dot"],
                    "breakout": r["breakout"],
                    "newHigh": r["newHigh"],
                    "volRatio": r["volRatio"],
                    "adr": rounded(d.adr, 2),
                    "rvol": rounded(rvol, 2),
                    "checks": checks,
                    "fit": sum(checks.values()),
                    **rs_line(d.closes, nifty_closes),
                    "tight": tight_range(d.closes, d.highs),
                }
            )
        stocks.sort(key=lambda x: -(x["ret"].get("w") or -1e9))
        score = results[0][i]
        score_w = results[5][i]
        timeline, ignition = signal_timeline([data[s] for s in present if s in stock_now])
        calendar = max((data[s].dates for s in present), key=len)
        trail = []
        for b in TRAIL:
            then, before = by_back[b][i], results[b + 5][i]
            if then is None or results[b][i] is None or before is None or then["rs"]["m"] is None or len(calendar) <= b:
                continue
            trail.append(
                {
                    "d": calendar[-1 - b],
                    "x": rounded(then["rs"]["m"]),
                    "y": results[b][i] - before,
                    "v": results[b][i],
                    "s": state(then["rs"]["m"], results[b][i], before),
                }
            )
        # Freshness and badges.
        state_days = 0
        for p in reversed(trail):
            if p["s"] != trail[-1]["s"]:
                break
            state_days += 1
        rank_history = [rank_at[b][i] for b in RANK_WEEKS]
        n_ranked = sum(1 for r in rank_at[0] if r is not None)
        r4, r_now = rank_at[20][i], rank_at[0][i]
        jumper = r4 is not None and r_now is not None and r4 > n_ranked / 2 and r4 - r_now >= JUMP_PLACES
        two_weeks = by_back[10][i]
        accum = (
            two_weeks is not None
            and now["breadth20"] - two_weeks["breadth20"] >= ACCUM_POINTS
            and (now["rs"].get("m") is not None and now["rs"]["m"] < 0)
        )
        leader = all(rank_at[b][i] is not None and rank_at[b][i] <= LEADER_TOP for b in (0, 5, 10))
        earlier20 = [by_back[b][i]["breadth20"] for b in range(1, THRUST_DAYS + 1) if b in by_back and by_back[b][i]]
        thrust = now["breadth20"] >= THRUST_HIGH and bool(earlier20) and min(earlier20) < THRUST_LOW
        week_ago = by_back[5][i]
        highs_up = (
            week_ago is not None
            and now["newHighs"] > week_ago["newHighs"]
            and now["newHighs"] * len(stocks) / 100 >= 2
        )
        out.append(
            {
                "id": t["id"],
                "name": t["name"],
                "count": len(stocks),
                "size": len(symbols),
                "missing": [s for s in symbols if s not in data],
                "ret": {k: rounded(v) for k, v in now["ret"].items()},
                "rs": {k: rounded(v) for k, v in now["rs"].items()},
                "breadth20": now["breadth20"],
                "breadth50": now["breadth50"],
                "stacked": now["stacked"],
                "newHighs": now["newHighs"],
                "volRatio": now["volRatio"],
                "dots": now["dots"],
                "breakouts": now["breakouts"],
                "score": score,
                "scoreW": score_w,
                "scoreM": results[21][i],
                "rank": rank_at[0][i],
                "rankW": rank_at[5][i],
                "rankM": rank_at[21][i],
                "state": state(now["rs"]["m"], score, score_w),
                "fit": sum(1 for x in stocks if x["fit"] >= FIT_MIN),
                "trail": trail,
                "stateDays": state_days,
                "rankHistory": rank_history,
                "badges": {"leader": leader, "thrust": thrust, "highsUp": highs_up, "jumper": jumper, "accum": accum},
                "timeline": timeline,
                "ignition": ignition,
                "stocks": stocks,
            }
        )
    out.sort(key=lambda x: x["rank"])
    return {
        "exchange": "NSE",
        "updatedAt": updated_at,
        "asOf": as_of,
        "status": status,
        "nifty": {"ret": {k: rounded(v) for k, v in nifty[0].items()}},
        "market": market_weather(nifty_closes, breadth, vix_closes, gold_closes),
        "themes": out,
    }


def market_weather(nifty_closes: list[float], breadth: dict | None, vix_closes: list[float] | None = None, gold_closes: list[float] | None = None) -> dict:
    """Nifty 50 against its 50/200-day EMAs, and the share of all scanned NSE stocks above theirs."""
    last = nifty_closes[-1] if nifty_closes else None
    e50, e200 = ema(nifty_closes, 50), ema(nifty_closes, 200)
    b = breadth or {}
    total = b.get("total") or 0
    return {
        "niftyAbove50": bool(last and e50 and last > e50),
        "niftyAbove200": bool(last and e200 and last > e200),
        "above50": round(100 * b.get("above50", 0) / total) if total else None,
        "above200": round(100 * b.get("above200", 0) / total) if total else None,
        "stocks": total,
        "mood": market_mood(nifty_closes, breadth, vix_closes, gold_closes),
    }


# Market mood, 0–100, in the spirit of a fear/greed gauge. Five factors, each scored 0 (fear) to
# 100 (greed) and averaged: momentum, breadth, price strength, volatility and demand for gold.
# (FII futures positions, used by some gauges, aren't in our data.)
MOOD_ZONES = [(70, "Extreme greed"), (50, "Greed"), (30, "Fear"), (0, "Extreme fear")]


def _clip(x: float) -> float:
    return max(0.0, min(100.0, x))


def _ret(closes: list[float], days: int) -> float | None:
    vals = [c for c in closes if c == c]
    if len(vals) <= days or not vals[-days - 1]:
        return None
    return (vals[-1] / vals[-days - 1] - 1) * 100


def market_mood(nifty_closes: list[float], breadth: dict | None, vix_closes: list[float] | None, gold_closes: list[float] | None) -> dict | None:
    b = breadth or {}
    factors: dict[str, dict] = {}

    # Momentum: Nifty's 30-day EMA against its 90-day EMA; ±2% spans the scale.
    e30, e90 = ema(nifty_closes, 30), ema(nifty_closes, 90)
    if e30 and e90:
        gap = (e30 / e90 - 1) * 100
        factors["momentum"] = {"score": _clip(50 + gap * 25), "detail": f"Nifty 30-day EMA {gap:+.1f}% vs 90-day"}

    # Breadth: advancing vs declining stocks over the last 5 sessions, and up vs down volume, half each.
    adv, dec = b.get("adv", 0), b.get("dec", 0)
    upv, dnv = b.get("upVol", 0.0), b.get("downVol", 0.0)
    if adv + dec:
        ad = adv / (adv + dec)
        vol = upv / (upv + dnv) if upv + dnv else ad
        factors["breadth"] = {"score": _clip(100 * (ad + vol) / 2), "detail": f"{round(100 * ad)}% of stock-days up over 5 sessions"}

    # Price strength: stocks at a 52-week high vs at a 52-week low.
    hi, lo = b.get("highs52", 0), b.get("lows52", 0)
    if hi + lo:
        factors["strength"] = {"score": _clip(100 * hi / (hi + lo)), "detail": f"{hi} at 52-week highs, {lo} at lows"}

    # Volatility: India VIX against its own 50-day average. Normal wobble stays near neutral; about 75%
    # above average is full fear, about 35% below is full greed.
    vix = [v for v in (vix_closes or []) if v == v]
    if len(vix) >= 50:
        avg = sum(vix[-50:]) / 50
        ratio = vix[-1] / avg if avg else 1
        factors["volatility"] = {"score": _clip(60 - (ratio - 1) * 80), "detail": f"India VIX {vix[-1]:.1f} ({(ratio - 1) * 100:+.0f}% vs 50-day avg)"}

    # Demand for gold: gold's 20-day return against Nifty's; money moving to gold is fear.
    g, n = _ret(gold_closes or [], 20), _ret(nifty_closes, 20)
    if g is not None and n is not None:
        diff = g - n
        factors["gold"] = {"score": _clip(50 - diff * 10), "detail": f"Gold {g:+.1f}% vs Nifty {n:+.1f}% over 20 days"}

    if len(factors) < 3:
        return None
    score = round(sum(f["score"] for f in factors.values()) / len(factors))
    for f in factors.values():
        f["score"] = round(f["score"])
    zone = next(label for start, label in MOOD_ZONES if score >= start)
    return {"score": score, "zone": zone, "factors": factors}


def history_entry(feed: dict) -> dict:
    """The compact daily record kept in theme_history."""
    mood = (feed.get("market") or {}).get("mood")
    return {
        "asOf": feed["asOf"],
        # Kept daily so the Themes tab can show the last few sessions' mood.
        "mood": {"score": mood["score"], "zone": mood["zone"]} if mood else None,
        "themes": [
            {"id": t["id"], "name": t["name"], "score": t["score"], "rank": t["rank"], "state": t["state"], "ret": t["ret"], "rs": t["rs"], "breadth50": t["breadth50"],
             # For the Lab (admin): what the other lenses saw that day.
             "fit": t.get("fit"), "scoreW": t.get("scoreW"), "badges": t.get("badges"),
             "ignition": bool((t.get("ignition") or {}).get("on"))}
            for t in feed["themes"]
        ],
    }
