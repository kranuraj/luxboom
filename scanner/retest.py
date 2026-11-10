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


def _r(v: float | None, p: int = 2) -> float | None:
    return round(v, p) if v is not None and math.isfinite(v) else None


def retests(dates, o, h, l, c, v, signals) -> list[dict]:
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
                "rvol": _r(v[last] / avg21) if avg21 and math.isfinite(avg21) else None,
                "ema_order": ",".join(str(k) for k in sorted(ready, key=lambda k: -vals[k])) if len(ready) >= 2 else None,
            }
        )
    return out
