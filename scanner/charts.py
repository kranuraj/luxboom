"""Stores the candles each scan used, for the website's chart page (supabase/charts.sql).

One row per stock per calendar quarter. Only quarters whose candles changed are written: normally just
the current one (today's candle), or an older one after a split or bonus restates it. Prices are stored
as float8 exactly as the scan computed them, so the chart's indicators see the very same numbers.
"""

from __future__ import annotations

import hashlib
import json
import math
from collections.abc import Callable
from datetime import date

import pandas as pd

EPOCH = date(1970, 1, 1)
BATCH = 150


def _num(v) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def period_of(d: date) -> int:
    return d.year * 10 + (d.month - 1) // 3 + 1


def quarters(df: pd.DataFrame) -> dict[int, dict]:
    """The candles split into quarters, each as the row's arrays."""
    out: dict[int, dict] = {}
    for ts, row in zip(df.index, df[["Open", "High", "Low", "Close", "Volume"]].itertuples(index=False)):
        d = pd.Timestamp(ts).date()
        q = out.setdefault(period_of(d), {"days": [], "open": [], "high": [], "low": [], "close": [], "volume": []})
        q["days"].append((d - EPOCH).days)
        for key, v in zip(("open", "high", "low", "close", "volume"), row):
            q[key].append(_num(v))
    for q in out.values():
        q["hash"] = hashlib.sha1(json.dumps(q, separators=(",", ":")).encode()).hexdigest()
    return out


def stored_hashes(sb_get: Callable[[str], list[dict] | None], exchange: str) -> dict[tuple[str, int], str]:
    page = sb_get(f"chart_candles?exchange=eq.{exchange}&select=symbol,period,hash&order=symbol,period")
    if page is None:
        raise RuntimeError("chart_candles not readable (run supabase/charts.sql)")
    return {(r["symbol"], int(r["period"])): r["hash"] for r in page}


def write(
    sb: Callable,
    sb_get: Callable[[str], list[dict] | None],
    in_list: Callable,
    exchange: str,
    data: dict[str, pd.DataFrame],
    window_start: date,
    benchmark: tuple[str, pd.Series] | None,
    universe: set[str] | None,
    log: Callable[[str], None] = print,
    indexes: list[tuple[str, pd.Series]] | None = None,
) -> dict[str, int]:
    """Writes changed quarters for `data` (and the benchmark under INDEX) and, for NSE, removes stocks no
    longer listed. Quarters before the window are kept (the chart's full history reads them). A stock
    whose earlier quarter changed (a split or bonus restating its prices) is noted for its history file
    to be rebuilt (scanner/chart_history.py). Returns counts for the run summary."""
    upsert = {"Prefer": "resolution=merge-duplicates,return=minimal"}
    jobs: list[tuple[str, str, dict[str, pd.DataFrame]]] = [(exchange, "", data)]
    # The benchmark and the chart's other indexes, closes only, under INDEX.
    index_frames: dict[str, pd.DataFrame] = {}
    for sym, close in ([benchmark] if benchmark is not None else []) + list(indexes or []):
        frame = pd.DataFrame({"Open": close, "High": close, "Low": close, "Close": close, "Volume": 0.0})
        frame.index = pd.DatetimeIndex(pd.to_datetime(frame.index)).tz_localize(None)
        index_frames[sym] = frame
    if index_frames:
        jobs.append(("INDEX", "", index_frames))
    first = period_of(window_start)
    stats = {"stocks": 0, "written": 0, "unchanged": 0, "restated": 0}
    today_q = period_of(date.today())
    for ex, _, frames in jobs:
        have = stored_hashes(sb_get, ex)
        rows: list[dict] = []
        restated: set[str] = set()
        for sym, df in frames.items():
            stats["stocks"] += ex == exchange
            for period, q in quarters(df).items():
                if period < first:
                    continue
                # The window's first quarter is only partly in the window: a stored (complete) copy
                # is kept rather than cut down to the window's days.
                if period == first and (sym, period) in have:
                    stats["unchanged"] += 1
                    continue
                if have.get((sym, period)) == q["hash"]:
                    stats["unchanged"] += 1
                    continue
                # A finished quarter (not this one or the last) that was stored and now differs.
                if (sym, period) in have and period < today_q - 1:
                    restated.add(sym)
                rows.append({"exchange": ex, "symbol": sym, "period": period, **q})
        for start in range(0, len(rows), BATCH):
            sb("POST", "chart_candles", json=rows[start : start + BATCH], headers=upsert)
        stats["written"] += len(rows)
        if restated:
            stats["restated"] += len(restated)
            try:
                sb("POST", "chart_history_stale", json=[{"exchange": ex, "symbol": s} for s in sorted(restated)], headers=upsert)
            except Exception as e:  # noqa: BLE001  (before supabase/chart-history.sql: nothing to note)
                log(f"Charts: restated history not noted ({e})")
    if universe is not None:
        gone = sorted({s for s, _ in stored_hashes(sb_get, exchange)} - universe)
        for start in range(0, len(gone), 150):
            sb("DELETE", f"chart_candles?exchange=eq.{exchange}&symbol=in.{in_list(gone[start : start + 150])}")
    sb(
        "POST",
        "chart_meta",
        json={"exchange": exchange, "window_start": window_start.isoformat(), "benchmark": benchmark[0] if benchmark else None,
              "updated_at": pd.Timestamp.now(tz="UTC").isoformat()},
        headers=upsert,
    )
    log(f"Charts: {stats['stocks']} stocks, {stats['written']} quarters written, {stats['unchanged']} unchanged, {stats['restated']} restated")
    return stats
