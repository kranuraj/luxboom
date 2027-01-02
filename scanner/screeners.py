"""The admin's screeners (supabase/screeners.sql, Admin → Screeners), run at the end of each scan on the
exact candles the scan just used (screener_data.py), so nothing extra is downloaded. Each switched-on
screener's matches replace the last ones. Rule screeners are the tree lib/screeners/rules.ts reads from
the admin's criteria; built-in ones (VCP) are worked out here. Never fails the scan.

Usage: python screeners.py NSE
"""

from __future__ import annotations

import math
import os
import sys
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import requests

import big_movers
import canslim
import double_bottom
import gap_follow
import momentum_monthly
import patterns
import tight_leaders
import screener_data
import volume_gap

MAX_HITS = 500


def log(msg: str) -> None:
    print(msg, flush=True)


# ── Candles ──────────────────────────────────────────────────────────────────────────────────────────

def load_candles(exchange: str) -> dict[str, pd.DataFrame]:
    """The candles this run's scan used (screener_data.py); nothing when this run didn't scan it."""
    try:
        return screener_data.load(exchange)
    except Exception as e:  # noqa: BLE001
        log(f"No candles from this run's {exchange} scan: {e}")
        return {}


def resample(df: pd.DataFrame, tf: str) -> pd.DataFrame:
    """Weekly (Monday–Friday) or monthly candles, each dated by its last trading day; the current one is
    provisional, as on the chart."""
    if tf == "D":
        return df
    per = pd.DatetimeIndex(df.index).to_period("W-FRI" if tf == "W" else "M")
    g = df.groupby(per)
    out = g.agg({"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"})
    # Each period's last trading day. (Not g.apply: that runs Python once per week of every stock.)
    out.index = pd.DatetimeIndex(pd.Series(df.index, index=df.index).groupby(per).last().to_numpy())
    return out.dropna(subset=["Open", "High", "Low", "Close"])


# ── Indicators (TradingView's definitions) ───────────────────────────────────────────────────────────

def rma(s: pd.Series, n: int) -> pd.Series:
    """Wilder's average, seeded with the simple average of the first n values."""
    a = s.to_numpy(dtype=float)
    out = np.full(len(a), np.nan)
    start = next((i for i in range(len(a)) if not math.isnan(a[i])), len(a))
    if len(a) - start < n:
        return pd.Series(out, index=s.index)
    prev = float(np.mean(a[start : start + n]))
    out[start + n - 1] = prev
    # Plain Python numbers: the same arithmetic, several times faster than numpy's one by one.
    for i, x in enumerate(a[start + n :].tolist(), start + n):
        prev = (prev * (n - 1) + x) / n
        out[i] = prev
    return pd.Series(out, index=s.index)


def ema(s: pd.Series, n: int) -> pd.Series:
    """Seeded with the simple average of the first n values, as TradingView does."""
    a = s.to_numpy(dtype=float)
    out = np.full(len(a), np.nan)
    if len(a) < n:
        return pd.Series(out, index=s.index)
    k = 2 / (n + 1)
    prev = float(np.mean(a[:n]))
    out[n - 1] = prev
    for i, x in enumerate(a[n:].tolist(), n):
        prev = x * k + prev * (1 - k)
        out[i] = prev
    return pd.Series(out, index=s.index)


def wma(s: pd.Series, n: int) -> pd.Series:
    w = np.arange(1, n + 1, dtype=float)
    total = w.sum()
    a = s.to_numpy(dtype=float)
    a = np.where(np.isinf(a), np.nan, a)  # as rolling() treats them
    out = np.full(len(a), np.nan)
    if len(a) >= n:
        # Each window's dot product directly: rolling().apply was several times slower.
        out[n - 1 :] = [np.dot(x, w) / total for x in np.lib.stride_tricks.sliding_window_view(a, n)]
    return pd.Series(out, index=s.index)


def true_range(df: pd.DataFrame) -> pd.Series:
    h, l = df["High"].to_numpy(float), df["Low"].to_numpy(float)
    pc = df["Close"].shift(1).to_numpy(float)
    # fmax ignores a missing value, as a column-wise max does (the first day has no previous close).
    return pd.Series(np.fmax(np.fmax(h - l, np.abs(h - pc)), np.abs(l - pc)), index=df.index)


def rsi(close: pd.Series, n: int) -> pd.Series:
    d = close.diff()
    up = rma(d.clip(lower=0).fillna(0).iloc[1:], n).reindex(close.index)
    dn = rma((-d).clip(lower=0).fillna(0).iloc[1:], n).reindex(close.index)
    return pd.Series(np.where(dn == 0, 100.0, 100 - 100 / (1 + up / dn.replace(0, np.nan))), index=close.index).where(up.notna())


def adx(df: pd.DataFrame, n: int) -> pd.Series:
    up = df["High"].diff()
    dn = -df["Low"].diff()
    plus = pd.Series(np.where((up > dn) & (up > 0), up, 0.0), index=df.index).iloc[1:]
    minus = pd.Series(np.where((dn > up) & (dn > 0), dn, 0.0), index=df.index).iloc[1:]
    tr = rma(true_range(df).iloc[1:], n)
    pdi = 100 * rma(plus, n) / tr
    mdi = 100 * rma(minus, n) / tr
    dx = 100 * (pdi - mdi).abs() / (pdi + mdi).replace(0, np.nan)
    return rma(dx.fillna(0), n).reindex(df.index)


# ── Rules (the tree from lib/screeners/rules.ts) ─────────────────────────────────────────────────────

FIELD = {"open": "Open", "high": "High", "low": "Low", "close": "Close", "volume": "Volume"}


class Stock:
    """One stock's candles in each timeframe, and every series a rule asks for, worked out once."""

    def __init__(self, df: pd.DataFrame):
        self.tf = {"D": df}
        self.memo: dict[str, pd.Series] = {}
        self.bases: list[dict] | None = None

    def vcps(self) -> list[dict]:
        if self.bases is None:
            self.bases = vcps(self.tf["D"])
        return self.bases

    def frame(self, tf: str) -> pd.DataFrame:
        if tf not in self.tf:
            self.tf[tf] = resample(self.tf["D"], tf)
        return self.tf[tf]

    def series(self, node: dict) -> pd.Series:
        """The node's value on every bar of its own timeframe (ago not applied)."""
        k = node["k"]
        if k == "field":
            return self.frame(node["tf"])[FIELD[node["f"]]].astype(float)
        if k == "fn":
            key = repr(sorted((a, repr(b)) for a, b in node.items() if a != "ago"))
            if key in self.memo:
                return self.memo[key]
            tf, n, fn = node["tf"], int(node["n"]), node["fn"]
            df = self.frame(tf)
            src = self.at_tf(node["of"], tf) if node.get("of") else df["Close"].astype(float)
            out = {
                "ema": lambda: ema(src, n),
                "sma": lambda: src.rolling(n).mean(),
                "avg": lambda: src.rolling(n).mean(),
                "wma": lambda: wma(src, n),
                "max": lambda: src.rolling(n).max(),
                "min": lambda: src.rolling(n).min(),
                "abs": lambda: src.abs(),
                "rsi": lambda: rsi(df["Close"].astype(float), n),
                "atr": lambda: rma(true_range(df).iloc[1:], n).reindex(df.index),
                "adx": lambda: adx(df, n),
            }[fn]()
            self.memo[key] = out
            return out
        raise ValueError(k)

    def at_tf(self, node: dict, tf: str) -> pd.Series:
        """A node as a series on timeframe tf's bars (for a function's input), with its ago applied."""
        if node["k"] == "num":
            return pd.Series(float(node["v"]), index=self.frame(tf).index)
        if node["k"] == "bin":
            return arith(node["o"], self.at_tf(node["l"], tf), self.at_tf(node["r"], tf))
        s = self.series(node).shift(int(node.get("ago", 0)))
        if node["tf"] == tf:
            return s
        # Another timeframe's value as of each bar (the last finished-or-current one).
        return s.reindex(self.frame(tf).index, method="ffill")

    def value(self, node: dict) -> float:
        k = node["k"]
        if k == "num":
            return float(node["v"])
        if k == "bin":
            return float(arith(node["o"], self.value(node["l"]), self.value(node["r"])))
        s = self.series(node)
        i = len(s) - 1 - int(node.get("ago", 0))
        return float(s.iloc[i]) if 0 <= i < len(s) else math.nan

    def test(self, cond: dict) -> bool:
        k = cond["k"]
        if k == "and":
            return all(self.test(c) for c in cond["parts"])
        if k == "or":
            return any(self.test(c) for c in cond["parts"])
        if k == "skip":
            return True
        a, b = self.value(cond["l"]), self.value(cond["r"])
        if math.isnan(a) or math.isnan(b):
            return False
        return {">": a > b, ">=": a >= b, "<": a < b, "<=": a <= b, "=": abs(a - b) <= 1e-9 * max(1.0, abs(b))}[cond["o"]]


_stocks: dict[str, Stock] = {}


def stock_of(sym: str, df: pd.DataFrame) -> Stock:
    """One Stock per symbol for the whole run, so every screener and line count shares its weekly and
    monthly candles and indicators instead of working them out again."""
    st = _stocks.get(sym)
    if st is None or st.tf["D"] is not df:
        st = _stocks[sym] = Stock(df)
    return st


def arith(o: str, a, b):
    if o == "+":
        return a + b
    if o == "-":
        return a - b
    if o == "*":
        return a * b
    if isinstance(b, pd.Series):
        return a / b.replace(0, np.nan)
    return a / b if b else math.nan


# ── VCP (the same finder as the chart: lib/chart/patterns.ts vcps, docs/vcp.md) ─────────────────────

def swings(h, l, cl):
    n = len(cl)
    out = []
    if n < 3:
        return out
    atr = h[0] - l[0]
    d = 0
    hi_bar, hi_p, lo_bar, lo_p = 0, h[0], 0, l[0]
    for i in range(1, n):
        tr = max(h[i] - l[i], abs(h[i] - cl[i - 1]), abs(l[i] - cl[i - 1]))
        atr = (atr * 13 + tr) / 14

        def th(p):
            return max(0.03 * p, 1.5 * atr)

        if d >= 0 and h[i] > hi_p:
            hi_bar, hi_p = i, h[i]
        if d <= 0 and l[i] < lo_p:
            lo_bar, lo_p = i, l[i]
        if d >= 0 and hi_bar < i and l[i] < hi_p - th(hi_p):
            out.append((hi_bar, hi_p, True))
            d = -1
            lo_bar, lo_p = i, l[i]
        elif d <= 0 and lo_bar < i and h[i] > lo_p + th(lo_p):
            out.append((lo_bar, lo_p, False))
            d = 1
            hi_bar, hi_p = i, h[i]
    out.append((hi_bar, hi_p, True) if d > 0 else (lo_bar, lo_p, False))
    return out


def vcps(df: pd.DataFrame) -> list[dict]:
    h = df["High"].to_numpy(float)
    l = df["Low"].to_numpy(float)
    cl = df["Close"].to_numpy(float)
    v = np.nan_to_num(df["Volume"].to_numpy(float))
    n = len(cl)
    sw = swings(h, l, cl)

    def sma(src, length, i):
        if i < length - 1:
            return math.nan
        return float(np.sum(np.nan_to_num(src[i - length + 1 : i + 1]))) / length

    def avg_vol(a, b):
        return float(np.sum(v[a : b + 1])) / max(1, b - a + 1)

    out = []
    busy = -1
    for s in range(len(sw)):
        b0, h0, is_high = sw[s]
        if not is_high or b0 <= busy:
            continue
        prior_low = float(np.min(l[max(0, b0 - 120) : b0])) if b0 > 0 else math.inf
        s50 = sma(cl, 50, b0)
        if not (h0 >= prior_low * 1.25) or not (cl[b0] > s50):
            continue
        pts = [(b0, h0)]
        depths: list[float] = []
        best = None
        k = s + 1
        while k + 1 <= len(sw):
            lo = sw[k] if k < len(sw) else None
            if not lo or lo[2]:
                break
            prev_high = pts[-1][1]
            dd = (prev_high - lo[1]) / prev_high * 100
            prev_low = pts[-2][1] if len(pts) > 1 else -math.inf
            if (dd < 6 or dd > 50) if not depths else (dd > depths[-1] * 1.2 or lo[1] < prev_low * 0.98):
                break
            if lo[0] - b0 > 300:
                break
            pts.append((lo[0], lo[1]))
            depths.append(dd)
            if len(depths) >= 2 and dd <= 15 and dd <= depths[0] * 0.7 and lo[0] - b0 >= 10:
                best = (list(pts), list(depths))
            hi = sw[k + 1] if k + 1 < len(sw) else None
            if not hi or not hi[2] or hi[1] > h0 * 1.03 or hi[1] > prev_high * 1.03 or len(depths) >= 6:
                break
            pts.append((hi[0], hi[1]))
            k += 2
        if not best:
            continue
        bpts, bdepths = best
        last_low = bpts[-1]
        e = last_low[0]
        hi52 = float(np.max(h[max(0, e - 250) : e + 1]))
        lo52 = float(np.min(l[max(0, e - 250) : e + 1]))
        a50, a200, a200ago = sma(cl, 50, e), sma(cl, 200, e), sma(cl, 200, e - 25)
        trend_ok = (
            cl[e] >= 0.75 * hi52
            and cl[e] >= 1.3 * lo52
            and cl[e] > a50 * 0.97
            and (math.isnan(a200) or (a50 > a200 and (math.isnan(a200ago) or a200 >= a200ago)))
        )
        if not trend_ok:
            continue
        pivot_pt = bpts[-2]
        pivot = pivot_pt[1]
        first = bpts[1][0]
        dry = avg_vol(bpts[-2][0], e) / max(1.0, avg_vol(b0, first))
        if not (dry < 1):
            continue
        brk = -1
        dead = False
        for kk in range(e + 1, min(n, e + 31)):
            if cl[kk] < last_low[1]:
                dead = True
                break
            if cl[kk] > pivot:
                brk = kk
                break
        if dead or (brk < 0 and n - 1 > e + 30):
            continue
        av50 = sma(v, 50, brk - 1) if brk >= 0 else math.nan
        out.append({
            "depths": [round(float(x), 1) for x in bdepths],
            "pivot": float(pivot),
            "brk": brk,
            "brkVol": round(float(v[brk] / av50), 1) if brk >= 0 and av50 > 0 else 0,
            "dry": round(float(dry), 2),
            "start": b0,
        })
        busy = brk if brk >= 0 else n
    return out


def vcp_hit(df: pd.DataFrame, kind: str, found: list[dict] | None = None) -> dict | None:
    """The latest VCP, if it is forming now (vcp_forming) or broke out on the last bar (vcp_breakout)."""
    found = vcps(df) if found is None else found
    if not found:
        return None
    p = found[-1]
    last = len(df) - 1
    if kind == "vcp_breakout" and p["brk"] != last:
        return None
    if kind == "vcp_forming" and p["brk"] != -1:
        return None
    weeks = max(1, round((last if p["brk"] < 0 else p["brk"]) - p["start"]) // 5)
    return {
        "t": len(p["depths"]),
        "depths": p["depths"],
        "pivot": round(float(p["pivot"]), 2),
        "dry": p["dry"],
        "weeks": weeks,
        **({"vol": p["brkVol"]} if kind == "vcp_breakout" else {}),
    }


# ── LuxLead (admin only, being validated) ───────────────────────────────────────────────────────────
# A leader breaking out: the market is healthy, the stock is near its 52-week high with its RS line near
# its own high, it has rested in a tight base, and today it closes above the base on strong volume.

LEAD_BASE = 15          # days in the base before today
LEAD_BASE_MAX = 12.0    # base depth, % of its high
LEAD_NEAR_HIGH = 0.90   # close within 10% of the 52-week high
LEAD_RS_NEAR = 0.97     # RS line within 3% of its 52-week high
LEAD_VOL = 1.5          # today's volume vs its 50-day average


def market_ok(nifty: pd.DataFrame | None) -> bool:
    """Nifty 50 closes above its 50-day EMA, and the 21-day EMA is above the 50-day."""
    if nifty is None or len(nifty) < 60:
        return False
    c = nifty["Close"].astype(float)
    e21, e50 = ema(c, 21), ema(c, 50)
    return bool(c.iloc[-1] > e50.iloc[-1] and e21.iloc[-1] > e50.iloc[-1])


def luxlead_hit(df: pd.DataFrame, bench: pd.Series | None) -> dict | None:
    if bench is None or len(df) < 260:
        return None
    c, h, l, v = (df[k].astype(float) for k in ("Close", "High", "Low", "Volume"))
    close = c.iloc[-1]
    if not close >= 20:
        return None
    high52 = h.iloc[-252:].max()
    if close < LEAD_NEAR_HIGH * high52:
        return None
    rs = (c / bench.reindex(c.index).ffill()).dropna()
    if len(rs) < 200:
        return None
    rs_high = rs.iloc[-252:].max()
    if rs.iloc[-1] < LEAD_RS_NEAR * rs_high:
        return None
    base_h, base_l = h.iloc[-LEAD_BASE - 1 : -1], l.iloc[-LEAD_BASE - 1 : -1]
    pivot = base_h.max()
    depth = (pivot - base_l.min()) / pivot * 100
    if depth > LEAD_BASE_MAX:
        return None
    if not (close > pivot and c.iloc[-2] <= pivot):
        return None
    avg_v = v.iloc[-51:-1].mean()
    if not avg_v or v.iloc[-1] < LEAD_VOL * avg_v:
        return None
    return {
        "pivot": round(float(pivot), 2),
        "base": round(float(depth), 1),
        "vol": round(float(v.iloc[-1] / avg_v), 1),
        "high52": round(float((close / high52 - 1) * 100), 1),
        "rs": round(float((rs.iloc[-1] / rs_high - 1) * 100), 1),
    }


LEAD_DAYS = 5


def luxlead_recent(df: pd.DataFrame, bench: pd.Series | None) -> dict | None:
    """A LuxLead breakout today or in the last few sessions, still holding above its pivot. (Today alone
    emptied the list every morning: a scan during the session has only part of the day's volume.)"""
    close = float(df["Close"].iloc[-1])
    for k in range(LEAD_DAYS):
        info = luxlead_hit(df.iloc[: len(df) - k] if k else df, bench)
        if info is not None:
            if close <= info["pivot"]:
                return None
            return {**info, "days": k}
    return None


# ── Stage 2 (Weinstein), the same engine as the chart's Stage analysis ──────────────────────────────

def stage_weekly(w: pd.DataFrame, bench: pd.Series | None = None) -> dict:
    """Stan Weinstein's stages on weekly candles, week by week (a port of lib/chart/stage.ts)."""
    MA_LEN, SLOPE_LB, FLAT, MIN_WEEKS, CONFIRM, LOCK, BRK, BUF = 30, 4, 0.75, 6, 4, 13, 2, 3
    VOL_MULT, HOLD, LATE_DIST, LATE_AGE = 2, 4, 25, 30
    nan = math.nan
    close = w["Close"].astype(float).tolist(); high = w["High"].astype(float).tolist(); low = w["Low"].astype(float).tolist()
    ma = w["Close"].astype(float).rolling(MA_LEN).mean().tolist()
    avg = w["Volume"].astype(float).rolling(10).mean().tolist()
    vol = w["Volume"].astype(float).tolist()
    hi26 = w["High"].astype(float).rolling(26).max().tolist()
    lo26 = w["Low"].astype(float).rolling(26).min().tolist()
    if bench is not None:
        ratio = w["Close"].astype(float) / bench.where(bench > 0)
        rs = ((ratio / ratio.rolling(52).mean() - 1) * 100).tolist()
    else:
        rs = [nan] * len(close)
    out = {k: [] for k in ("stage", "age", "volBreak", "dist", "late")}
    out["rs"] = rs
    stage = age = notUp = notDown = above = sinceTrough = 0
    peak = trough = hiSince = boxHi = boxLo = nan
    for i in range(len(close)):
        c, h, l, m = close[i], high[i], low[i], ma[i]
        pm = ma[i - SLOPE_LB] if i >= SLOPE_LB else nan
        slope = (m - pm) / pm * 100 if pm == pm and pm else nan
        av = avg[i - 1] if i > 0 else nan
        vr = vol[i] / av if av == av and av > 0 else nan
        notUp = notUp + 1 if slope <= FLAT else 0
        notDown = notDown + 1 if slope >= -FLAT else 0
        mature = age >= MIN_WEEKS
        maNotDn, maDn = slope >= -FLAT, slope < -FLAT
        clears = stage in (1, 3) and c > boxHi * (1 + BRK / 100)
        above = above + 1 if clears else 0
        confirmed = vr >= VOL_MULT or (above >= HOLD and slope > FLAT)
        s = stage
        if slope != slope:
            s = 0
        elif stage == 0:
            s = 2 if c > m and slope > FLAT else 4 if c < m and maDn else 1 if c < m else 3
        elif stage == 1 and mature:
            if clears and c > m and maNotDn and confirmed: s = 2
            elif c < boxLo * (1 - BRK / 100): s = 4
        elif stage == 2 and mature and notUp >= CONFIRM:
            s = 3
        elif stage == 3 and mature:
            if clears and c > m and maNotDn and confirmed: s = 2
            elif (age > LOCK and c < boxLo * (1 - BRK / 100)) or (maDn and c < m * (1 - BUF / 100) and c < boxLo): s = 4
        elif stage == 4 and mature and notDown >= CONFIRM and sinceTrough >= CONFIRM:
            s = 1
        prev = stage
        out["volBreak"].append(prev in (1, 3) and s == 2 and vr >= VOL_MULT)
        age = age + 1 if s == prev else 1
        if s != prev: above = 0
        stage = s
        if s != prev:
            if s == 2:
                peak = hi26[i] if prev == 0 else h; boxHi = boxLo = nan
            elif s == 3:
                boxHi = hi26[i] if prev == 0 else (h if peak != peak else peak); boxLo = lo26[i] if prev == 0 else l
            elif s == 4:
                trough = lo26[i] if prev == 0 else l; sinceTrough = 0; hiSince = h; boxHi = boxLo = nan
            elif s == 1:
                boxLo = lo26[i] if prev == 0 else (l if trough != trough else trough)
                boxHi = hi26[i] if prev == 0 else (h if hiSince != hiSince else max(hiSince, h))
        elif s == 2: peak = max(peak, h)
        elif s == 4:
            if l < trough: trough = l; sinceTrough = 0; hiSince = h
            else: sinceTrough += 1; hiSince = max(hiSince, h)
        elif s == 3 and age <= LOCK: boxLo = min(boxLo, l)
        elif s == 1 and age <= LOCK: boxHi = max(boxHi, h)
        dist = (c - m) / m * 100 if m == m and m else nan
        fading = i >= 13 and rs[i] < rs[i - 13]
        out["late"].append(s == 2 and (dist >= LATE_DIST or (age >= LATE_AGE and fading)))
        out["stage"].append(s); out["age"].append(age); out["dist"].append(dist)
    return out


def stage2_hit(df: pd.DataFrame, bench: pd.Series | None, w: pd.DataFrame | None = None) -> dict | None:
    """A stock that entered Stage 2 in the last 8 weeks, stronger than the index and not stretched."""
    w = resample(df, "W") if w is None else w
    if len(w) < 40:
        return None
    b = resample(pd.DataFrame({"Open": bench, "High": bench, "Low": bench, "Close": bench, "Volume": 0}).reindex(df.index).ffill(), "W")["Close"].reindex(w.index) if bench is not None else None
    r = stage_weekly(w, b)
    i = len(w) - 1
    if r["stage"][i] != 2 or r["age"][i] > 8 or r["late"][i] or float(w["Close"].iloc[-1]) < 20:
        return None
    rs, dist = r["rs"][i], r["dist"][i]
    if not (rs == rs and rs > 0) or not dist <= 25:
        return None
    start = i - r["age"][i] + 1
    return {"weeks": int(r["age"][i]), "volb": bool(r["volBreak"][start]), "rs": round(rs, 1), "dist": round(dist, 1)}


def index_stage(nifty: pd.DataFrame | None) -> int:
    if nifty is None or len(nifty) < 200:
        return 0
    c = nifty["Close"].astype(float)
    w = resample(pd.DataFrame({"Open": c, "High": c, "Low": c, "Close": c, "Volume": 0}, index=nifty.index), "W")
    return stage_weekly(w)["stage"][-1]


# ── Running them ─────────────────────────────────────────────────────────────────────────────────────

def run(screener: dict, data: dict[str, pd.DataFrame]) -> list[tuple[str, dict]]:
    hits: list[tuple[str, dict]] = []
    builtin = screener.get("builtin")
    bench = data["^RSBENCH"]["Close"].astype(float) if "^RSBENCH" in data else None
    if builtin == "luxlead" and not market_ok(data.get("^NSEI")):
        log("LuxLead: market filter off (Nifty 50 below its 50-day EMA, or 21 below 50): no signals.")
        return []
    if builtin == "stage2" and index_stage(data.get("^NSEI")) == 4:
        log("Stage 2: Nifty 50 is in Stage 4: no signals.")
        return []
    newest = max((df.index[-1] for s, df in data.items() if not s.startswith("^") and df is not None and len(df)), default=None)
    if builtin == "tightlead" and newest is not None:
        hits = tight_leaders.hits(data, newest)
    if builtin == "canslim" and newest is not None:
        hits = canslim.hits(data, newest, screener.get("exchange") or "NSE")
    if builtin == "doublebottom" and newest is not None:
        hits = double_bottom.hits(data, newest)
    if builtin == "gapfollow" and newest is not None:
        hits = gap_follow.hits(data, newest)
    if builtin == "momentum20":
        hits = momentum_monthly.hits(data)
    for sym, df in data.items() if builtin not in ("tightlead", "canslim", "doublebottom", "gapfollow", "momentum20") else ():
        if sym.startswith("^"):
            continue
        if df is None or len(df) < 30:
            continue
        try:
            if builtin == "luxlead":
                info = luxlead_recent(df, bench)
                if info is not None:
                    hits.append((sym, info))
            elif builtin == "stage2":
                info = stage2_hit(df, bench, stock_of(sym, df).frame("W"))
                if info is not None:
                    hits.append((sym, info))
            elif builtin == "volgap":
                info = volume_gap.hit(df, newest)
                if info is not None:
                    hits.append((sym, info))
            elif builtin in patterns.KINDS:
                info = patterns.hit(df, builtin, newest)
                if info is not None:
                    hits.append((sym, info))
            elif builtin in ("vcp_forming", "vcp_breakout"):
                info = vcp_hit(df, builtin, stock_of(sym, df).vcps())
                if info is not None:
                    hits.append((sym, info))
            elif screener.get("ast"):
                if stock_of(sym, df).test(screener["ast"]):
                    hits.append((sym, {}))
        except Exception:  # noqa: BLE001  (one odd stock never stops the screener)
            continue
    if builtin == "volgap":
        hits = volume_gap.settle(hits, data, screener.get("exchange") or "NSE")
    for sym, info in hits:
        # For the Scan tab's filters: EMAs stacked (10 > 20 > 50 > 200), RSI (14), and 70+ (RSI first above 70 today).
        try:
            c = data[sym]["Close"].astype(float)
            e = [ema(c, n).iloc[-1] for n in (10, 20, 50, 200)]
            info["st"] = bool(len(c) >= 200 and e[0] > e[1] > e[2] > e[3])
            r = rsi(c, 14)
            info["rsi"] = round(float(r.iloc[-1]), 1)
            info["r70"] = bool(r.iloc[-1] > 70 and not r.iloc[-2] > 70)
        except Exception:  # noqa: BLE001
            pass
        last = data[sym].iloc[-1]
        prev = data[sym]["Close"].iloc[-2] if len(data[sym]) > 1 else math.nan
        info["close"] = round(float(last["Close"]), 2)
        info["chg"] = round((float(last["Close"]) / float(prev) - 1) * 100, 2) if prev == prev and prev else None
    return hits[:MAX_HITS]


def line_counts(ast: dict, data: dict[str, pd.DataFrame]) -> list[int]:
    """How many stocks pass each line on its own (to see which line empties a screener)."""
    parts = ast.get("parts", [ast]) if ast.get("k") == "and" else [ast]
    counts = [0] * len(parts)
    for sym, df in data.items():
        if df is None or len(df) < 30 or sym.startswith("^"):
            continue
        st = stock_of(sym, df)
        for i, p in enumerate(parts):
            try:
                counts[i] += st.test(p)
            except Exception:  # noqa: BLE001
                pass
    return counts


def main() -> int:
    exchange = (sys.argv[1] if len(sys.argv) > 1 else "NSE").upper()
    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_KEY"]
    head = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    r = requests.get(f"{url}/rest/v1/screeners?enabled=eq.true&exchange=eq.{exchange}&select=id,name,ast,builtin,exchange", headers=head, timeout=60)
    if r.status_code == 404 or (r.status_code >= 400 and "screeners" in r.text):
        log("No screeners table yet (supabase/screeners.sql not run): skipped.")
        return 0
    r.raise_for_status()
    screeners = r.json()
    if not screeners:
        log("No screeners switched on.")
    data = load_candles(exchange)
    if not data:
        return 0
    stocks = {k: v for k, v in data.items() if not k.startswith("^")}
    day = max(pd.Timestamp(df.index[-1]) for df in stocks.values() if len(df)).date().isoformat()
    # What the screeners see: how many stocks, how many end on the latest day, how many have a gap there.
    last_days = pd.Series([pd.Timestamp(df.index[-1]).date().isoformat() for df in stocks.values() if len(df)]).value_counts()
    nan_last = sum(1 for df in stocks.values() if len(df) and df[["Open", "High", "Low", "Close"]].iloc[-1].isna().any())
    log(f"{len(stocks)} stocks; latest day {day}; last days: {dict(last_days.head(3))}; blank last candle: {nan_last}")
    log(f"Columns: {list(next(iter(stocks.values())).columns)}")
    for s in screeners:
        started = datetime.now(timezone.utc)
        err = None
        try:
            hits = run(s, data)
            requests.delete(f"{url}/rest/v1/screener_hits?screener_id=eq.{s['id']}", headers=head, timeout=60).raise_for_status()
            rows = [{"screener_id": s["id"], "day": day, "exchange": exchange, "symbol": sym, "info": info} for sym, info in hits]
            for i in range(0, len(rows), 500):
                requests.post(f"{url}/rest/v1/screener_hits", headers={**head, "Prefer": "return=minimal"}, json=rows[i : i + 500], timeout=60).raise_for_status()
        except Exception as e:  # noqa: BLE001
            hits, err = [], str(e)[:300]
        body = {"last_run": started.isoformat(), "last_count": len(hits), "last_error": err}
        requests.patch(f"{url}/rest/v1/screeners?id=eq.{s['id']}", headers={**head, "Prefer": "return=minimal"}, json=body, timeout=60)
        log(f"{s['name']}: {len(hits)} stocks" + (f" (error: {err})" if err else ""))
        if s.get("ast") and not err:
            log("  " + "; ".join(f"line {i + 1}: {n}" for i, n in enumerate(line_counts(s["ast"], data))))
    if exchange == "NSE":
        try:
            big_movers.publish(data, exchange, url, head, log)
        except Exception as e:  # noqa: BLE001  (never stops the screeners)
            log(f"Big movers not updated: {str(e)[:200]}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # noqa: BLE001  (never fails the scan)
        log(f"Screeners skipped: {e}")
        sys.exit(0)
