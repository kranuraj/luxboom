"""Model Book → Big movers (supabase/big-movers.sql): stocks that rose 40% or more within 60 sessions, and, beside
them, stocks that started the same way and didn't, each as it looked on the day.

A "takeoff" is the first close above the previous 10 days' high. Nothing here uses the scan's signals, and nothing
here predicts: both kinds are kept so members can compare them. Only finished stories (60 sessions old) are kept.
"""

from __future__ import annotations

import hashlib

import numpy as np
import pandas as pd
import requests

AHEAD = 60          # sessions watched after the takeoff (the Model Book's daily figure)
BEFORE, AFTER = 60, 30  # candles in the small picture, as lib/model-book.ts draws it
WON = 40            # per cent: the best high in those sessions, above the takeoff day's close
FAILED = 10         # "didn't work": never got this far
KEEP = 150          # of each kind
MIN_PRICE = 20
MIN_TURNOVER = 1e7  # ₹1 crore a day, the average of the last 50
CHANNEL = 128
JUMP = (0.65, 1.25)  # an overnight jump no trading day makes: an unadjusted price record


def _takeoffs(df: pd.DataFrame) -> list[int]:
    """Positions of finished takeoffs in one stock's candles."""
    c, h, v = (df[k].astype(float) for k in ("Close", "High", "Volume"))
    up = (c > h.shift(1).rolling(10).max()) & (c > MIN_PRICE) & ((c * v).rolling(50).mean() >= MIN_TURNOVER)
    up &= ~(up.shift(1, fill_value=False).astype(float).rolling(10, min_periods=1).max() > 0)
    return [int(i) for i in np.flatnonzero(up.to_numpy()) if i >= 252 and i + AHEAD < len(df)]


def find(data: dict[str, pd.DataFrame]) -> list[dict]:
    """Every finished takeoff that either rose WON per cent or never got FAILED, winners one per stock per window."""
    out = []
    for sym, df in data.items():
        if sym.startswith("^") or df is None or len(df) <= 252 + AHEAD:
            continue
        o, h, l, c = (df[k].to_numpy(float) for k in ("Open", "High", "Low", "Close"))
        last = -AHEAD - 1
        for t in _takeoffs(df):
            a, b = t - 251, t + AHEAD + 1
            gap = o[a + 1 : b] / c[a : b - 1]
            if not np.isfinite(c[a:b]).all() or (gap < JUMP[0]).any() or (gap > JUMP[1]).any():
                continue
            best = (np.nanmax(h[t + 1 : b]) / c[t] - 1) * 100
            won = best >= WON
            if not (won or best < FAILED) or (won and t - last <= AHEAD):
                continue
            if won:
                last = t
            out.append({"symbol": sym, "t": t, "day": pd.Timestamp(df.index[t]).date().isoformat(), "won": bool(won),
                        "best": round(max(0.0, best), 1), "worst": round(min(0.0, (np.nanmin(l[t + 1 : b]) / c[t] - 1) * 100), 1)})
    return out


def choose(found: list[dict]) -> list[dict]:
    """The newest winners, and as many failures from the same stretch, picked by a fixed shuffle (not by looks)."""
    winners = sorted((x for x in found if x["won"]), key=lambda x: (x["day"], x["symbol"]), reverse=True)[:KEEP]
    if not winners:
        return []
    since = winners[-1]["day"]
    failed = [x for x in found if not x["won"] and x["day"] >= since]
    failed.sort(key=lambda x: hashlib.sha256(f"{x['symbol']} {x['day']}".encode()).hexdigest())
    return winners + failed[: len(winners)]


def _strength(data: dict[str, pd.DataFrame], days: set[str]) -> dict[str, pd.Series]:
    """Each wanted day's strength rank, 1 to 99: a year's rise among all stocks, the latest quarter counted twice."""
    close = pd.DataFrame({s: d["Close"].astype(float) for s, d in data.items() if not s.startswith("^") and d is not None and len(d) > 252}).sort_index()
    out = {}
    for day in days:
        i = close.index.get_indexer([pd.Timestamp(day)], method="pad")[0]
        if i < 252:
            continue
        now = close.iloc[i]
        score = 0.4 * now / close.iloc[i - 63] + 0.2 * (now / close.iloc[i - 126] + now / close.iloc[i - 189] + now / close.iloc[i - 252])
        out[day] = (score.rank(pct=True) * 99).round()
    return out


def picture(df: pd.DataFrame, t: int) -> dict:
    """The small chart, scaled to whole numbers 0–999 (lib/model-book.ts, snapshot)."""
    a, b = max(0, t - BEFORE + 1), min(len(df), t + AFTER + 1)
    x = df[["Open", "High", "Low", "Close"]].iloc[a:b].to_numpy(float)
    low, high = np.nanmin(x[:, 2]), np.nanmax(x[:, 1])
    scaled = np.nan_to_num((x - low) / ((high - low) or 1) * 999)
    return {"at": t - a, "b": [int(round(v)) for v in scaled.ravel()]}


def words(df: pd.DataFrame, t: int, rank: float | None) -> tuple[str, str]:
    """How it looked on the day, and how it behaved on the way up (winners' figures make no sense for the rest)."""
    o, h, l, c, v = (df[k].to_numpy(float) for k in ("Open", "High", "Low", "Close", "Volume"))
    close = pd.Series(c)
    emas = {n: close.ewm(span=n, adjust=False).mean().to_numpy() for n in (10, 20, 50, 200)}
    above = [str(n) for n in (10, 20, 50, 200) if c[t] > emas[n][t]]
    stacked = emas[10][t] > emas[20][t] > emas[50][t] > emas[200][t]
    x = np.arange(CHANNEL)
    y = c[t - CHANNEL + 1 : t + 1]
    slope, start = np.polyfit(x, y, 1)
    sd = np.sqrt(((y - (slope * x + start)) ** 2).sum() / (CHANNEL - 1))
    bands = (y[-1] - (slope * x[-1] + start)) / sd if sd > 0 else 0.0
    spread = h[t] - l[t]
    day = (c[t] / c[t - 1] - 1) * 100
    gap = (o[t] / c[t - 1] - 1) * 100
    usual = v[t - 50 : t].mean()
    parts = [
        f"Candle: {day:+.1f}%" + (f", gap {gap:+.1f}%" if abs(gap) >= 1 else "") + (f", closed {(c[t] - l[t]) / spread * 100:.0f}% up its range" if spread > 0 else "")
        + (f", volume {v[t] / usual:.1f}× usual" if usual > 0 else "") + ".",
        ("Above the " + ", ".join(above) + " EMA" if above else "Below every EMA") + (" (stacked)" if stacked else "") + ".",
        f"Super channel {'rising' if slope > 0 else 'falling'}, {bands:+.1f} bands from its middle.",
        (f"Strength {int(rank)} of 99, " if rank is not None and rank == rank else "") + f"{abs((c[t] / h[t - 251 : t + 1].max() - 1) * 100):.0f}% under its 52-week high.",
    ]
    peak = t + 1 + int(np.nanargmax(h[t + 1 : t + AHEAD + 1]))
    run = np.maximum.accumulate(c[t : peak + 1])
    dip = abs((c[t : peak + 1] / run - 1).min() * 100)
    under = np.flatnonzero(c[t + 1 : peak + 1] < emas[20][t + 1 : peak + 1])
    after = f"Top after {peak - t} sessions; deepest dip on the way {dip:.0f}%; " + (
        f"first close under the 20 EMA on session {int(under[0]) + 1}." if len(under) else "never closed under the 20 EMA on the way.")
    return " ".join(parts), after


def rows(data: dict[str, pd.DataFrame], exchange: str = "NSE") -> list[dict]:
    chosen = choose(find(data))
    ranks = _strength(data, {x["day"] for x in chosen})
    out = []
    for x in chosen:
        df, t = data[x["symbol"]], x["t"]
        note, after = words(df, t, ranks.get(x["day"], {}).get(x["symbol"]))
        out.append({"exchange": exchange, "symbol": x["symbol"], "day": x["day"], "won": x["won"], "note": note,
                    "after": after if x["won"] else "", "best": x["best"], "worst": x["worst"], "seen": AHEAD, "pic": picture(df, t)})
    return out


def publish(data: dict[str, pd.DataFrame], exchange: str, url: str, head: dict, log=print) -> None:
    """Adds what is new and takes away what has dropped off. Without the table (SQL not run) it does nothing."""
    api = f"{url}/rest/v1/big_movers"
    r = requests.get(f"{api}?exchange=eq.{exchange}&select=id,symbol,day&limit=1000", headers=head, timeout=60)
    if r.status_code >= 400:
        log("Big movers: no table yet (supabase/big-movers.sql not run): skipped.")
        return
    have = {(x["symbol"], x["day"]): x["id"] for x in r.json()}
    shelf = rows(data, exchange)
    if not shelf:  # too little history this run: leave the shelf as it is
        return
    new = [x for x in shelf if (x["symbol"], x["day"]) not in have]
    for i in range(0, len(new), 100):
        requests.post(api, headers={**head, "Prefer": "return=minimal"}, json=new[i : i + 100], timeout=60).raise_for_status()
    wanted = {(x["symbol"], x["day"]) for x in shelf}
    gone = [i for k, i in have.items() if k not in wanted]
    for i in range(0, len(gone), 100):
        requests.delete(f"{api}?id=in.({','.join(gone[i : i + 100])})", headers=head, timeout=60).raise_for_status()
    log(f"Big movers: {len(shelf)} on the shelf ({len(new)} added, {len(gone)} removed).")
