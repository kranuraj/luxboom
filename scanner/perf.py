"""Strategy performance for Admin → Performance: how Green Dots, GD Breakouts and theme signals did afterwards.

Signals are replayed over the downloaded history with the screener's own rules (find_signals), each one tagged
with the facts as they were on its day (no hindsight), then measured over fixed horizons and up to today,
against Nifty 50 and against all scanned NSE stocks on the same dates. Rebuilt from scratch on each scan.

Known limits (shown on the page): Yahoo only has stocks listed today, so delisted losers are missing; the FnO
tag uses today's F&O list; theme tags exist only from when theme history began.
"""

from __future__ import annotations

import math
import statistics
from dataclasses import dataclass, field
from datetime import date, timedelta

import numpy as np

HORIZONS = {"1W": 5, "1M": 21, "3M": 63, "6M": 126, "1Y": 252}
# "Since signal" cohorts: signals in the last N calendar days, measured up to today.
COHORTS = {"1W": 7, "1M": 31, "3M": 92, "6M": 183, "1Y": 366, "2Y": 731}
WINDOW_DAYS = 731
MIN_BARS = 50
MARKETS = ("all", "up", "mixed", "down")


def ema_series(c: np.ndarray, n: int) -> np.ndarray:
    out = np.full(len(c), np.nan)
    if len(c) < n:
        return out
    k = 2 / (n + 1)
    v = float(np.mean(c[:n]))
    out[n - 1] = v
    for i in range(n, len(c)):
        v = c[i] * k + v * (1 - k)
        out[i] = v
    return out


def rsi_series(c: np.ndarray, n: int = 14) -> np.ndarray:
    out = np.full(len(c), np.nan)
    if len(c) <= n:
        return out
    d = np.diff(c)
    up, dn = np.clip(d, 0, None), np.clip(-d, 0, None)
    au, ad = up[:n].mean(), dn[:n].mean()
    for i in range(n, len(c)):
        if i > n:
            au = (au * (n - 1) + up[i - 1]) / n
            ad = (ad * (n - 1) + dn[i - 1]) / n
        out[i] = 100.0 if ad == 0 else 100 - 100 / (1 + au / ad)
    return out


@dataclass
class Sig:
    kind: str
    day: str
    cal: int  # index in the Nifty calendar
    tags: dict
    ret: dict = field(default_factory=dict)  # horizon -> (stock return %, end calendar index, max gain %, max drop %)


class Collector:
    """Feed every NSE stock with add(); call result() once at the end."""

    def __init__(self, find_signals, nifty_dates: list[str], nifty_closes: list[float], today: date, fno: set[str] | None):
        self.find_signals = find_signals
        self.cal = {d: i for i, d in enumerate(nifty_dates)}
        self.dates = nifty_dates
        self.nifty = np.array(nifty_closes, dtype=float)
        self.since = (today - timedelta(days=WINDOW_DAYS)).isoformat()
        self.fno = fno or set()
        n = len(nifty_dates)
        keys = list(HORIZONS) + ["now"]
        # All stocks, per start date: sum of forward returns, count up, count.
        self.base_sum = {h: np.zeros(n) for h in keys}
        self.base_pos = {h: np.zeros(n) for h in keys}
        self.base_n = {h: np.zeros(n) for h in keys}
        self.above50 = np.zeros(n)
        self.counted = np.zeros(n)
        self.sigs: list[Sig] = []
        self.stock_cal: dict[str, tuple[np.ndarray, np.ndarray]] = {}

    def add(self, sym: str, dates: list[str], o: list[float], h: list[float], l: list[float], c: list[float], v: list[float], rs: dict | None = None) -> None:
        """rs: rs.series() for this stock (bullish background etc.), or None."""
        idx = np.array([self.cal.get(d, -1) for d in dates])
        keep = idx >= 0
        if keep.sum() < MIN_BARS:
            return
        dates = [d for d, k in zip(dates, keep) if k]
        o, h, l, c, v = (list(np.asarray(x, dtype=float)[keep]) for x in (o, h, l, c, v))
        idx = idx[keep]
        ca = np.array(c, dtype=float)
        n = len(ca)

        # All-stocks baseline and breadth.
        e50 = ema_series(ca, 50)
        ok = ~np.isnan(e50)
        np.add.at(self.counted, idx[ok], 1)
        np.add.at(self.above50, idx[ok], (ca > e50)[ok])
        for key, hz in list(HORIZONS.items()) + [("now", None)]:
            if hz is None:
                fwd = ca[-1] / ca[:-1] - 1
                at = idx[:-1]
            elif n > hz:
                fwd = ca[hz:] / ca[:-hz] - 1
                at = idx[:-hz]
            else:
                continue
            good = np.isfinite(fwd)
            np.add.at(self.base_sum[key], at[good], fwd[good] * 100)
            np.add.at(self.base_pos[key], at[good], fwd[good] > 0)
            np.add.at(self.base_n[key], at[good], 1)

        signals = [s for s in self.find_signals(o, h, c, v) if dates[s.index] >= self.since and s.index >= MIN_BARS]
        # LuxRS readings on this stock's (kept) days.
        lux = None
        if rs:
            at = {d: k for k, d in enumerate(rs["days"])}
            pos = [at.get(d) for d in dates]
            pick = lambda name: np.array([bool(rs[name][k]) if k is not None else False for k in pos])  # noqa: E731
            lux = {name: pick(name) for name in ("bg", "bg_started", "rs_nh", "rs_before", "trend_up", "strong_bull")}
        if not signals and lux is None:
            return
        e10, e20, e200 = ema_series(ca, 10), ema_series(ca, 20), ema_series(ca, 200)
        rsi = rsi_series(ca)
        ha, la = np.array(h, dtype=float), np.array(l, dtype=float)
        ratio = np.where(la > 0, ha / la, np.nan)
        rs_line = ca / self.nifty[idx]
        listed_recently = dates[0] > self.dates[0] and n < 260

        def tags_at(i: int, rvol: float | None) -> dict:
            stacked = not np.isnan(e200[i]) and e10[i] > e20[i] > e50[i] > e200[i]
            rsi_ok = not np.isnan(rsi[i]) and rsi[i] >= 55
            adr_win = ratio[max(0, i - 14) : i]
            adr = (np.nanmean(adr_win) - 1) * 100 if len(adr_win) >= 14 else None
            fit = sum([stacked, rsi_ok, adr is not None and adr > 4, (rvol or 0) >= 2])
            lo = max(0, i - 251)
            top = np.nanmax(rs_line[lo : i + 1])
            rs_high = i - lo >= 120 and np.nanmax(rs_line[max(lo, i - 4) : i + 1]) >= top
            return {
                "stacked": stacked,
                "rsi": rsi_ok,
                "fit": fit >= 3,
                "rsHigh": bool(rs_high),
                "fno": sym in self.fno,
                "ipo": listed_recently and i < 252,
                "bg": None if lux is None else bool(lux["bg"][i]),
                "dark": False,
                "gap": 0,
                "sym": sym,
            }

        events: list[tuple[str, int, dict]] = []
        for s in signals:
            t = tags_at(s.index, s.rvol)
            t["dark"], t["gap"] = s.shade == "dark", s.index - s.dot_index
            events.append(("dot" if s.kind == "green_dot" else "breakout", s.index, t))
        if lux is not None:
            # RS events; a new high counts once, not again within the next 5 sessions.
            fresh = lambda a, i: a[i] and not a[max(0, i - 5) : i].any()  # noqa: E731
            for i in range(MIN_BARS, n):
                if dates[i] < self.since:
                    continue
                kinds = [
                    k
                    for k, on in (
                        ("bgStart", lux["bg_started"][i]),
                        ("rsNh", fresh(lux["rs_nh"], i)),
                        ("rsBefore", fresh(lux["rs_before"], i)),
                        ("ts0", lux["trend_up"][i]),
                        ("ts60", lux["strong_bull"][i]),
                    )
                    if on
                ]
                if kinds:
                    t = tags_at(i, None)
                    events.extend((k, i, t) for k in kinds)

        for kind, i, tags in events:
            sig = Sig(kind, dates[i], int(idx[i]), tags)
            for key, hz in list(HORIZONS.items()) + [("now", None)]:
                end = n - 1 if hz is None else i + hz
                if end >= n or end <= i:
                    continue
                path = ca[i + 1 : end + 1]
                sig.ret[key] = (
                    (ca[end] / ca[i] - 1) * 100,
                    int(idx[end]),
                    (np.nanmax(path) / ca[i] - 1) * 100,
                    (np.nanmin(path) / ca[i] - 1) * 100,
                )
            self.sigs.append(sig)

    # ── Results ──────────────────────────────────────────────────────────────

    def market_states(self) -> list[str]:
        c = self.nifty
        e50, e200 = ema_series(c, 50), ema_series(c, 200)
        out = []
        for i in range(len(c)):
            share = 100 * self.above50[i] / self.counted[i] if self.counted[i] else None
            a50 = not np.isnan(e50[i]) and c[i] > e50[i]
            a200 = not np.isnan(e200[i]) and c[i] > e200[i]
            if share is None or np.isnan(e200[i]):
                out.append("mixed")
            elif a50 and a200 and share >= 50:
                out.append("up")
            elif not a50 and not a200 and share < 40:
                out.append("down")
            else:
                out.append("mixed")
        return out

    def nifty_ret(self, start: int, end: int) -> float:
        return (self.nifty[end] / self.nifty[start] - 1) * 100

    def stats(self, items: list[tuple], key: str) -> dict | None:
        """items: (start calendar index, (ret, end, gain, drop)[, day])."""
        if not items:
            return None
        weeks = len({date.fromisoformat(x[2]).isocalendar()[:2] for x in items if len(x) > 2})
        items = [(x[0], x[1]) for x in items]
        rets = [r[0] for _, r in items]
        beat = sum(r[0] > self.nifty_ret(st, r[1]) for st, r in items)
        bs = [(self.base_sum[key][st], self.base_pos[key][st], self.base_n[key][st]) for st, _ in items]
        bs = [(s / n, p / n) for s, p, n in bs if n]
        return {
            "n": len(rets),
            "weeks": weeks,
            "hit": round(100 * sum(r > 0 for r in rets) / len(rets)),
            "beat": round(100 * beat / len(rets)),
            "median": round(statistics.median(rets), 1),
            "mean": round(statistics.fmean(rets), 1),
            "nifty": round(statistics.fmean(self.nifty_ret(st, r[1]) for st, r in items), 1),
            "base": round(statistics.fmean(b[0] for b in bs), 1) if bs else None,
            "baseHit": round(100 * statistics.fmean(b[1] for b in bs)) if bs else None,
            "gain": round(statistics.median(r[2] for _, r in items), 1),
            "drop": round(statistics.median(r[3] for _, r in items), 1),
        }

    def cells(self, items: list[tuple[str, int, dict]], markets: list[str], today: date) -> dict:
        """items: (day, start calendar index, ret dict). Returns {market: {since: {...}, horizon: {...}}}."""
        out = {}
        for m in MARKETS:
            pool = [x for x in items if m == "all" or markets[x[1]] == m]
            since = {}
            for label, days in COHORTS.items():
                cut = (today - timedelta(days=days)).isoformat()
                since[label] = self.stats([(st, r["now"], d) for d, st, r in pool if d >= cut and "now" in r], "now")
            horizon = {label: self.stats([(st, r[label], d) for d, st, r in pool if label in r], label) for label in HORIZONS}
            out[m] = {"since": since, "horizon": horizon}
        return out

    def monthly(self, items: list[tuple[str, int, dict]]) -> list[dict]:
        """Track record: each month's signals, measured 1 month later (months with a 1-month result)."""
        by: dict[str, list] = {}
        for d, st, r in items:
            if "1M" in r:
                by.setdefault(d[:7], []).append((st, r["1M"], d))
        out = []
        for m in sorted(by):
            s = self.stats(by[m], "1M")
            out.append({"m": m, "n": s["n"], "hit": s["hit"], "beat": s["beat"], "median": s["median"],
                        "edge": round(s["mean"] - s["base"], 1) if s["base"] is not None else None})
        return out

    def result(self, today: date, as_of: str, updated_at: str, baskets: dict[int, list[str]], theme_history: list[dict], theme_closes: dict[str, tuple[list[str], list[float]]]) -> dict:
        """baskets: theme id -> symbols (today's baskets); theme_history: rows {day, data} oldest first."""
        markets = self.market_states()
        self.baskets = baskets
        theme_members: dict[str, list[int]] = {}
        for tid, syms in baskets.items():
            for sym in syms:
                theme_members.setdefault(sym, []).append(tid)
        # Theme state on each signal's day, from theme history (None before history began).
        state_on: dict[str, dict[int, dict]] = {h["day"]: {t["id"]: t for t in h["data"].get("themes", [])} for h in theme_history}
        for s in self.sigs:
            day = state_on.get(s.day)
            ids = theme_members.get(s.tags["sym"], [])
            s.tags["strong"] = None if day is None or not ids else any(day.get(i, {}).get("state") in ("leading", "emerging") for i in ids)

        def segs(kind: str) -> list[dict]:
            pool = [s for s in self.sigs if s.kind == kind]
            if kind not in ("dot", "breakout"):
                defs = [
                    ("all", "All signals", lambda t: True),
                    ("stacked", "Stacked EMAs", lambda t: t["stacked"]),
                    ("rsi", "RSI 55+", lambda t: t["rsi"]),
                    ("stackedRsi", "Stacked + RSI 55+", lambda t: t["stacked"] and t["rsi"]),
                    ("strong", "In a strong theme", lambda t: t["strong"] is True),
                    ("fno", "FnO stocks", lambda t: t["fno"]),
                ]
                if kind != "rsNh":
                    defs.insert(4, ("rsHigh", "RS line new high", lambda t: t["rsHigh"]))
                if kind != "bgStart":
                    defs.insert(4, ("bg", "Bullish background on", lambda t: t["bg"] is True))
                return build(pool, defs)
            defs = [
                ("all", "All signals", lambda t: True),
                ("stacked", "Stacked EMAs", lambda t: t["stacked"]),
                ("rsi", "RSI 55+", lambda t: t["rsi"]),
                ("fit", "LuxBoom fit 3+", lambda t: t["fit"]),
                ("stackedRsi", "Stacked + RSI 55+", lambda t: t["stacked"] and t["rsi"]),
                ("rsHigh", "RS line new high", lambda t: t["rsHigh"]),
                ("strong", "In a strong theme", lambda t: t["strong"] is True),
                ("fno", "FnO stocks", lambda t: t["fno"]),
                ("ipo", "IPOs (first year)", lambda t: t["ipo"]),
                ("dark", "Dark dot (below zero)", lambda t: t["dark"]),
                ("bg", "Bullish background on", lambda t: t["bg"] is True),
                ("stackedBg", "Stacked + bullish background", lambda t: t["stacked"] and t["bg"] is True),
                ("rsHighStacked", "RS new high + stacked", lambda t: t["rsHigh"] and t["stacked"]),
                ("strongStacked", "Strong theme + stacked", lambda t: t["strong"] is True and t["stacked"]),
            ]
            if kind == "breakout":
                defs += [
                    ("gapFast", "Breakout within 5 days of the dot", lambda t: t["gap"] <= 5),
                    ("gapMid", "Breakout 6–20 days after", lambda t: 5 < t["gap"] <= 20),
                    ("gapSlow", "Breakout 20+ days after", lambda t: t["gap"] > 20),
                ]
            return build(pool, defs)

        def build(pool: list[Sig], defs: list) -> list[dict]:
            out = []
            for key, label, keep in defs:
                items = [(s.day, s.cal, s.ret) for s in pool if keep(s.tags)]
                out.append({"id": key, "label": label, "cells": self.cells(items, markets, today), "monthly": self.monthly(items)})
            return out

        return {
            "exchange": "NSE",
            "updatedAt": updated_at,
            "asOf": as_of,
            "from": min((s.day for s in self.sigs), default=None),
            "themeFrom": theme_history[0]["day"] if theme_history else None,
            "strategies": [
                {"id": "dot", "label": "Green Dot", "segments": segs("dot")},
                {"id": "breakout", "label": "GD Breakout", "segments": segs("breakout")},
                {"id": "bgStart", "label": "BG started", "segments": segs("bgStart")},
                {"id": "rsNh", "label": "RS new high", "segments": segs("rsNh")},
                {"id": "rsBefore", "label": "RS > P", "segments": segs("rsBefore")},
                {"id": "ts0", "label": "TS ↑0", "segments": segs("ts0")},
                {"id": "ts60", "label": "TS ↑60", "segments": segs("ts60")},
                {"id": "themes", "label": "Themes", "segments": self.theme_segments(theme_history, theme_closes, markets, today)},
            ],
        }

    def theme_segments(self, history: list[dict], closes: dict[str, tuple[list[str], list[float]]], markets: list[str], today: date) -> list[dict]:
        """Events from theme history, measured by the theme's equal-weighted return (today's baskets)."""
        index = {sym: ({d: i for i, d in enumerate(ds)}, np.array(cs, dtype=float)) for sym, (ds, cs) in closes.items()}
        self.dates_of = {sym: ds for sym, (ds, _) in closes.items()}
        events: dict[str, list[tuple[str, int, dict]]] = {"emerging": [], "leading": [], "top5": [], "jumper": []}
        prev: dict[int, dict] = {}
        ranks: dict[int, list[int]] = {}
        for h in history:
            day = h["day"]
            cal = self.cal.get(day)
            themes = h["data"].get("themes", [])
            n = len(themes)
            for t in themes:
                tid, p = t["id"], prev.get(t["id"])
                ranks.setdefault(tid, []).append(t["rank"])
                hit = []
                if p and t["state"] == "emerging" and p["state"] != "emerging":
                    hit.append("emerging")
                if p and t["state"] == "leading" and p["state"] != "leading":
                    hit.append("leading")
                if p and t["rank"] <= 5 < p["rank"]:
                    hit.append("top5")
                r = ranks[tid]
                was = len(r) > 20 and r[-21] > n / 2 and r[-21] - r[-1] >= 8
                was_before = len(r) > 21 and r[-22] > n / 2 and r[-22] - r[-2] >= 8
                if was and not was_before:
                    hit.append("jumper")
                if hit and cal is not None:
                    ret = self.theme_returns(self.baskets.get(tid, []), day, index)
                    for e in hit:
                        events[e].append((day, cal, ret))
                prev[tid] = t
        labels = {"emerging": "Turned Emerging", "leading": "Turned Leading", "top5": "Entered the top 5", "jumper": "Rank jumper"}
        return [{"id": k, "label": labels[k], "cells": self.cells(v, markets, today), "monthly": self.monthly(v)} for k, v in events.items()]

    def theme_returns(self, symbols: list[str], day: str, index: dict) -> dict:
        dates_of = self.dates_of
        out = {}
        for key, hz in list(HORIZONS.items()) + [("now", None)]:
            rets, gains, drops, end_cal = [], [], [], None
            for s in symbols:
                if s not in index:
                    continue
                pos, ca = index[s]
                i = pos.get(day)
                if i is None:
                    continue
                end = len(ca) - 1 if hz is None else i + hz
                if end >= len(ca) or end <= i:
                    continue
                path = ca[i + 1 : end + 1]
                rets.append((ca[end] / ca[i] - 1) * 100)
                gains.append((np.nanmax(path) / ca[i] - 1) * 100)
                drops.append((np.nanmin(path) / ca[i] - 1) * 100)
                if end_cal is None:
                    end_cal = self.cal.get(dates_of[s][end])
            if rets and end_cal is not None and math.isfinite(statistics.fmean(rets)):
                out[key] = (statistics.fmean(rets), end_cal, statistics.fmean(gains), statistics.fmean(drops))
        return out
