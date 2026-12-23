"""The "Highest volume + gap up" scan (screeners.py, built-in "volgap"): a day that opened above the day
before's high on the stock's highest volume in a quarter, in a year, or ever; today or in the last few
sessions. "Ever" is checked against the chart's stored history, back to the listing (chart_history.py).
"""

from __future__ import annotations

import gzip
import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import requests

QUARTER, YEAR = 63, 252   # sessions, the day itself included
DAYS = 5                  # today and the four sessions before it
MIN_PRICE = 20
STALE_DAYS = 7            # a stock that hasn't traded for a week isn't in a "today" scan
RECHECK_DAYS = 30
EPOCH = date(1970, 1, 1)
# Kept with NSE's price files between runs, so each history file is downloaded once, not every scan.
CACHE = Path(os.environ.get("NSE_PRICE_DIR", Path(__file__).with_name("nse-prices"))) / "highest-volume.json"


def day_no(ts) -> int:
    return (pd.Timestamp(ts).date() - EPOCH).days


def hit(df: pd.DataFrame, newest: pd.Timestamp | None = None) -> dict | None:
    """The latest such day. `level` is quarter, year or all (the highest in all of these candles: "ever",
    once the older history agrees)."""
    if newest is not None and pd.Timestamp(newest) - pd.Timestamp(df.index[-1]) > timedelta(days=STALE_DAYS):
        return None
    o, h, c = (df[k].to_numpy(float) for k in ("Open", "High", "Close"))
    v = np.nan_to_num(df["Volume"].to_numpy(float))
    n = len(c)
    if not c[-1] >= MIN_PRICE:
        return None
    for ago in range(DAYS):
        i = n - 1 - ago
        if i < QUARTER - 1:
            return None
        if not (o[i] > h[i - 1] and c[i - 1] > 0 and v[i] > v[i - QUARTER + 1 : i].max()):
            continue
        level = "quarter"
        if i >= YEAR - 1 and v[i] > v[i - YEAR + 1 : i].max():
            level = "year"
        if v[i] > v[:i].max():
            level = "all"
        avg = v[max(0, i - 50) : i].mean()
        return {
            "level": level,
            "days": ago,
            "gap": round(float(o[i] / c[i - 1] - 1) * 100, 1),
            "vol": round(float(v[i] / avg), 1) if avg > 0 else None,
            "_v": float(v[i]),
            "_long": i >= YEAR - 1,
        }
    return None


# ── Before the scan's candles ────────────────────────────────────────────────────────────

def summarise(days: list, closes: list, volumes: list) -> dict:
    """The highest volume, and the last day's close: the scan's close that day shows any split since."""
    rows = [(int(d), c, v or 0) for d, c, v in zip(days, closes, volumes) if c]
    if not rows:
        return {"max": 0, "day": 0, "close": 0}
    last = max(rows)
    return {"max": max(r[2] for r in rows), "day": last[0], "close": last[1]}


def fetch(url: str, head: dict, exchange: str, sym: str, first: int) -> dict | None:
    """The stock's older history, from its stored file; None when it can't be told."""
    r = requests.get(f"{url}/storage/v1/object/chart-history/{exchange}/{requests.utils.quote(sym)}.json.gz", headers=head, timeout=30)
    if not r.ok:
        return None
    raw = r.content
    body = json.loads(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)
    days, closes, volumes = list(body["days"]), list(body["close"]), list(body["volume"])
    if not days or max(days) < first:
        # The file ends before the scan's candles begin (their window moves on): the chart's stored
        # candles fill the space between.
        d = EPOCH + timedelta(days=first)
        r = requests.get(
            f"{url}/rest/v1/chart_candles",
            params={"exchange": f"eq.{exchange}", "symbol": f"eq.{sym}", "period": f"lte.{d.year * 10 + (d.month - 1) // 3 + 1}", "select": "days,close,volume"},
            headers=head, timeout=30,
        )
        r.raise_for_status()
        for row in r.json():
            days += row["days"]
            closes += row["close"]
            volumes += row["volume"]
    return summarise(days, closes, volumes)


def is_ever(old: dict | None, df: pd.DataFrame, volume: float) -> bool:
    """Whether the volume also beats everything before the scan's candles. Unknown counts as no."""
    if old is None:
        return False
    if not old["max"]:
        return True
    same = [i for i, ts in enumerate(df.index) if day_no(ts) == old["day"]]
    if not same:
        return False
    # A split since the file was made: its prices are on the old scale, its volumes the other way.
    scale = old["close"] / float(df["Close"].iloc[same[0]])
    return volume > old["max"] * scale


def settle(hits: list[tuple[str, dict]], data: dict[str, pd.DataFrame], exchange: str, get=None) -> list[tuple[str, dict]]:
    """Turns "all" into ever, year or quarter with the older history, and drops the working figures."""
    try:
        cache = json.loads(CACHE.read_text())
    except (OSError, ValueError):
        cache = {}
    if get is None:
        url, key = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_SERVICE_KEY"]
        head = {"apikey": key, "Authorization": f"Bearer {key}"}

        def get(sym: str, first: int) -> dict | None:
            return fetch(url, head, exchange, sym, first)

    today = day_no(date.today())

    def look(sym: str) -> tuple[str, dict | None]:
        first = day_no(data[sym].index[0])
        old = cache.get(f"{exchange}:{sym}")
        if old and (old["day"] >= first or (not old["day"] and today - old["at"] < RECHECK_DAYS)):
            return sym, old
        try:
            got = get(sym, first)
        except Exception:  # noqa: BLE001  (one stock's history never stops the scan)
            return sym, None
        return sym, {**got, "at": today} if got else None

    with ThreadPoolExecutor(8) as pool:
        found = dict(pool.map(look, [s for s, i in hits if i["level"] == "all"]))
    out = []
    for sym, info in hits:
        volume, long = info.pop("_v"), info.pop("_long")
        if info["level"] == "all":
            info["level"] = "ever" if is_ever(found[sym], data[sym], volume) else "year" if long else "quarter"
        out.append((sym, info))
    unknown = sum(v is None for v in found.values())
    print(f"  Highest volume: {len(found)} checked against their full history, {unknown} without one", flush=True)
    try:
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        CACHE.write_text(json.dumps({**cache, **{f"{exchange}:{s}": o for s, o in found.items() if o}}))
    except OSError:
        pass
    return out
