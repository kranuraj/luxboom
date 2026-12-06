"""RT (retest) tab: GD Breakouts whose price came back to the 10 / 20 EMA, and inside candles after the breakout.

For each GD Breakout in the last WINDOW sessions:
  - invalid (left out) once a close goes below the 50 EMA or below the GD candle's low;
  - a retest: a later low within TOUCH of the 10 or 20 EMA (the 20 EMA when both);
  - Bounced: a close above the (latest) retest candle's high after it; otherwise Retesting;
  - inside: every candle since the breakout inside the breakout ("mother") candle's range, and whether the
    latest candle is an inside bar of the one before.
Pine-style EMAs (seeded with the SMA), as in the screener.
"""

from __future__ import annotations

import math

WINDOW = 15  # sessions after the breakout
TOUCH = 0.01  # low within 1% of the EMA counts as a touch

# Tightness and volume contraction (VCP / Crabel / TTM / IBD ideas; starting values, to be tuned on real data).
TIGHT_CLOSES = {"D": 1.5, "W": 2.0}  # last 3 closes within this % (on weekly: IBD's 3-weeks-tight)
DRY_UP = 0.7  # volume under 70% of its average
SQUEEZE_KC = 1.5  # Bollinger (20, 2) inside Keltner (20, 1.5 ATR)


def tightness(o, h, l, c, v, inside: bool, timeframe: str = "D") -> dict:
    """Tightness and volume contraction on the latest candle, and a 0–100 score (higher = tighter)."""
    n = len(c)
    rng = [h[i] - l[i] for i in range(n)]
    last = n - 1
    nr7 = n >= 7 and rng[last] <= min(rng[-7:])
    spread3 = (max(c[-3:]) - min(c[-3:])) / c[last] * 100 if c[last] else math.nan
    r5 = sum(rng[-5:]) / 5
    r20 = sum(rng[-20:]) / 20
    range_ratio = r5 / r20 if r20 else math.nan
    # TTM squeeze: Bollinger Bands (20, 2) inside the Keltner Channel (20, 1.5 × ATR 20).
    w = c[-20:]
    mid = sum(w) / 20
    sd = math.sqrt(sum((x - mid) ** 2 for x in w) / 20)
    trs = [max(h[i] - l[i], abs(h[i] - c[i - 1]), abs(l[i] - c[i - 1])) for i in range(n - 20, n)]
    atr = sum(trs) / 20
    squeeze = 2 * sd < SQUEEZE_KC * atr
    avg20 = sum(v[-21:-1]) / 20
    vol_ratio = v[last] / avg20 if avg20 else math.nan
    lowest10 = v[last] <= min(v[-10:])
    dry = (math.isfinite(vol_ratio) and vol_ratio < DRY_UP) or lowest10
    vol_falling = (sum(v[-10:]) / 10) < (sum(v[-50:]) / 50) if n >= 50 else False
    # Pocket pivot: an up close on more volume than any down day in the 10 sessions before.
    downs = [v[i] for i in range(max(1, last - 10), last) if c[i] < c[i - 1]]
    pocket = c[last] > c[last - 1] and bool(downs) and v[last] > max(downs)

    def clamp(x):
        return max(0.0, min(1.0, x))

    tc = TIGHT_CLOSES[timeframe]
    score = (
        30 * (clamp((1 - range_ratio) / 0.5) if math.isfinite(range_ratio) else 0)
        + 20 * (1.0 if spread3 <= tc else clamp((4 * tc / 1.5 - spread3) / (4 * tc / 1.5 - tc)))
        + 15 * squeeze
        + 10 * nr7
        + 5 * inside
        + 15 * (clamp((1 - vol_ratio) / 0.5) if math.isfinite(vol_ratio) else 0)
        + 5 * vol_falling
    )
    return {
        "tight": int(round(score)),
        "nr7": bool(nr7),
        "squeeze": bool(squeeze),
        "dry_up": bool(dry),
        "pocket_pivot": bool(pocket),
        "spread3": _r(spread3),
        "range_ratio": _r(range_ratio),
        "vol_ratio": _r(vol_ratio),
    }


def ema(values: list[float], length: int) -> list[float]:
    out = [math.nan] * len(values)
    k = 2 / (length + 1)
    prev = math.nan
    run = 0
    for i, v in enumerate(values):
        if math.isnan(v):
            prev, run = math.nan, 0
            continue
        if math.isnan(prev):
            run += 1
            if run >= length:
                prev = sum(values[i - length + 1 : i + 1]) / length
                out[i] = prev
            continue
        prev = v * k + prev * (1 - k)
        out[i] = prev
    return out


def _rsi(c: list[float], n: int = 14) -> float | None:
    if len(c) <= n:
        return None
    gains = [max(c[i] - c[i - 1], 0) for i in range(1, len(c))]
    losses = [max(c[i - 1] - c[i], 0) for i in range(1, len(c))]
    ag, al = sum(gains[:n]) / n, sum(losses[:n]) / n
    for g, l in zip(gains[n:], losses[n:]):
        ag, al = (ag * (n - 1) + g) / n, (al * (n - 1) + l) / n
    return 100.0 if al == 0 else 100 - 100 / (1 + ag / al)


def _rsi70(c: list[float]) -> bool:
    """RSI (14) first closes above 70 on the latest candle (the chart's Momentum mark)."""
    now, prev = _rsi(c), _rsi(c[:-1])
    return bool(now is not None and now > 70 and not (prev is not None and prev > 70))


def _r(v: float | None, p: int = 2) -> float | None:
    return round(v, p) if v is not None and math.isfinite(v) else None


def retests(dates, o, h, l, c, v, signals, timeframe: str = "D") -> list[dict]:
    """Rows for this stock (see the module note). `signals`: find_signals output for the same candles."""
    n = len(c)
    if n < 60:
        return []
    e10, e20, e50 = ema(c, 10), ema(c, 20), ema(c, 50)
    e200 = ema(c, 200)
    last = n - 1
    out = []
    for s in signals:
        if s.kind != "breakout" or last - s.index > WINDOW:
            continue
        bi, di = s.index, s.dot_index
        stop = l[di]
        after = range(bi + 1, n)
        if any(c[j] < e50[j] or c[j] < stop for j in after if not math.isnan(e50[j])):
            continue
        touches = [j for j in after if (l[j] <= e10[j] * (1 + TOUCH)) or (l[j] <= e20[j] * (1 + TOUCH))]
        if not touches:
            continue
        r = touches[-1]
        bounce = next((k for k in range(r + 1, n) if c[k] > h[r]), None)
        deep = l[r] <= e20[r] * (1 + TOUCH)
        inside_all = all(h[j] <= h[bi] and l[j] >= l[bi] for j in after) and last > bi
        vals = {10: e10[last], 20: e20[last], 50: e50[last], 200: e200[last]}
        ready = [k for k in (10, 20, 50, 200) if not math.isnan(vals[k])]
        avg21 = sum(v[last - 21 : last]) / 21 if last >= 21 else math.nan
        out.append(
            {
                "breakout_date": dates[bi],
                "dot_date": dates[di],
                "touch_date": dates[r],
                "status": "bounced" if bounce is not None else "retesting",
                "bounce_date": dates[bounce] if bounce is not None else None,
                "ema": 20 if deep else 10,
                "trigger": _r(h[bi] if inside_all else h[r]),
                "stop": _r(stop),
                "risk_pct": _r((stop / c[last] - 1) * 100),
                "dist10": _r((c[last] / e10[last] - 1) * 100),
                "dist20": _r((c[last] / e20[last] - 1) * 100),
                "inside_count": (last - bi) if inside_all else 0,
                "inside_bar": bool(last >= 1 and h[last] <= h[last - 1] and l[last] >= l[last - 1]),
                "close": _r(c[last]),
                "rsi": _r(_rsi(c), 1),
                "rsi70": _rsi70(c),
                "rvol": _r(v[last] / avg21) if avg21 and math.isfinite(avg21) else None,
                "ema_order": ",".join(str(k) for k in sorted(ready, key=lambda k: -vals[k])) if len(ready) >= 2 else None,
                **tightness(o, h, l, c, v, inside_all or (h[last] <= h[last - 1] and l[last] >= l[last - 1]), timeframe),
            }
        )
    # One row per stock a day: with two breakouts in the window, the most recent one.
    return [max(out, key=lambda row: row["breakout_date"])] if out else []
