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

# The owner's strategy: Green Dot → GD Breakout → retest of the 10/20 EMA → bounce (entry).
RETEST_WITHIN = 15  # sessions after the breakout for the low to touch the 10 or 20 EMA
BOUNCE_WITHIN = 10  # sessions after the touch for a close above the retest candle's high
RS_NEAR = 0.95  # RS line within 5% of its 52-week high
RS_BEFORE_WITHIN = 20  # RS > P within this many sessions


CHANNEL_LENGTH = 128  # as the screener's deviation channel


def channel_dev_at(c: np.ndarray, i: int, length: int = CHANNEL_LENGTH) -> float | None:
    """Where close i sits in the deviation channel fitted on the `length` closes ending at i (as the indicator
    showed it that day), in deviations from the middle line: below −2 is under zone 4, −2 to −1 is zone 4."""
    if i + 1 < length:
        return None
    y = c[i - length + 1 : i + 1]
    if not np.all(np.isfinite(y)):
        return None
    x = np.arange(length, dtype=float)
    slope, inter = np.polyfit(x, y, 1)
    fit = inter + slope * x
    sd = float(np.sqrt(np.sum((y - fit) ** 2) / (length - 1)))
    if sd <= 0:
        return None
    return float((y[-1] - fit[-1]) / sd)


def ema_order_at(i: int, emas: dict) -> str | None:
    """EMAs by value on bar i, highest first, e.g. "10,20,50,200"."""
    vals = {k: v[i] for k, v in emas.items()}
    if any(np.isnan(v) for v in vals.values()):
        return None
    return ",".join(str(k) for k in sorted(vals, key=lambda k: -vals[k]))


def zone_of(dev: float | None) -> str | None:
    if dev is None:
        return None
    return "<4" if dev < -2 else "4" if dev < -1 else "3" if dev < 0 else "upper"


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
        self.trades: list[dict] = []
        self.theme_leading: dict[int, np.ndarray] = {}
        self.live: list[dict] = []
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
                "zone": None,
                "sym": sym,
            }

        events: list[tuple[str, int, dict]] = []
        for s in signals:
            t = tags_at(s.index, s.rvol)
            t["dark"], t["gap"] = s.shade == "dark", s.index - s.dot_index
            t["zone"] = zone_of(channel_dev_at(ca, s.dot_index))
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

        self.extra = {"rsi": rsi, "ratio": ratio, "e200": e200, "fno": sym in self.fno}
        self.setups(sym, dates, idx, ca, ha, la, e10, e20, e50, rs_line, lux, [s for s in signals if s.kind == "breakout"])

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
                ("ch4", "Dot in channel zone 4 or below", lambda t: t["zone"] in ("4", "<4")),
                ("chBelow4", "Dot below channel zone 4", lambda t: t["zone"] == "<4"),
                ("chZone4", "Dot in channel zone 4", lambda t: t["zone"] == "4"),
                ("chZone3", "Dot in channel zone 3", lambda t: t["zone"] == "3"),
                ("chUpper", "Dot in the upper half", lambda t: t["zone"] == "upper"),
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

        # The owner's strategy: strong theme from replayed theme strength (history) and today's theme states (live).
        strength = theme_strength(self, baskets, theme_closes)
        latest = {t["id"]: t for t in (theme_history[-1]["data"].get("themes", []) if theme_history else [])}

        def strong_at(sym: str, cal: int) -> bool:
            return any(bool(strength[tid][cal]) for tid in theme_members.get(sym, []) if tid in strength)

        for t in self.trades:
            t["leading"] = any(bool(self.theme_leading[tid][t["cal"]]) for tid in theme_members.get(t["sym"], []) if tid in self.theme_leading)

        def theme_name_of(sym: str) -> tuple[str | None, bool]:
            ids = theme_members.get(sym, [])
            if not ids:
                return None, False
            best = max(ids, key=lambda i: latest.get(i, {}).get("score", -1))
            name = latest.get(best, {}).get("name")
            return name, any(latest.get(i, {}).get("state") in ("leading", "emerging") for i in ids)

        setup = setup_result(self, markets, strong_at, theme_name_of, today)

        return {
            "exchange": "NSE",
            "updatedAt": updated_at,
            "setup": setup,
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


# ── The owner's strategy ─────────────────────────────────────────────────────


def _setups(self, sym, dates, idx, c, h, l, e10, e20, e50, rs_line, lux, breakouts) -> None:
    """Replays Green Dot → GD Breakout → retest → bounce for one stock. Completed and open trades go to
    self.trades; setups still in progress on the latest session go to self.live."""
    n = len(c)
    last = n - 1
    for b in breakouts:
        bi, di = b.index, b.dot_index
        dot_low = l[di]
        touch = None
        entry = None
        stage = "retest"  # waiting for the touch
        j = bi + 1
        while j < n:
            if c[j] < e50[j] or c[j] < dot_low:
                stage = "cancelled"
                break
            if touch is None:
                if j - bi > RETEST_WITHIN:
                    stage = "cancelled"
                    break
                if l[j] <= e10[j] or l[j] <= e20[j]:
                    touch = j
                    stage = "bounce"
            else:
                if c[j] > h[touch]:
                    entry = j
                    break
                if j - touch > BOUNCE_WITHIN:
                    stage = "cancelled"
                    break
                if l[j] <= h[touch] and (l[j] <= e10[j] or l[j] <= e20[j]) and h[j] < h[touch]:
                    touch = j  # a lower retest candle: wait for a close above this one's high
            j += 1
        if entry is None:
            if stage in ("retest", "bounce") and j >= n and last - bi <= RETEST_WITHIN + BOUNCE_WITHIN:
                self.live.append({"symbol": sym, "stage": stage, "breakout": dates[bi], "dot": dates[di],
                                  "touch": dates[touch] if touch is not None else None, "close": round(float(c[last]), 2),
                                  "trigger": round(float(h[touch]), 2) if touch is not None else None,
                                  "stop": round(float(dot_low), 2),
                                  "tags": self._rs_tags(last, rs_line, lux), "cal": int(idx[last]),
                                  "rsi": self._rsi_at(last), "zone": zone_of(channel_dev_at(c, di))})
            continue
        if dates[entry] < self.since:
            continue
        # Ride until the stop (the Green Dot candle's low) or the first close below the 20 EMA, whichever comes
        # first; the peak before that is the max gain.
        price = c[entry]
        peak, peak_at = price, entry
        end, stopped = None, False
        for t in range(entry + 1, n):
            if l[t] <= dot_low:
                end, stopped = t, True
                break
            if h[t] > peak:
                peak, peak_at = h[t], t
            if c[t] < e20[t]:
                end = t
                break
        risk = (dot_low / price - 1) * 100
        # Runner potential: the highest point within a year, ending only at the stop.
        pot = price
        for t in range(entry + 1, min(n, entry + 253)):
            if l[t] <= dot_low:
                break
            pot = max(pot, h[t])
        dip_before = min([l[t] for t in range(entry + 1, peak_at + 1)], default=price) if peak_at > entry else min(price, l[min(entry + 1, last)])
        trade = {
            "sym": sym,
            "day": dates[entry],
            "cal": int(idx[entry]),
            "gain": (peak / price - 1) * 100,
            "dip": (min(dip_before, price) / price - 1) * 100,
            "days": peak_at - entry,
            "exit": (risk if stopped else (c[end] / price - 1) * 100) if end is not None else None,
            "stopped": stopped,
            "risk": risk,
            "potential": (pot / price - 1) * 100,
            "stop": round(float(dot_low), 2),
            "held": (end if end is not None else last) - entry,
            "open": end is None,
            "tags": self._rs_tags(entry, rs_line, lux),
            "entry": round(float(price), 2),
            "facts": self._facts(entry, bi, di, touch, b, c, h, l, e10, e20, e50, risk),
        }
        self.trades.append(trade)
        if end is None and last - entry <= 5:
            self.live.append({"symbol": sym, "stage": "entry", "breakout": dates[bi], "dot": dates[di],
                              "touch": dates[touch], "entryDay": dates[entry], "entry": trade["entry"],
                              "close": round(float(c[last]), 2), "gain": round(trade["gain"], 1),
                              "stop": trade["stop"], "risk": round(risk, 1),
                              "tags": trade["tags"], "cal": int(idx[last]), "rsi": self._rsi_at(entry),
                              "zone": trade["facts"]["zone"]})


def _rs_tags(self, i, rs_line, lux) -> dict:
    lo = max(0, i - 251)
    top = np.nanmax(rs_line[lo : i + 1])
    near = bool(i - lo >= 120 and rs_line[i] >= RS_NEAR * top)
    bg = bool(lux["bg"][i]) if lux is not None else False
    before = bool(lux["rs_before"][max(0, i - RS_BEFORE_WITHIN + 1) : i + 1].any()) if lux is not None else False
    return {"bg": bg, "near": near, "before": before, "rs": bg or near or before}


Collector.setups = _setups
Collector._rs_tags = _rs_tags


def theme_strength(collector: Collector, baskets: dict[int, list[str]], closes: dict[str, tuple[list[str], list[float]]]) -> dict[int, np.ndarray]:
    """Replayable theme strength on the Nifty calendar: True where the theme is gaining on Nifty, i.e. its
    equal-weighted 1-month return minus Nifty's is higher than a week earlier (as Emerging / Leading)."""
    cal, nifty = collector.cal, collector.nifty
    n = len(nifty)
    out = {}
    for tid, syms in baskets.items():
        total, count = np.zeros(n), np.zeros(n)
        for sym in syms:
            if sym not in closes:
                continue
            ds, cs = closes[sym]
            ca = np.array(cs, dtype=float)
            pos = np.array([cal.get(d, -1) for d in ds])
            if len(ca) <= 21:
                continue
            r = ca[21:] / ca[:-21] - 1
            at = pos[21:]
            ok = (at >= 0) & np.isfinite(r)
            np.add.at(total, at[ok], r[ok])
            np.add.at(count, at[ok], 1)
        with np.errstate(invalid="ignore", divide="ignore"):
            theme_m = np.where(count > 0, total / count, np.nan)
        nifty_m = np.full(n, np.nan)
        nifty_m[21:] = nifty[21:] / nifty[:-21] - 1
        rel = theme_m - nifty_m
        prev = np.full(n, np.nan)
        prev[5:] = rel[:-5]
        out[tid] = (rel > prev) & ~np.isnan(rel) & ~np.isnan(prev)
        collector.theme_leading[tid] = out[tid] & (rel > 0)
    return out


SETUP_FILTERS = [
    ("all", "Setup only (no extra check)", lambda t: True),
    ("rs", "Setup + RS (any of BG / RS near high / RS > P)", lambda t: t["rs"]),
    ("strong", "Setup + strong theme", lambda t: t["strong"]),
    ("strongRs", "Setup + strong theme + RS (any)", lambda t: t["strong"] and t["rs"]),
    ("bg", "Setup + bullish background", lambda t: t["bg"]),
    ("near", "Setup + RS line at/near a new high", lambda t: t["near"]),
    ("before", "Setup + RS > P (last 20 sessions)", lambda t: t["before"]),
    ("strongBg", "Setup + strong theme + BG", lambda t: t["strong"] and t["bg"]),
    ("strongNear", "Setup + strong theme + RS near high", lambda t: t["strong"] and t["near"]),
    ("strongBefore", "Setup + strong theme + RS > P", lambda t: t["strong"] and t["before"]),
    ("noRs", "Setup without any RS condition", lambda t: not t["rs"]),
    ("weak", "Setup outside strong themes", lambda t: not t["strong"]),
]


def setup_stats(trades: list[dict]) -> dict | None:
    if not trades:
        return None
    gains = [t["gain"] for t in trades]
    done = [t for t in trades if not t["open"]]
    exits = [t["exit"] for t in done]
    med = lambda xs: round(statistics.median(xs), 1) if xs else None  # noqa: E731
    return {
        "n": len(trades),
        "weeks": len({date.fromisoformat(t["day"]).isocalendar()[:2] for t in trades}),
        "open": len(trades) - len(done),
        "gain": med(gains),
        "avgGain": round(statistics.fmean(gains), 1),
        "hit10": round(100 * sum(g >= 10 for g in gains) / len(gains)),
        "hit20": round(100 * sum(g >= 20 for g in gains) / len(gains)),
        "dip": med([t["dip"] for t in trades]),
        "days": med([t["days"] for t in trades]),
        "exit": med(exits),
        "win": round(100 * sum(e > 0 for e in exits) / len(exits)) if exits else None,
        "held": med([t["held"] for t in done]),
        "stopped": round(100 * sum(t["stopped"] for t in done) / len(done)) if done else None,
        "risk": med([t["risk"] for t in trades]),
        "rr": med([t["gain"] / abs(t["risk"]) for t in trades if t["risk"] < 0]),
        "avgExit": round(statistics.fmean(exits), 2) if exits else None,
        "hit30": round(100 * sum(g >= 30 for g in gains) / len(gains)),
        "hit50": round(100 * sum(g >= 50 for g in gains) / len(gains)),
        "hit100": round(100 * sum(g >= 100 for g in gains) / len(gains)),
        "maxGain": round(max(gains), 1),
        **potential_stats([t.get("potential") for t in trades if t.get("potential") is not None]),
    }


def potential_stats(pots: list[float]) -> dict:
    """Runner potential: the highest point within a year of the buy, ending only at the stop."""
    if not pots:
        return {}
    return {
        "potGain": round(statistics.median(pots), 1),
        "pot20": round(100 * sum(p >= 20 for p in pots) / len(pots)),
        "pot50": round(100 * sum(p >= 50 for p in pots) / len(pots)),
        "pot100": round(100 * sum(p >= 100 for p in pots) / len(pots)),
        "potMax": round(max(pots), 1),
    }


def setup_result(collector: Collector, markets: list[str], strong_at, theme_name_of, today: date) -> dict:
    """The strategy scorecard (filters × market), a monthly record per filter, and today's matches."""
    for t in collector.trades:
        t["tags"]["strong"] = strong_at(t["sym"], t["cal"])
    # The best-so-far strategy: its record (by market, first / second half, monthly) and today's matches.
    best = [t for t in collector.trades if t.get("facts") and is_best(t, markets[t["cal"]])]
    done_all = [t for t in collector.trades if t.get("facts")]
    # The best strategy without its RSI 70 rule, to see EMA orders that RSI 70 would rule out.
    no_order_best = [t for t in done_all if t["tags"]["near"] and markets[t["cal"]] != "down" and t["facts"].get("zone") == "upper"]
    done = sorted(t["day"] for t in collector.trades if not t["open"])
    split = done[len(done) // 2] if done else today.isoformat()
    by: dict[str, list] = {}
    for t in best:
        by.setdefault(t["day"][:7], []).append(t)
    keep = ("n", "gain", "hit10", "win", "avgExit")
    concept = {
        "cells": {m: setup_stats([t for t in best if m == "all" or markets[t["cal"]] == m]) for m in MARKETS},
        "halves": {"split": split, "first": setup_stats([t for t in best if t["day"] < split]), "second": setup_stats([t for t in best if t["day"] >= split])},
        "monthly": [{"m": m, **{k: v for k, v in setup_stats(ts).items() if k in keep}} for m, ts in sorted(by.items())],
        "base": setup_stats(collector.trades),
        "winners": [
            {"symbol": t["sym"], "day": t["day"], "entry": t["entry"], "gain": round(t["gain"], 1),
             "potential": round(t["potential"], 1), "exit": None if t["exit"] is None else round(t["exit"], 1), "open": t["open"]}
            for t in sorted(best, key=lambda t: -t["potential"])[:10]
        ],
        "orders": {
            when: {
                o: {
                    "setup": setup_stats([t for t in done_all if t["facts"].get(key) == o]),
                    "best": setup_stats([t for t in best if t["facts"].get(key) == o]),
                    "bestFirst": setup_stats([t for t in best if t["facts"].get(key) == o and t["day"] < split]),
                    "bestSecond": setup_stats([t for t in best if t["facts"].get(key) == o and t["day"] >= split]),
                    "base": setup_stats([t for t in no_order_best if t["facts"].get(key) == o]),
                }
                for o in sorted({t["facts"].get(key) for t in done_all if t["facts"].get(key)})
            }
            for when, key in (("entry", "order"), ("dot", "orderDot"))
        },
        "zones": {
            z: {"setup": setup_stats([t for t in collector.trades if t.get("facts") and pick(t["facts"].get("zone"))]),
                "best": setup_stats([t for t in best if pick(t["facts"].get("zone"))]),
                "bestFirst": setup_stats([t for t in best if pick(t["facts"].get("zone")) and t["day"] < split]),
                "bestSecond": setup_stats([t for t in best if pick(t["facts"].get("zone")) and t["day"] >= split])}
            for z, pick in (
                ("ch4", lambda v: v in ("4", "<4")),
                ("below4", lambda v: v == "<4"),
                ("zone4", lambda v: v == "4"),
                ("zone3", lambda v: v == "3"),
                ("upper", lambda v: v == "upper"),
            )
        },
    }
    market_now = markets[-1] if markets else "mixed"
    live = []
    for x in collector.live:
        theme, strong = theme_name_of(x["symbol"])
        checks = {"rsi": (x.get("rsi") or 0) >= BEST_RSI, "rs": bool(x["tags"]["near"]), "market": market_now != "down", "channel": x.get("zone") == "upper"}
        live.append({**{k: v for k, v in x.items() if k != "cal"}, "theme": theme, "strong": strong, "checks": checks, "match": all(checks.values())})
    order = {"entry": 0, "bounce": 1, "retest": 2}
    live.sort(key=lambda x: (not x["match"], order[x["stage"]], -sum(x["checks"].values()), x["symbol"]))
    return {
        "rules": {"retestWithin": RETEST_WITHIN, "bounceWithin": BOUNCE_WITHIN, "rsNear": RS_NEAR, "rsi": BEST_RSI},
        "market": market_now,
        "concept": concept,
        "live": live,
    }


def _facts(self, entry, bi, di, touch, b, c, h, l, e10, e20, e50, risk) -> dict:
    """Facts known at the entry, for the combination search."""
    x = self.extra
    rsi, ratio, e200 = x["rsi"], x["ratio"], x["e200"]
    win = ratio[max(0, entry - 14) : entry]
    adr = (np.nanmean(win) - 1) * 100 if len(win) >= 14 else 0
    hi52 = np.nanmax(h[max(0, entry - 251) : entry + 1])
    return {
        "stacked": bool(not np.isnan(e200[entry]) and e10[entry] > e20[entry] > e50[entry] > e200[entry]),
        "rsi55": bool(not np.isnan(rsi[entry]) and rsi[entry] >= 55),
        "rsi70": bool(not np.isnan(rsi[entry]) and rsi[entry] >= 70),
        "adr4": bool(adr > 4),
        "vol15": bool((b.rvol or 0) >= 1.5),
        "dark": b.shade == "dark",
        "fastBo": bi - di <= 5,
        "ema10": bool(l[touch] > e20[touch]),
        "tight": bool(risk >= -6),
        "nearHigh": bool(c[entry] >= 0.85 * hi52),
        "fno": x["fno"],
        "zone": zone_of(channel_dev_at(c, di)),
        "order": ema_order_at(entry, {10: e10, 20: e20, 50: e50, 200: e200}),
        "orderDot": ema_order_at(di, {10: e10, 20: e20, 50: e50, 200: e200}),
    }


Collector._facts = _facts


def _rsi_at(self, i: int) -> float | None:
    v = self.extra["rsi"][i]
    return None if np.isnan(v) else round(float(v), 1)


Collector._rsi_at = _rsi_at

# The strategy shown on Admin → Strategy ("best so far" from the combination search): the setup, with RSI 70+,
# the RS line within 5% of its 52-week high, and the market not in a downtrend, all at the entry; and the Green Dot
# in the upper half of the deviation channel (fitted as of the dot day).
BEST_RSI = 70


def is_best(t: dict, market: str) -> bool:
    return bool(t["facts"]["rsi70"] and t["tags"]["near"] and market != "down" and t["facts"].get("zone") == "upper")

FACT_LABELS = {
    "strong": "Strong theme",
    "leading": "Theme leading (ahead of Nifty)",
    "rs": "RS (any)",
    "bg": "Bullish background",
    "near": "RS line near high",
    "before": "RS > P",
    "stacked": "Stacked EMAs",
    "rsi55": "RSI 55+",
    "rsi70": "RSI 70+",
    "adr4": "ADR above 4%",
    "vol15": "Breakout volume 1.5×+",
    "dark": "Dark dot",
    "fastBo": "Breakout within 5 days of the dot",
    "ema10": "Held the 10 EMA (no 20 EMA touch)",
    "tight": "Stop within 6%",
    "nearHigh": "Within 15% of 52-week high",
    "fno": "FnO stock",
    "up": "Market uptrend",
    "notDown": "Market not in downtrend",
}


def best_combinations(trades: list[dict], markets: list[str], split_day: str, min_n: int = 40, min_weeks: int = 15) -> dict:
    """Every combination of 1–3 facts, scored on closed trades by the average result at exit (stop or the
    first close below the 20 EMA). Kept only if positive in both halves (before / after split_day); ranked by
    the weaker half, so a lucky stretch can't carry it."""
    from itertools import combinations

    done = [t for t in trades if not t["open"] and t.get("facts")]
    if not done:
        return {"split": split_day, "base": None, "top": []}
    keys = list(FACT_LABELS)
    rows = []
    for t in done:
        f = dict(t["facts"])
        f.update({k: bool(t["tags"].get(k)) for k in ("strong", "rs", "bg", "near", "before")})
        f["leading"] = bool(t.get("leading"))
        m = markets[t["cal"]]
        f["up"], f["notDown"] = m == "up", m != "down"
        rows.append(f)
    M = np.array([[r[k] for k in keys] for r in rows], dtype=bool)
    exit_ = np.array([t["exit"] for t in done])
    gain = np.array([t["gain"] for t in done])
    stopped = np.array([t["stopped"] for t in done])
    late = np.array([t["day"] >= split_day for t in done])
    week = np.array([date.fromisoformat(t["day"]).isocalendar()[1] + 100 * date.fromisoformat(t["day"]).year for t in done])

    def score(mask) -> dict | None:
        n = int(mask.sum())
        if n < min_n:
            return None
        weeks = len(set(week[mask].tolist()))
        a, b = mask & ~late, mask & late
        if a.sum() < min_n // 3 or b.sum() < min_n // 3 or weeks < min_weeks:
            return None
        ea, eb = float(exit_[a].mean()), float(exit_[b].mean())
        return {
            "n": n,
            "weeks": weeks,
            "exit": round(float(exit_[mask].mean()), 2),
            "exitFirst": round(ea, 2),
            "exitSecond": round(eb, 2),
            "win": round(100 * float((exit_[mask] > 0).mean())),
            "gain": round(float(np.median(gain[mask])), 1),
            "hit10": round(100 * float((gain[mask] >= 10).mean())),
            "stopped": round(100 * float(stopped[mask].mean())),
            "worse": round(min(ea, eb), 2),
        }

    base = score(np.ones(len(done), dtype=bool))
    found = []
    for size in (1, 2, 3):
        for combo in combinations(range(len(keys)), size):
            names = [keys[i] for i in combo]
            if "rs" in names and any(k in names for k in ("bg", "near", "before")):
                continue
            if "up" in names and "notDown" in names:
                continue
            if "strong" in names and "leading" in names:
                continue
            s = score(M[:, list(combo)].all(axis=1))
            if s and s["exitFirst"] > 0 and s["exitSecond"] > 0:
                found.append({"facts": names, "label": " + ".join(FACT_LABELS[k] for k in names), **s})
    found.sort(key=lambda r: (-r["worse"], -r["n"]))
    singles = [r for r in (dict(facts=[k], label=FACT_LABELS[k], **(score(M[:, i]) or {})) for i, k in enumerate(keys)) if "n" in r]
    return {"split": split_day, "base": base, "tested": len(keys) + len(list(combinations(keys, 2))) + len(list(combinations(keys, 3))), "top": found[:25], "singles": singles}
