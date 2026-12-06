"""Each stock's whole price history for the chart page, stored once and reused (supabase/chart-history.sql).

The scan keeps about three years of candles; this keeps everything before that, back to the listing, as
one compressed file per stock in Supabase Storage (chart-history/<exchange>/<symbol>.json.gz). The chart
loads it only when a member scrolls back past the three years. Nothing here changes the scan or its
signals.

Modes:
  all      every stock with chart candles (the one-time run; takes a while)
  missing  stocks without a file yet (new to the chart, or skipped before)
  stale    stocks whose stored prices were restated (a split or bonus; noted by scanner/charts.py)

Usage: python chart_history.py NSE|BSE|INDEX all|missing|stale
"""

from __future__ import annotations

import gzip
import json
import math
import os
import sys
import time
from datetime import date, timedelta

import pandas as pd
import requests
import yfinance as yf

URL = os.environ["SUPABASE_URL"].rstrip("/")
KEY = os.environ["SUPABASE_SERVICE_KEY"]
HEAD = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}
BUCKET = "chart-history"


def key(sym: str) -> str:
    """Storage refuses "^" in names, so index symbols (^CRSLDX) are stored as _IDX_CRSLDX."""
    return sym.replace("^", "_IDX_")
SUFFIX = {"NSE": ".NS", "BSE": ".BO", "INDEX": ""}
EPOCH = date(1970, 1, 1)
BATCH = 40
# The file runs this far past the window's start, so the chart can line the two sources up.
OVERLAP_DAYS = 120
# Less than this before the window: nothing older worth a file.
MIN_OLDER = 20


def log(msg: str) -> None:
    print(msg, flush=True)


def rest(path: str) -> list[dict]:
    out: list[dict] = []
    start = 0
    while True:
        r = requests.get(f"{URL}/rest/v1/{path}", headers={**HEAD, "Range": f"{start}-{start + 999}"}, timeout=60)
        r.raise_for_status()
        page = r.json()
        out.extend(page)
        if len(page) < 1000:
            return out
        start += 1000


def window_start(exchange: str) -> date:
    rows = rest(f"chart_meta?exchange=eq.{'NSE' if exchange == 'INDEX' else exchange}&select=window_start")
    if not rows or not rows[0].get("window_start"):
        # Not an error: the exchange isn't being scanned (switched off in Admin), so it has no charts.
        print(f"No chart window for {exchange} yet (not scanned): nothing to do.", flush=True)
        raise SystemExit(0)
    return date.fromisoformat(rows[0]["window_start"])


def chart_symbols(exchange: str) -> list[str]:
    rows = rest(f"chart_candles?exchange=eq.{exchange}&select=symbol&period=eq.{period_now()}")
    if not rows:  # early in a quarter, before any candle of it: the last one
        rows = rest(f"chart_candles?exchange=eq.{exchange}&select=symbol&order=period.desc&limit=5000")
    return sorted({r["symbol"] for r in rows})


def period_now() -> int:
    d = date.today()
    return d.year * 10 + (d.month - 1) // 3 + 1


def existing(exchange: str) -> set[str]:
    out: set[str] = set()
    offset = 0
    while True:
        r = requests.post(
            f"{URL}/storage/v1/object/list/{BUCKET}",
            headers=HEAD,
            json={"prefix": f"{exchange}/", "limit": 1000, "offset": offset},
            timeout=60,
        )
        r.raise_for_status()
        page = r.json()
        out.update(o["name"].removesuffix(".json.gz").replace("_IDX_", "^") for o in page if o.get("name", "").endswith(".json.gz"))
        if len(page) < 1000:
            return out
        offset += 1000


def stale(exchange: str) -> list[str]:
    return sorted({r["symbol"] for r in rest(f"chart_history_stale?exchange=eq.{exchange}&select=symbol")})


def num(v) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def download(symbols: list[str], suffix: str) -> dict[str, pd.DataFrame]:
    """The whole daily history, adjusted the same way as the scan (splits yes, dividends no)."""
    tickers = [f"{s}{suffix}" for s in symbols]
    for attempt in range(3):
        try:
            data = yf.download(tickers, period="max", interval="1d", auto_adjust=False, group_by="ticker", threads=True, progress=False)
            break
        except Exception as e:  # noqa: BLE001
            log(f"Download attempt {attempt + 1} failed: {e}")
            time.sleep(10 * (attempt + 1))
    else:
        return {}
    out: dict[str, pd.DataFrame] = {}
    for sym, tk in zip(symbols, tickers):
        try:
            df = data[tk] if isinstance(data.columns, pd.MultiIndex) else data
        except KeyError:
            continue
        df = df[["Open", "High", "Low", "Close", "Volume"]].dropna(subset=["Open", "High", "Low", "Close"])
        if len(df):
            out[sym] = df
    return out


def upload(exchange: str, sym: str, df: pd.DataFrame) -> None:
    body = {"days": [], "open": [], "high": [], "low": [], "close": [], "volume": []}
    for ts, row in zip(df.index, df.itertuples(index=False)):
        body["days"].append((pd.Timestamp(ts).date() - EPOCH).days)
        body["open"].append(num(row.Open))
        body["high"].append(num(row.High))
        body["low"].append(num(row.Low))
        body["close"].append(num(row.Close))
        body["volume"].append(num(row.Volume))
    data = gzip.compress(json.dumps(body, separators=(",", ":")).encode(), compresslevel=9)
    r = requests.post(
        f"{URL}/storage/v1/object/{BUCKET}/{exchange}/{key(sym)}.json.gz",
        headers={**HEAD, "Content-Type": "application/octet-stream", "x-upsert": "true", "Cache-Control": "max-age=86400"},
        data=data,
        timeout=60,
    )
    r.raise_for_status()


def from_nse(exchange: str, syms: list[str], start: date, cut: pd.Timestamp) -> int:
    """NSE stocks Yahoo couldn't give: their history from NSE's own daily price files (one-time job).

    Reads every trading day from NSE_FROM (default 1995) up to the chart's window, keeping only the
    stocks without a history file yet. Adjusted for splits and bonuses the same way as the scan.
    """
    import nse_prices  # noqa: PLC0415

    if exchange != "NSE":
        log("The nse mode is for NSE only.")
        return 2
    have = existing(exchange)
    todo = {s for s in syms if s not in have}
    log(f"NSE files: {len(todo)} stocks have no history file yet")
    if not todo:
        return 0
    since = date.fromisoformat(os.environ.get("NSE_FROM", "1995-01-01"))
    hist = nse_prices.history(since, cut.date(), log=log, symbols=todo)
    if not hist:
        # NSE's files didn't come through (blocked or down): mark nothing, so a later run can try again.
        # (Few found is fine: most of these are new listings with nothing before the chart's window.)
        log(f"Only {len(hist)} of {len(todo)} stocks found in NSE's files: stopping without changes.")
        return 1
    done = empty = 0
    for sym in sorted(todo):
        df = hist.get(sym)
        if df is None or (df.index < pd.Timestamp(start)).sum() < MIN_OLDER:
            # Nothing older than the chart's window in NSE's files either: mark as done.
            upload(exchange, sym, (df if df is not None else pd.DataFrame(columns=["Open", "High", "Low", "Close", "Volume"])).iloc[0:0])
            empty += 1
            continue
        upload(exchange, sym, df[df.index < cut])
        done += 1
    log(f"Done: {done} history files stored from NSE's files, {empty} had nothing older.")
    return 0


def main() -> int:
    exchange, mode = (sys.argv[1:3] + ["missing"])[:2]
    if exchange not in SUFFIX or mode not in ("all", "missing", "stale", "nse"):
        print(__doc__)
        return 2
    start = window_start(exchange)
    cut = pd.Timestamp(start + timedelta(days=OVERLAP_DAYS))
    # Every stored index too (the benchmark and the ones members can compare LuxRS against).
    syms = chart_symbols(exchange)
    if mode == "missing":
        have = existing(exchange)
        syms = [s for s in syms if s not in have]
    elif mode == "stale":
        syms = [s for s in stale(exchange) if s in set(syms)] if exchange != "INDEX" else stale(exchange)
    if mode == "nse":
        return from_nse(exchange, syms, start, cut)
    log(f"{exchange} {mode}: {len(syms)} stocks")
    done = skipped = 0
    for i in range(0, len(syms), BATCH):
        batch = syms[i : i + BATCH]
        got = download(batch, SUFFIX[exchange])
        for sym in batch:
            df = got.get(sym)
            if df is None:
                skipped += 1  # not downloaded this time: tried again next week
                continue
            if (df.index < pd.Timestamp(start)).sum() < MIN_OLDER:
                # Listed within the window: the chart already has it all. An empty file marks it as
                # done, so the weekly run doesn't fetch it again (later years stay in the database).
                upload(exchange, sym, df.iloc[0:0])
                skipped += 1
                continue
            upload(exchange, sym, df[df.index < cut])
            done += 1
        if mode == "stale" and batch:
            names = ",".join(f'"{s}"' for s in batch)
            requests.delete(f"{URL}/rest/v1/chart_history_stale?exchange=eq.{exchange}&symbol=in.({names})", headers=HEAD, timeout=60)
        log(f"  {min(i + BATCH, len(syms))}/{len(syms)}: {done} stored, {skipped} with nothing older or not downloaded")
    log(f"Done: {done} history files stored, {skipped} skipped.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
