"""LuxRS for the RS tab: a port of the LuxRS V05.02 indicator's daily calculations.

For each stock it works out, on every session, the RS line and its 52-week high, the Trend Score
(smoothed), the Momentum Score, the bullish background, and the upward crosses the indicator alerts on;
scan.py keeps the last RS_DAYS sessions of every stock in rs_daily.

Pine behaviour reproduced:
- ta.ema / ta.rma are seeded with the SMA of the first `length` values; ta.sma / ta.highest / ta.stdev
  need a full window (ta.stdev is the population deviation).
- ta.crossover(a, b): a > b now and a <= b on the previous bar.
- request.security(..., "W") on a daily chart: historical days see the last completed week; the last
  day of a week, and the latest bar, see that week's own value.
- request.security(benchmark, ...): the benchmark's close on the same day (the last known close if the
  benchmark has no bar that day).
Inputs are the indicator's defaults: 52-week price high on, ATR adjustment off.
"""

from __future__ import annotations

import math

import numpy as np
import pandas as pd

import dvrs

RS_DAYS = 10  # sessions kept per stock
YEAR = 252

RSI_LENGTH = 14
FAST_INTRA, SLOW_INTRA = 10, 21
FAST_DAILY, SLOW_DAILY = 5, 20
FAST_WEEK, SLOW_WEEK = 3, 10
BB_LENGTH, BB_MULT = 20, 2.0
TREND_SMOOTH = 5
BULL_BACKGROUND = 20
STRONG_BULL = 60
EMA_LENGTHS = (10, 20, 50, 200)


def pine_ema(values: np.ndarray, length: int, alpha: float | None = None) -> np.ndarray:
    """ta.ema (or ta.rma with alpha = 1/length): seeded with the SMA of the first full window."""
    a = 2.0 / (length + 1) if alpha is None else alpha
    out = np.full(len(values), np.nan)
    prev = np.nan
    run = 0
    for i, v in enumerate(values):
        if math.isnan(v):
            run = 0
            prev = np.nan
            continue
        if math.isnan(prev):
            run += 1
            if run >= length:
                prev = float(np.mean(values[i - length + 1 : i + 1]))
                out[i] = prev
            continue
        prev = a * v + (1 - a) * prev
        out[i] = prev
    return out


def pine_rsi(close: np.ndarray, length: int = RSI_LENGTH) -> np.ndarray:
    change = np.diff(close, prepend=np.nan)
    up = pine_ema(np.where(np.isnan(change), np.nan, np.maximum(change, 0)), length, 1 / length)
    down = pine_ema(np.where(np.isnan(change), np.nan, np.maximum(-change, 0)), length, 1 / length)
    with np.errstate(divide="ignore", invalid="ignore"):
        rsi = np.where(down == 0, 100.0, np.where(up == 0, 0.0, 100 - 100 / (1 + up / down)))
    rsi[np.isnan(up) | np.isnan(down)] = np.nan
    return rsi


def weekly_on_daily(close: pd.Series, length: int) -> np.ndarray:
    """A weekly EMA as request.security(..., "W") shows it on each daily bar."""
    codes, weeks = pd.factorize(close.index.to_period("W-SUN"))
    weekly_close = close.groupby(codes).last().to_numpy(dtype=float)
    ema = pine_ema(weekly_close, length)
    prev = np.concatenate([[np.nan], ema[:-1]])
    last_of_week = np.r_[codes[1:] != codes[:-1], True]
    return np.where(last_of_week, ema[codes], prev[codes])


def clamp(x: np.ndarray, lo: float = -100, hi: float = 100) -> np.ndarray:
    return np.clip(x, lo, hi)


RATING_MONTHS = (1, 3, 6, 9)
# RS days: the share of the last month's sessions the stock did better than the benchmark (daily only).
RS_DAYS_SPAN = 21


def crossover(a: np.ndarray, level: float) -> np.ndarray:
    prev = np.roll(a, 1)
    prev[0] = np.nan
    return (a > level) & (prev <= level)


def ema_order_at(emas: dict[int, np.ndarray], i: int) -> str | None:
    ready = [n for n in EMA_LENGTHS if not math.isnan(emas[n][i])]
    if len(ready) < 2:
        return None
    return ",".join(str(n) for n in sorted(ready, key=lambda n: emas[n][i], reverse=True))


def rounded(v, places: int = 2):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return round(f, places) if math.isfinite(f) else None


def luxrs(df: pd.DataFrame, bench: pd.Series, year: int = YEAR) -> list[dict] | None:
    """The last RS_DAYS sessions for one stock. `df` has Close/High/Low/Volume; `bench` is the
    benchmark's daily close. Returns None without enough history. `year`: bars in a year (252 daily, 52 weekly)."""
    df = df.dropna(subset=["Close"])
    if len(df) < 60:
        return None
    idx = pd.DatetimeIndex(pd.to_datetime(df.index)).tz_localize(None).normalize()
    close_s = pd.Series(df["Close"].to_numpy(dtype=float), index=idx)
    close = close_s.to_numpy()
    volume = df["Volume"].to_numpy(dtype=float)
    b = bench.copy()
    b.index = pd.DatetimeIndex(pd.to_datetime(b.index)).tz_localize(None).normalize()
    b = b[~b.index.duplicated(keep="last")].sort_index()
    bench_close = b.reindex(b.index.union(idx)).ffill().reindex(idx).to_numpy(dtype=float)

    # RS line, normalised by the 52-week price high.
    with np.errstate(divide="ignore", invalid="ignore"):
        base_rs = np.where(bench_close != 0, close / bench_close, np.nan)
    highest52 = close_s.rolling(year, min_periods=year).max().to_numpy()
    rs = np.where(highest52 != 0, base_rs * (close / highest52), np.nan)
    rs_s = pd.Series(rs)
    prev_rs_high = rs_s.shift(1).rolling(year, min_periods=year).max().to_numpy()
    prev_price_high = close_s.shift(1).rolling(year, min_periods=year).max().to_numpy()
    rs_nh = ~np.isnan(rs) & ~np.isnan(prev_rs_high) & (rs > prev_rs_high)
    price_nh = ~np.isnan(prev_price_high) & (close > prev_price_high)
    rs_before = rs_nh & ~price_nh

    # Trend Score.
    rsi = pine_rsi(close)
    rsi_score = (rsi - 50) * 2

    def md(fast: np.ndarray, slow: np.ndarray) -> np.ndarray:
        with np.errstate(divide="ignore", invalid="ignore"):
            out = np.where(slow != 0, (fast - slow) / slow * 100, 0.0)
        return clamp(out * 5)

    ma_intra = md(pine_ema(close, FAST_INTRA), pine_ema(close, SLOW_INTRA))
    ma_daily = md(pine_ema(close, FAST_DAILY), pine_ema(close, SLOW_DAILY))
    ma_week = md(weekly_on_daily(close_s, FAST_WEEK), weekly_on_daily(close_s, SLOW_WEEK))
    ma_score = (ma_intra + ma_daily + ma_week) / 3

    basis = close_s.rolling(BB_LENGTH, min_periods=BB_LENGTH).mean().to_numpy()
    dev = BB_MULT * close_s.rolling(BB_LENGTH, min_periods=BB_LENGTH).std(ddof=0).to_numpy()
    rng = 2 * dev
    with np.errstate(divide="ignore", invalid="ignore"):
        bb_pos = np.where(rng != 0, (close - (basis - dev)) / rng * 100, 50.0)
    bb_score = (bb_pos - 50) * 2

    prev_bench = np.roll(bench_close, 1)
    prev_bench[0] = np.nan
    prev_close = np.roll(close, 1)
    prev_close[0] = np.nan
    with np.errstate(divide="ignore", invalid="ignore"):
        market_change = np.where(prev_bench != 0, (bench_close - prev_bench) / prev_bench * 100, 0.0)
        stock_change = np.where(prev_close != 0, (close - prev_close) / prev_close * 100, 0.0)
    rs_score = clamp((stock_change - market_change) * 10)
    ahead = pd.Series(np.where(np.isfinite(stock_change) & np.isfinite(market_change), stock_change > market_change, np.nan))
    ahead_share = (ahead.rolling(RS_DAYS_SPAN, min_periods=RS_DAYS_SPAN).mean() * 100).to_numpy()

    trend = rsi_score * 0.25 + ma_score * 0.35 + bb_score * 0.20 + rs_score * 0.20
    smooth = pine_ema(trend, TREND_SMOOTH)

    bg = smooth > BULL_BACKGROUND
    bg_prev = np.roll(bg, 1)
    bg_prev[0] = False
    bg_started = bg & ~bg_prev
    trend_up = crossover(smooth, 0)
    strong_bull = crossover(smooth, STRONG_BULL)

    # Context for the table.
    emas = {n: pine_ema(close, n) for n in EMA_LENGTHS}
    vol_prev = pd.Series(volume).shift(1).rolling(21, min_periods=21).mean().to_numpy()

    # RS Rating (O'Neil style): the price change against the benchmark over the last 3, 6, 9 and 12
    # months, the latest quarter counted twice; ranked across all stocks in add_ratings.
    q = year // 4
    with np.errstate(divide="ignore", invalid="ignore"):
        perf = sum(w * (base_rs / np.roll(base_rs, k * q)) for w, k in ((2, 1), (1, 2), (1, 3), (1, 4))) / 5
    perf[: year] = np.nan
    # The same comparison over one plain period each: 1, 3, 6 and 9 months (daily candles only).
    periods = []
    if year >= 100:
        for m in RATING_MONTHS:
            n = round(year * m / 12)
            with np.errstate(divide="ignore", invalid="ignore"):
                p = base_rs / np.roll(base_rs, n)
            p[:n] = np.nan
            periods.append(p)

    # Minervini's Trend Template (all but the RS Rating rule, added in add_ratings). Weekly candles use
    # the same spans in weeks (10/30/40, rising over 4 weeks).
    wk = year < 100
    a50, a150, a200 = (close_s.rolling(n, min_periods=n).mean().to_numpy() for n in ((10, 30, 40) if wk else (50, 150, 200)))
    up = 4 if wk else 21
    low52 = close_s.rolling(year, min_periods=year).min().to_numpy()
    with np.errstate(invalid="ignore"):
        tt = (
            (close > a150) & (close > a200) & (a150 > a200)
            & (a200 > np.roll(a200, up)) & (a50 > a150) & (close > a50)
            & (close >= low52 * 1.3) & (close >= highest52 * 0.75)
        )
    tt[: year] = False

    days = [d.strftime("%Y-%m-%d") for d in idx]
    ltp = rounded(close[-1])
    dv = dvrs.readings(close, base_rs, year, RS_DAYS, pine_ema, pine_rsi)
    dv_from = len(close) - len(dv)
    out = []
    for i in range(max(0, len(close) - RS_DAYS), len(close)):
        out.append(
            {
                "day": days[i],
                "ts": rounded(smooth[i], 1),
                "ms": rounded(rsi_score[i], 1),
                "rs_nh": bool(rs_nh[i]),
                "rs_before": bool(rs_before[i]),
                "bg": bool(bg[i]),
                "bg_started": bool(bg_started[i]),
                "trend_up": bool(trend_up[i]),
                "strong_bull": bool(strong_bull[i]),
                "close": rounded(close[i]),
                "day_change": rounded(stock_change[i]),
                "market_change": rounded(market_change[i]),
                "from_high52": rounded((close[i] / highest52[i] - 1) * 100) if not math.isnan(highest52[i]) else None,
                "rvol": rounded(volume[i] / vol_prev[i]) if vol_prev[i] and not math.isnan(vol_prev[i]) else None,
                "rsi": rounded(rsi[i], 1),
                # 70+: RSI first closes above 70 on this day (the chart's Momentum mark).
                "rsi70": bool(i > 0 and rsi[i] > 70 and not rsi[i - 1] > 70),
                "ema_order": ema_order_at(emas, i),
                "ltp": ltp,
                "_perf": float(perf[i]) if np.isfinite(perf[i]) else None,
                **({"_perfs": [float(p[i]) if np.isfinite(p[i]) else None for p in periods]} if periods else {}),
                **({"rs_days": int(round(ahead_share[i])) if np.isfinite(ahead_share[i]) else None} if periods else {}),
                "_tt": bool(tt[i]),
                **dv[i - dv_from],
            }
        )
    return out


def percentiles(rows: list[dict], values: list[float | None]) -> list[int | None]:
    """Each value's place from 1 to 99 among all rows of the same day (None stays None)."""
    by_day: dict[str, list[tuple[float, int]]] = {}
    for i, v in enumerate(values):
        if v is not None:
            by_day.setdefault(rows[i]["day"], []).append((v, i))
    out: list[int | None] = [None] * len(values)
    for items in by_day.values():
        items.sort(key=lambda x: x[0])
        n = len(items)
        for k, (_, i) in enumerate(items):
            out[i] = max(1, min(99, int(k / max(n - 1, 1) * 98) + 1))
    return out


def add_ratings(rows: list[dict]) -> None:
    """RS Rating 1–99 per day: each stock's percentile among all stocks that day (O'Neil's scale)."""
    for r, v in zip(rows, percentiles(rows, [r.pop("_perf", None) for r in rows])):
        r["rs_rating"] = v
    # rs_ratings: 1, 3, 6 and 9 months, then the rating itself (12 months). Daily readings only.
    if rows and "_perfs" in rows[0]:
        perfs = [r.pop("_perfs") for r in rows]
        ranked = [percentiles(rows, [p[k] for p in perfs]) for k in range(len(RATING_MONTHS))]
        for i, r in enumerate(rows):
            r["rs_ratings"] = [*(column[i] for column in ranked), r["rs_rating"]]
    for r in rows:
        r["tt"] = bool(r.pop("_tt", False) and (r["rs_rating"] or 0) >= 70)
