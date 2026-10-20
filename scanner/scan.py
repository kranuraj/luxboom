"""Daily NSE scan: finds Green Dot and Purple Diamond stocks and writes them to Supabase.

Runs in GitHub Actions. Needs two secrets:
  SUPABASE_URL          e.g. https://xxxx.supabase.co
  SUPABASE_SERVICE_KEY  the secret (service_role / sb_secret_) key; never put this in the website
"""

from __future__ import annotations

import io
import math
import os
import sys
import time
from datetime import datetime, timedelta, timezone

import pandas as pd
import requests
import yfinance as yf

from signals import ema_order, find_signals

IST = timezone(timedelta(hours=5, minutes=30))
EXCHANGE = "NSE"
BATCH = 100
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"}
EQUITY_LIST_URLS = [
    "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv",
    "https://archives.nseindia.com/content/equities/EQUITY_L.csv",
]

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/").removesuffix("/rest/v1")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")


def log(msg: str) -> None:
    print(f"[{datetime.now(IST):%H:%M:%S}] {msg}", flush=True)


def annotate(level: str, msg: str) -> None:
    """Shows the message on the run's summary page (and in the GitHub API) as well as in the log."""
    print(f"::{level}::{msg.replace(chr(10), ' ')}", flush=True)


# ── Supabase ────────────────────────────────────────────────────────────────


def sb(method: str, path: str, **kwargs) -> requests.Response:
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        **kwargs.pop("headers", {}),
    }
    r = requests.request(method, f"{SUPABASE_URL}/rest/v1/{path}", headers=headers, timeout=60, **kwargs)
    if r.status_code >= 400:
        raise RuntimeError(f"Supabase {method} {path} failed: {r.status_code} {r.text[:300]}")
    return r


def lookback_days() -> int:
    rows = sb("GET", "settings?key=eq.lookback_days&select=value").json()
    try:
        days = int(rows[0]["value"])
        return days if days > 0 else 90
    except (IndexError, KeyError, TypeError, ValueError):
        return 90


# ── Data ────────────────────────────────────────────────────────────────────


def nse_universe() -> list[tuple[str, str]]:
    """NSE main-board equities (series EQ and BE) as (symbol, company name)."""
    last_error = None
    for url in EQUITY_LIST_URLS:
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
            r.raise_for_status()
            df = pd.read_csv(io.StringIO(r.text))
            df.columns = [c.strip().upper() for c in df.columns]
            df = df[df["SERIES"].astype(str).str.strip().isin(["EQ", "BE"])]
            return [(str(s).strip(), str(n).strip()) for s, n in zip(df["SYMBOL"], df["NAME OF COMPANY"])]
        except Exception as e:  # noqa: BLE001
            last_error = e
            annotate("warning", f"Equity list from {url} failed: {e}")
    raise RuntimeError(f"Could not download the NSE equity list: {last_error}")


def download(symbols: list[str]) -> dict[str, pd.DataFrame]:
    """Two years of daily candles per symbol from Yahoo Finance (split-adjusted, not dividend-adjusted)."""
    tickers = [f"{s}.NS" for s in symbols]
    for attempt in range(3):
        try:
            data = yf.download(
                tickers,
                period="2y",
                interval="1d",
                auto_adjust=False,
                group_by="ticker",
                threads=True,
                progress=False,
            )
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
        if len(df) >= 60:
            out[sym] = df
    return out


# ── Scan ────────────────────────────────────────────────────────────────────


def to_float(x) -> float:
    try:
        f = float(x)
        return f if math.isfinite(f) else math.nan
    except (TypeError, ValueError):
        return math.nan


def scan_symbol(symbol: str, name: str, df: pd.DataFrame, since: str) -> list[dict]:
    opens = [to_float(v) for v in df["Open"]]
    highs = [to_float(v) for v in df["High"]]
    closes = [to_float(v) for v in df["Close"]]
    volumes = [to_float(v) for v in df["Volume"]]
    dates = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index]

    order = ema_order(closes)
    last_close = closes[-1]
    rows = []
    for s in find_signals(opens, highs, closes, volumes):
        date = dates[s.index]
        if date < since:
            continue
        rows.append(
            {
                "exchange": EXCHANGE,
                "symbol": symbol,
                "name": name,
                "signal_type": s.kind,
                "signal_date": date,
                "green_dot_date": dates[s.dot_index] if s.kind == "breakout" else None,
                "dot_shade": s.shade,
                "ema_order": order,
                "close": round(last_close, 2) if math.isfinite(last_close) else None,
                "rvol": round(s.rvol, 2) if s.rvol is not None and math.isfinite(s.rvol) else None,
            }
        )
    return rows


def main() -> int:
    if not SUPABASE_URL or not SUPABASE_KEY:
        annotate("error", "Missing SUPABASE_URL or SUPABASE_SERVICE_KEY secret.")
        return 1

    now = datetime.now(IST)
    days = lookback_days()
    since = (now.date() - timedelta(days=days)).isoformat()
    log(f"Lookback {days} days (signals since {since})")

    universe = nse_universe()
    names = dict(universe)
    symbols = list(names)
    log(f"{len(symbols)} NSE stocks to scan")

    rows: list[dict] = []
    latest_bar = ""
    scanned = 0
    for start in range(0, len(symbols), BATCH):
        batch = symbols[start : start + BATCH]
        data = download(batch)
        for sym, df in data.items():
            try:
                rows.extend(scan_symbol(sym, names[sym], df, since))
                scanned += 1
                latest_bar = max(latest_bar, pd.Timestamp(df.index[-1]).strftime("%Y-%m-%d"))
            except Exception as e:  # noqa: BLE001
                log(f"{sym}: {e}")
        log(f"Scanned {min(start + BATCH, len(symbols))}/{len(symbols)} · {len(rows)} signals so far")
        time.sleep(1)

    if scanned < len(symbols) * 0.5:
        annotate("error", f"Only {scanned} of {len(symbols)} stocks downloaded; keeping the previous data.")
        return 1

    # Replace this exchange's signals in the lookback window, and drop anything older.
    sb("DELETE", f"signals?exchange=eq.{EXCHANGE}")
    for start in range(0, len(rows), 500):
        sb("POST", "signals", json=rows[start : start + 500], headers={"Prefer": "resolution=merge-duplicates,return=minimal"})

    # Confirmed once today's candle has closed (after 15:30 IST); provisional during market hours.
    closed = latest_bar < now.date().isoformat() or now.time() >= datetime.strptime("15:35", "%H:%M").time()
    sb(
        "POST",
        "feed_meta",
        json={"exchange": EXCHANGE, "updated_at": datetime.now(timezone.utc).isoformat(), "status": "confirmed" if closed else "provisional"},
        headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
    )

    dots = sum(r["signal_type"] == "green_dot" for r in rows)
    annotate("notice", f"Done: {scanned} stocks, {dots} green dots, {len(rows) - dots} breakouts, latest candle {latest_bar}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # noqa: BLE001
        annotate("error", f"{type(e).__name__}: {e}")
        raise
