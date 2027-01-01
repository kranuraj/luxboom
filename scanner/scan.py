"""Daily scan: finds Green Dot and GD Breakout (Purple Diamond) stocks on NSE or BSE and writes them to Supabase.

Usage: python scan.py NSE   (or BSE)

Runs in GitHub Actions. Needs two secrets:
  SUPABASE_URL          e.g. https://xxxx.supabase.co
  SUPABASE_SERVICE_KEY  the secret (service_role / sb_secret_) key; never put this in the website
"""

from __future__ import annotations

import io
import json
import math
import os
import sys
import time
import types
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

from urllib.parse import quote

import pandas as pd
import requests
import yfinance as yf

import charts as chart_store
import health
import lab
import new_listings
import nse_prices
import price_cache
import screener_data
import surveillance
import retest
import backtest
import rs as luxrs
import themes as theme_math



def _load_engine():
    """The signal engine ships encrypted (engine.enc); LUXBOOM_ENGINE_KEY unlocks it at run time.

    A plain signals.py beside this file (never committed) is used instead for local development.
    """
    key = os.environ.get("LUXBOOM_ENGINE_KEY", "").strip()
    sealed = Path(__file__).with_name("engine.enc")
    if key and sealed.exists():
        from cryptography.fernet import Fernet

        source = Fernet(key.encode()).decrypt(sealed.read_bytes()).decode()
        engine = types.ModuleType("engine")
        sys.modules["engine"] = engine  # dataclasses look the module up by name
        exec(compile(source, "engine", "exec"), engine.__dict__)  # noqa: S102 - our own sealed code
        return engine
    import signals as engine  # local development only

    return engine


_engine = _load_engine()
ema_order, find_signals = _engine.ema_order, _engine.find_signals

IST = timezone(timedelta(hours=5, minutes=30))
BATCH = 100
# The scan needs this many daily candles before the first possible green dot (26-day EMA + 9-day average).
MIN_CANDLES = 35
WEEKLY_LOOKBACK_DAYS = 365  # weekly signals are kept for at least a year
HISTORY_DAYS = 730  # recent-IPO window
# Three years of candles: LuxRS needs a full 52-week window of RS values, each over a 52-week window.
DOWNLOAD_PERIOD = "3y"
# Exchanges that get the RS tab (LuxRS) readings; add "BSE" to switch it on there.
RS_EXCHANGES = {"NSE"}
DEFAULT_RS_BENCHMARK = {"symbol": "^CRSLDX", "name": "Nifty 500"}
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"}
EQUITY_LIST_URLS = [
    "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv",
    "https://archives.nseindia.com/content/equities/EQUITY_L.csv",
]
# NSE's list of stocks with futures & options (market lots per expiry); refreshed every NSE scan.
PRICE_BAND_URLS = [
    "https://nsearchives.nseindia.com/content/equities/sec_list.csv",
    "https://archives.nseindia.com/content/equities/sec_list.csv",
]
FNO_LIST_URLS = [
    "https://nsearchives.nseindia.com/content/fo/fo_mktlots.csv",
    "https://archives.nseindia.com/content/fo/fo_mktlots.csv",
]
# NSE Emerge (SME) companies: their own list, series SM and ST. Optional: if it can't be read, the scan
# carries on with the main board.
SME_LIST_URLS = [
    "https://nsearchives.nseindia.com/emerge/corporates/content/SME_EQUITY_L.csv",
    "https://archives.nseindia.com/emerge/corporates/content/SME_EQUITY_L.csv",
]
FNO_MIN = 100  # fewer symbols than this means a bad download: keep the stored list
BSE_LIST_URL = (
    "https://api.bseindia.com/BseIndiaAPI/api/ListofScripData/w"
    "?Group=&Scripcode=&industry=&segment=Equity&status=Active"
)
BSE_BHAVCOPY_URL = "https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_{date}_F_0000.CSV"
# Main-board BSE groups; SME (M, MT) and suspended or non-compliant (Z) are left out, like NSE's SME series.
BSE_GROUPS = {"A", "B", "T", "X", "XT"}
YAHOO_SUFFIX = {"NSE": ".NS", "BSE": ".BO"}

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


def parse_listing(value) -> str | None:
    try:
        return pd.to_datetime(str(value).strip(), format="%d-%b-%Y").strftime("%Y-%m-%d")
    except (ValueError, TypeError):
        return None


def last_known_nse() -> list[tuple[str, str, str | None]]:
    """The NSE stocks the previous scan covered (from the RS readings), for when NSE refuses its list."""
    latest = sb("GET", "rs_daily?exchange=eq.NSE&select=day&order=day.desc&limit=1").json()
    if not latest:
        return []
    day = latest[0]["day"]
    out: list[tuple[str, str, str | None]] = []
    offset = 0
    while True:
        page = sb("GET", f"rs_daily?exchange=eq.NSE&day=eq.{day}&select=symbol,name&order=symbol&offset={offset}&limit=1000").json()
        out += [(r["symbol"], r.get("name") or r["symbol"], None) for r in page]
        if len(page) < 1000:
            break
        offset += 1000
    # Plus every stock with a chart (new listings, and stocks with no RS reading), so none is taken for
    # delisted and loses its chart.
    have = {sym for sym, _, _ in out}
    since = chart_store.period_of(datetime.now(IST).date() - timedelta(days=90))
    for r in sb_get(f"chart_candles?exchange=eq.NSE&period=gte.{since}&select=symbol&order=symbol,period") or []:
        if r["symbol"] not in have:
            have.add(r["symbol"])
            out.append((r["symbol"], r["symbol"], None))
    # Plus every stock that has signals now.
    offset = 0
    while True:
        page = sb("GET", f"signals?exchange=eq.NSE&select=symbol,name&order=symbol&offset={offset}&limit=1000").json()
        for r in page:
            if r["symbol"] not in have:
                have.add(r["symbol"])
                out.append((r["symbol"], r.get("name") or r["symbol"], None))
        if len(page) < 1000:
            return out
        offset += 1000


def nse_universe() -> list[tuple[str, str, str | None]]:
    """NSE equities (main board EQ / BE, and SME SM / ST) as (symbol, company name, listing date).

    NSE sometimes refuses GitHub's servers for a while (403): try again a few times, then fall back to
    the stocks the previous scan covered, so one refusal doesn't stop the scan."""
    for attempt in range(3):
        try:
            return _nse_list()
        except Exception as e:  # noqa: BLE001
            log(f"NSE equity list, attempt {attempt + 1}: {e}")
            if attempt < 2:
                time.sleep(20 * (attempt + 1))
    known = last_known_nse()
    if known:
        annotate("warning", f"NSE refused its equity list; scanning the {len(known)} stocks from the last scan instead (new listings wait for the next run).")
        return known
    raise RuntimeError("Could not download the NSE equity list, and there is no earlier list to fall back on.")


# The SME (Emerge) stocks of the last list read, so they can be marked as such.
SME_SYMBOLS: set[str] = set()


def _nse_list() -> list[tuple[str, str, str | None]]:
    """Main-board stocks, plus NSE SME (Emerge) stocks when their list can be read."""
    main = _nse_main_list()
    seen = {s for s, _, _ in main}
    sme = [x for x in _nse_sme_list() if x[0] not in seen]
    SME_SYMBOLS.update(s for s, _, _ in sme)
    return main + sme


def _nse_sme_list() -> list[tuple[str, str, str | None]]:
    for url in SME_LIST_URLS:
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
            r.raise_for_status()
            df = pd.read_csv(io.StringIO(r.text))
            df.columns = [c.strip().upper() for c in df.columns]
            # The SME file's column names differ from the main board's (and have changed before): match loosely.
            col = lambda *keys: next((c for c in df.columns if all(k in c for k in keys)), None)  # noqa: E731
            sym_c, name_c, series_c, date_c = col("SYMBOL"), col("NAME"), col("SERIES"), col("LISTING")
            if not sym_c or not name_c:
                raise ValueError(f"unexpected columns {list(df.columns)}")
            if series_c:
                df = df[df[series_c].astype(str).str.strip().isin(["SM", "ST"])]
            listed = df[date_c] if date_c else [None] * len(df)
            rows = [(str(s).strip(), str(n).strip(), parse_listing(d)) for s, n, d in zip(df[sym_c], df[name_c], listed)]
            log(f"NSE SME list: {len(rows)} stocks")
            return rows
        except Exception as e:  # noqa: BLE001
            log(f"SME list from {url} failed: {e}")
    annotate("warning", "NSE SME list not available this run; SME stocks keep their previous signals.")
    return []


def _nse_main_list() -> list[tuple[str, str, str | None]]:
    last_error = None
    for url in EQUITY_LIST_URLS:
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
            r.raise_for_status()
            df = pd.read_csv(io.StringIO(r.text))
            df.columns = [c.strip().upper() for c in df.columns]
            df = df[df["SERIES"].astype(str).str.strip().isin(["EQ", "BE"])]
            listed = df["DATE OF LISTING"] if "DATE OF LISTING" in df.columns else [None] * len(df)
            return [
                (str(s).strip(), str(n).strip(), parse_listing(d))
                for s, n, d in zip(df["SYMBOL"], df["NAME OF COMPANY"], listed)
            ]
        except Exception as e:  # noqa: BLE001
            last_error = e
            log(f"Equity list from {url} failed: {e}")
    raise RuntimeError(f"Could not download the NSE equity list: {last_error}")


def bse_universe() -> list[tuple[str, str, str | None]]:
    """Active BSE main-board equities as (symbol, company name, listing date unknown).

    Uses BSE's scrip list; falls back to the most recent daily bhavcopy file if the list is unavailable.
    """
    bse_headers = {**HEADERS, "Referer": "https://www.bseindia.com/", "Origin": "https://www.bseindia.com"}
    try:
        r = requests.get(BSE_LIST_URL, headers=bse_headers, timeout=60)
        r.raise_for_status()
        out = []
        for row in r.json():
            group = str(row.get("GROUP", "")).strip().upper()
            symbol = str(row.get("scrip_id", "")).strip()
            name = str(row.get("Issuer_Name") or row.get("Scrip_Name") or symbol).strip()
            if symbol and group in BSE_GROUPS:
                out.append((symbol, name, None))
        if out:
            return out
        annotate("warning", "BSE scrip list came back empty; trying the bhavcopy file.")
    except Exception as e:  # noqa: BLE001
        annotate("warning", f"BSE scrip list failed: {e}; trying the bhavcopy file.")

    day = datetime.now(IST).date()
    for _ in range(10):
        url = BSE_BHAVCOPY_URL.format(date=day.strftime("%Y%m%d"))
        try:
            r = requests.get(url, headers=bse_headers, timeout=60)
            if r.status_code == 200 and "TckrSymb" in r.text[:2000]:
                df = pd.read_csv(io.StringIO(r.text))
                df = df[df["SctySrs"].astype(str).str.strip().str.upper().isin(BSE_GROUPS)]
                return [(str(s).strip(), str(n).strip(), None) for s, n in zip(df["TckrSymb"], df["FinInstrmNm"])]
        except Exception as e:  # noqa: BLE001
            log(f"BSE bhavcopy {url} failed: {e}")
        day -= timedelta(days=1)
    raise RuntimeError("Could not download the BSE stock list.")


def download(symbols: list[str], suffix: str, period: str = DOWNLOAD_PERIOD, min_candles: int | None = None) -> dict[str, pd.DataFrame]:
    """Daily candles per symbol from Yahoo Finance (DOWNLOAD_PERIOD; split-adjusted, not dividend-adjusted)."""
    min_candles = MIN_CANDLES if min_candles is None else min_candles
    tickers = [f"{s}{suffix}" for s in symbols]
    for attempt in range(3):
        try:
            data = yf.download(
                tickers,
                period=period,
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
        if len(df) >= min_candles:
            out[sym] = df
    return out


def download_with_cache(symbols: list[str], suffix: str, cache: dict, window_start, today, stats: dict) -> dict[str, pd.DataFrame]:
    """Same candles as download(): stocks with stored history get only the last month fresh from
    Yahoo; the rest, and any whose stored prices no longer match Yahoo's, are downloaded in full."""
    out: dict[str, pd.DataFrame] = {}
    recent_syms = [s for s in symbols if price_cache.usable(cache.get(s), today)]
    full = [s for s in symbols if s not in recent_syms]
    if recent_syms:
        recent = download(recent_syms, suffix, period="1mo", min_candles=1)
        for sym in recent_syms:
            merged = price_cache.merge(cache[sym], recent.get(sym), window_start)
            if merged is not None and len(merged) >= MIN_CANDLES:
                out[sym] = merged
                stats["recent"] += 1
            else:
                full.append(sym)
    if full:
        out.update(download(full, suffix))
        stats["full"] += len(full)
    cache.update(out)
    return out


# ── Scan ────────────────────────────────────────────────────────────────────


def add_today(have: dict[str, pd.DataFrame], today) -> dict[str, pd.DataFrame]:
    """NSE's files end yesterday until about 7 pm: today's candle comes from Yahoo."""
    have = dict(have)
    stale = [s for s, df in have.items() if pd.Timestamp(df.index[-1]).date() < today]
    if not stale or today.weekday() >= 5:
        return have
    recent = download(stale, ".NS", period="5d", min_candles=1)
    for s in stale:
        r = recent.get(s)
        if r is None:
            continue
        r = r[pd.to_datetime(r.index).tz_localize(None) > pd.Timestamp(have[s].index[-1])] if len(r) else r
        if len(r):
            r.index = pd.to_datetime(r.index).tz_localize(None)
            have[s] = pd.concat([have[s], r[["Open", "High", "Low", "Close", "Volume"]].astype(float)])
    return have


def listing_days(exchange: str, listed: dict[str, str | None]) -> dict[str, str | None]:
    """The listing dates; when NSE refused its list (no dates), those in the last saved file."""
    if any(listed.values()):
        return listed
    r = requests.get(
        f"{SUPABASE_URL}/storage/v1/object/{new_listings.BOARD_PATH.format(exchange=exchange)}",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
        timeout=60,
    )
    r.raise_for_status()  # without it, keep the saved file as it is
    return {**listed, **{row["s"]: row["d"] for row in r.json()}}


def save_listing_file(path: str, exchange: str, rows: list) -> None:
    r = requests.post(
        f"{SUPABASE_URL}/storage/v1/object/{path.format(exchange=exchange)}",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}", "Content-Type": "application/json", "x-upsert": "true", "cache-control": "max-age=300"},
        data=json.dumps(rows),
        timeout=60,
    )
    r.raise_for_status()


def nse_batch(batch: list[str], hist: dict, today, cache: dict, window_start, stats: dict) -> dict[str, pd.DataFrame]:
    """Candles for one batch: NSE's files for past days, Yahoo for today's candle and for any stock NSE lacks."""
    have = {s: hist[s] for s in batch if s in hist and len(hist[s]) >= MIN_CANDLES}
    rest = [s for s in batch if s not in have]
    out = download_with_cache(rest, ".NS", cache, window_start, today, stats) if rest else {}
    before = {s: len(df) for s, df in have.items()}
    have = add_today(have, today)
    stats["today"] += sum(len(df) > before[s] for s, df in have.items())
    stats["nse"] += len(have)
    out.update(have)
    return out


def to_float(x) -> float:
    try:
        f = float(x)
        return f if math.isfinite(f) else math.nan
    except (TypeError, ValueError):
        return math.nan


def listing_date(df: pd.DataFrame, exchange_listing: str | None, today) -> str | None:
    """Listing date for stocks listed within the downloaded history (recent IPOs), else None.

    Uses the exchange's own listing date when it has one, otherwise the first trading day Yahoo has.
    """
    window_start = (today - timedelta(days=HISTORY_DAYS - 30)).isoformat()
    if exchange_listing:
        return exchange_listing if exchange_listing >= window_start else None
    first = pd.Timestamp(df.index[0]).strftime("%Y-%m-%d")
    return first if first >= window_start else None


def adr_pct(highs: list[float], lows: list[float], length: int = 14) -> float | None:
    """The indicator's ADR %: average of high ÷ low over the last `length` completed days, minus 1.

    Like the Pine table (adrPctCalc()[1]), today's bar is left out.
    """
    days = [(h, l) for h, l in zip(highs[-length - 1 : -1], lows[-length - 1 : -1]) if math.isfinite(h) and math.isfinite(l) and l > 0]
    if len(days) < length:
        return None
    return (sum(h / l for h, l in days) / length - 1) * 100


def rsi(closes: list[float], length: int = 14) -> float | None:
    """Same as Pine's ta.rsi: Wilder's smoothing, seeded with the simple average of the first `length` changes."""
    values = [c for c in closes if math.isfinite(c)]
    if len(values) <= length:
        return None
    changes = [b - a for a, b in zip(values, values[1:])]
    up = sum(max(c, 0) for c in changes[:length]) / length
    down = sum(max(-c, 0) for c in changes[:length]) / length
    for c in changes[length:]:
        up = (up * (length - 1) + max(c, 0)) / length
        down = (down * (length - 1) + max(-c, 0)) / length
    if down == 0:
        return 100.0
    if up == 0:
        return 0.0
    return 100 - 100 / (1 + up / down)


CHANNEL_LENGTH = 128


def channel(closes: list[float], length: int = CHANNEL_LENGTH) -> tuple[float, float, float] | None:
    """The indicator's deviation channel, fitted on the latest `length` closes (as Pine draws it on the last bar).

    Returns (line value on the latest bar, slope per bar going back, standard deviation). The channel's lines
    sit at ±1 and ±2 deviations around the line, giving zones 1 (top) to 4 (bottom).
    """
    if len(closes) < length or not all(math.isfinite(c) for c in closes[-length:]):
        return None
    n = float(length)
    ys = closes[-length:][::-1]  # x = 1 is the latest close, as in the Pine code
    sum_x = n * (n + 1) / 2
    sum_x2 = n * (n + 1) * (2 * n + 1) / 6
    sum_y = sum(ys)
    sum_xy = sum(y * (i + 1) for i, y in enumerate(ys))
    slope = (n * sum_xy - sum_x * sum_y) / (n * sum_x2 - sum_x * sum_x)
    latest = sum_y / n - slope * sum_x / n + slope
    resid = sum((y - (latest + slope * i)) ** 2 for i, y in enumerate(ys))
    return latest, slope, math.sqrt(resid / (n - 1))


def channel_position(fit: tuple[float, float, float] | None, closes: list[float], index: int) -> float | None:
    """Where a bar's close sits in the channel, in deviations from the middle line (−1.5 = in zone 4)."""
    back = len(closes) - 1 - index
    if fit is None or back >= CHANNEL_LENGTH or not math.isfinite(closes[index]):
        return None
    latest, slope, sd = fit
    if sd <= 0:
        return None
    return (closes[index] - (latest + slope * back)) / sd


def from_high52(highs: list[float], close: float, length: int = 252) -> float | None:
    """The indicator's "% from 52-week high": latest close against the highest high of the last 252 sessions,
    today included (all of them when there are fewer). −10 means 10% below the high."""
    window = [h for h in highs[-length:] if math.isfinite(h)]
    if not window or not math.isfinite(close):
        return None
    high = max(window)
    return (close - high) / high * 100 if high > 0 else None


def channel_zone(dev: float | None) -> str | None:
    """Zone name for a channel position, as on the website's filter."""
    if dev is None:
        return None
    if dev < -2:
        return "<4"
    if dev < -1:
        return "4"
    if dev < 0:
        return "3"
    return "upper"


def rounded(value: float | None, places: int = 2) -> float | None:
    return round(value, places) if value is not None and math.isfinite(value) else None


def scan_symbol(
    exchange: str, symbol: str, name: str, listed: str | None, df: pd.DataFrame, since: str, run_at: str, today
) -> list[dict]:
    opens = [to_float(v) for v in df["Open"]]
    highs = [to_float(v) for v in df["High"]]
    lows = [to_float(v) for v in df["Low"]]
    closes = [to_float(v) for v in df["Close"]]
    volumes = [to_float(v) for v in df["Volume"]]
    dates = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index]

    order = ema_order(closes)
    last_close = closes[-1]
    listed_on = listing_date(df, listed, today)
    adr = rounded(adr_pct(highs, lows))
    rsi_now = rounded(rsi(closes))
    # 70+: RSI (14) first closes above 70 on the latest day (the chart's Momentum mark).
    rsi_raw, rsi_prev = rsi(closes), rsi(closes[:-1])
    rsi70 = bool(rsi_raw is not None and rsi_raw > 70 and not (rsi_prev is not None and rsi_prev > 70))
    fit = channel(closes)
    high52 = rounded(from_high52(highs, last_close))
    rows = []
    for s in find_signals(opens, highs, closes, volumes):
        date = dates[s.index]
        if date < since:
            continue
        rows.append(
            {
                "exchange": exchange,
                "symbol": symbol,
                "name": name,
                "signal_type": s.kind,
                "signal_date": date,
                "green_dot_date": dates[s.dot_index] if s.kind == "breakout" else None,
                "dot_shade": s.shade,
                "ema_order": order,
                "close": round(last_close, 2) if math.isfinite(last_close) else None,
                "rvol": round(s.rvol, 2) if s.rvol is not None and math.isfinite(s.rvol) else None,
                # Close on the green dot day, for the move since then (Δ on the website).
                "dot_close": rounded(closes[s.dot_index]),
                "adr_pct": adr,
                "rsi": rsi_now,
                "rsi70": rsi70,
                # Signal day's close in the deviation channel: −1 to −2 is zone 4, 0 to −1 zone 3.
                "channel_dev": rounded(channel_position(fit, closes, s.index), 3),
                "from_high52": high52,
                "listed_on": listed_on,
                "scanned_at": run_at,
            }
        )
    return rows


NEWER_COLUMNS = ("dot_close", "adr_pct", "rsi", "channel_dev", "from_high52", "rsi70")
# Below this share of stocks downloaded, the run says so on its summary page. Yahoo has no data for
# some thinly traded BSE scrips, so BSE's normal coverage is lower.
COVERAGE_WARN = {"NSE": 0.95, "BSE": 0.85}


def in_list(symbols) -> str:
    """A PostgREST in.(...) list, each symbol quoted (symbols can hold & - . and other characters)."""
    items = ",".join('"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"' for s in symbols)
    return quote(f"({items})", safe="(),")


def stored_symbols(exchange: str) -> set[str]:
    """Every symbol that has rows for this exchange now."""
    found: set[str] = set()
    for start in range(0, 1_000_000, 1000):
        page = sb(
            "GET",
            f"signals?exchange=eq.{exchange}&select=symbol&order=symbol",
            headers={"Range": f"{start}-{start + 999}"},
        ).json()
        found.update(r["symbol"] for r in page)
        if len(page) < 1000:
            break
    return found


def weekly(df: pd.DataFrame) -> pd.DataFrame:
    """Daily candles as weekly ones (Monday to Friday), each dated by its last trading day. The current
    week is a provisional candle until Friday's close."""
    week = pd.DatetimeIndex(df.index).to_period("W-FRI")
    g = df.groupby(week)
    out = g.agg({"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"})
    out.index = pd.DatetimeIndex(g.apply(lambda x: x.index[-1]).to_numpy())
    return out.dropna(subset=["Open", "High", "Low", "Close"])


def save_rows(rows: list[dict], table: str = "signals") -> list[dict]:
    """Upserts the rows. If the database lacks some of the newer columns, saves without them and says so.

    Returns the rows as saved (without any missing columns).
    """
    missing: set[str] = set()
    for start in range(0, len(rows), 500):
        for _ in range(len(NEWER_COLUMNS) + 1):
            chunk = [{k: v for k, v in r.items() if k not in missing} for r in rows[start : start + 500]]
            try:
                sb("POST", table, json=chunk, headers={"Prefer": "resolution=merge-duplicates,return=minimal"})
                break
            except RuntimeError as e:
                # PostgREST names one missing column per error; drop it and try again.
                found = {col for col in NEWER_COLUMNS if col in str(e) and col not in missing}
                if not found:
                    raise
                missing |= found
        else:
            raise RuntimeError("Couldn't save signals after dropping the missing columns.")
    if missing:
        annotate("warning", f"Run supabase/signal-metrics.sql: column {', '.join(sorted(missing))} is missing; saved without it.")
    return [{k: v for k, v in r.items() if k not in missing} for r in rows]


def already_confirmed(exchange: str, latest_bar: str) -> bool:
    """True when the feed was already confirmed after the close of the latest candle's day."""
    try:
        rows = sb("GET", f"feed_meta?exchange=eq.{exchange}&select=updated_at,status").json()
        meta = rows[0]
        updated = datetime.fromisoformat(meta["updated_at"].replace("Z", "+00:00")).astimezone(IST)
    except (IndexError, KeyError, TypeError, ValueError, RuntimeError):
        return False
    return meta.get("status") == "confirmed" and updated.strftime("%Y-%m-%d %H:%M") >= f"{latest_bar} 15:35"


def load_themes() -> list[dict]:
    """Theme baskets from Admin → Themes; none if the table isn't set up yet."""
    try:
        r = requests.get(
            f"{SUPABASE_URL}/rest/v1/themes?select=id,name,symbols,position&order=position,name",
            headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
            timeout=30,
        )
        if r.status_code >= 400:
            log(f"Themes not loaded ({r.status_code}); run supabase/themes.sql to set them up.")
            return []
        return [t for t in r.json() if t.get("symbols")]
    except Exception as e:  # noqa: BLE001
        log(f"Themes not loaded: {e}")
        return []


def theme_stock(sym: str, name: str, df: pd.DataFrame) -> theme_math.StockData:
    closes = [to_float(v) for v in df["Close"]]
    highs = [to_float(v) for v in df["High"]]
    return theme_math.StockData(
        symbol=sym,
        name=name,
        dates=[pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index],
        closes=closes,
        highs=highs,
        volumes=[to_float(v) for v in df["Volume"]],
        ema_order=ema_order(closes),
        rsi=rounded(rsi(closes), 1),
        adr=adr_pct(highs, [to_float(v) for v in df["Low"]]),
        lows=[to_float(v) for v in df["Low"]],
    )


def write_themes(themes: list[dict], data: dict, rows: list[dict], as_of: str, status: str, breadth: dict | None = None, market: health.Health | None = None) -> None:
    """Works out and stores the Themes tab readings. A failure here never fails the scan."""
    for r in rows:
        d = data.get(r["symbol"])
        if d:
            (d.dot_dates if r["signal_type"] == "green_dot" else d.breakout_dates).append(r["signal_date"])
    nifty = download(["^NSEI"], "").get("^NSEI")
    if nifty is None:
        annotate("warning", "Themes: couldn't download Nifty 50; theme readings not updated.")
        return
    # Market mood inputs: India VIX and a gold ETF (Nippon Gold BeES). Optional; the mood uses what it gets.
    extra = download(["^INDIAVIX", "GOLDBEES.NS"], "", min_candles=60)
    closes_of = lambda df: [to_float(v) for v in df["Close"]] if df is not None else None  # noqa: E731
    feed = theme_math.build_feed(
        themes,
        data,
        [to_float(v) for v in nifty["Close"]],
        datetime.now(timezone.utc).isoformat(),
        as_of,
        status,
        breadth,
        closes_of(extra.get("^INDIAVIX")),
        closes_of(extra.get("GOLDBEES.NS")),
    )
    try:
        well = market.result() if market else None
        if well:
            feed["market"]["health"] = well
            annotate("notice", f"Market health: {well['verdict']} ({well['good']} of {len(well['checks'])}). {well['days'][-1]}: {well['hi'][-1]} highs / {well['lo'][-1]} lows, "
                     f"{well['up'][-1]} up / {well['dn'][-1]} down, 4%+ {well['up4'][-1]} / {well['dn4'][-1]}, {well['a50'][-1]}% above the 50 EMA, stages {well['stages'][-1] if well['stages'] else '-'}.")
    except Exception as e:  # noqa: BLE001
        annotate("warning", f"Market health: not updated ({type(e).__name__}: {str(e)[:200]}).")
    mood = (feed.get("market") or {}).get("mood")
    if mood:
        annotate(
            "notice",
            f"Market mood {mood['score']} ({mood['zone']}): "
            + ", ".join(f"{k} {v['score']}" for k, v in mood["factors"].items()),
        )
    if not feed["themes"]:
        annotate("warning", "Themes: no theme had any stock data; readings not updated.")
        return
    upsert = {"Prefer": "resolution=merge-duplicates,return=minimal"}
    sb("POST", "theme_feed", json={"exchange": "NSE", "updated_at": feed["updatedAt"], "data": feed}, headers=upsert)
    sb("POST", "theme_history", json={"day": as_of, "exchange": "NSE", "data": theme_math.history_entry(feed)}, headers=upsert)
    if status == "confirmed":
        try:
            write_lab(feed, themes, data, nifty)
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"Lab: not updated ({type(e).__name__}: {str(e)[:200]}). Run supabase/lab.sql if you haven't.")
    rising = sorted(feed["themes"], key=lambda t: -((t["score"] - t["scoreW"]) if t["scoreW"] is not None else -999))[:3]
    missing = sorted({s for t in feed["themes"] for s in t["missing"]})
    annotate(
        "notice",
        f"Themes: {len(feed['themes'])} themes. Strongest: {', '.join(t['name'] for t in feed['themes'][:3])}. "
        f"Rising fastest: {', '.join(f'{t['name']} ({t['score'] - (t['scoreW'] or 0):+d})' for t in rising)}."
        + (f" Not found on NSE: {', '.join(missing)}." if missing else ""),
    )


def write_lab(feed: dict, themes: list[dict], data: dict, nifty: pd.DataFrame) -> None:
    """The Lab (Admin → Lab): records today's Themes-tab picks and fills in how earlier picks did."""
    r = sb_get("lab_picks?select=day&kind=eq.theme&lens=eq.baseline")
    if r is None:
        annotate("notice", "Lab: table not set up yet; run supabase/lab.sql to start the forward test.")
        return
    known = {row["day"] for row in r}
    picks = lab.picks_for(feed)
    if not known:
        # First run: rebuild what theme_history allows for past days.
        hist = sb_get("theme_history?select=data&exchange=eq.NSE&order=day") or []
        baskets = {t["id"]: list(t["symbols"]) for t in themes}
        picks += lab.backfill_picks([h["data"] for h in hist], baskets, {feed["asOf"]})
    ignore = {"Prefer": "resolution=ignore-duplicates,return=minimal"}
    for start in range(0, len(picks), 500):
        sb("POST", "lab_picks?on_conflict=day,kind,lens,key", json=[{**p, "key": str(p["key"])} for p in picks[start : start + 500]], headers=ignore)

    n_dates = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in nifty.index]
    n_closes = [to_float(v) for v in nifty["Close"]]
    open_rows = sb_get("lab_picks?select=*&done=eq.false") or []
    updated = []
    for row in open_rows:
        out = lab.outcomes(row, data, (n_dates, n_closes))
        # Give up on rows that can never complete (a stock delisted, or missing from today's data).
        if not out["done"] and row["day"] in n_dates and len(n_dates) - n_dates.index(row["day"]) > 40:
            out["done"] = True
        updated.append({**row, **out})
    merge = {"Prefer": "resolution=merge-duplicates,return=minimal"}
    for start in range(0, len(updated), 500):
        sb("POST", "lab_picks?on_conflict=id", json=updated[start : start + 500], headers=merge)
    annotate("notice", f"Lab: {len(picks)} picks recorded, {len(updated)} open picks updated.")


def sb_get(path: str) -> list[dict] | None:
    """All rows (page by page), or None if the table isn't there (or can't be read)."""
    rows: list[dict] = []
    while True:
        r = requests.get(
            f"{SUPABASE_URL}/rest/v1/{path}",
            headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}", "Range": f"{len(rows)}-{len(rows) + 999}"},
            timeout=60,
        )
        if r.status_code >= 400:
            return None if not rows else rows
        page = r.json()
        rows += page
        if len(page) < 1000:
            return rows


# Indexes members can compare LuxRS against on the chart (lib/rs.ts CHART_RS_BENCHMARKS): their closes
# are stored with the chart candles. The RS screener keeps using the admin's benchmark.
CHART_INDEXES = ["^CRSLDX", "^NSEI", "^CNX100", "^CNX200", "^NSMIDCP", "NIFTY_MIDCAP_100.NS", "^NSEBANK", "^BSESN"]


def chart_indexes(skip: str | None) -> list[tuple[str, pd.Series]]:
    """Daily closes of the chart's other indexes (the scan's own benchmark is stored already)."""
    want = [s for s in CHART_INDEXES if s != skip]
    got = download(want, "", min_candles=60)
    missing = [s for s in want if s not in got]
    if missing:
        log(f"Chart indexes not downloaded: {' '.join(missing)}")
    return [(s, got[s]["Close"]) for s in want if s in got]


def rs_benchmark() -> tuple[dict, pd.Series | None]:
    """The admin's RS benchmark and its daily closes; falls back to Nifty 500 if it can't be downloaded."""
    chosen = DEFAULT_RS_BENCHMARK
    try:
        rows = sb("GET", "settings?key=eq.rs_benchmark&select=value").json()
        value = rows[0]["value"] if rows else None
        if isinstance(value, dict) and value.get("symbol"):
            chosen = {"symbol": str(value["symbol"]), "name": str(value.get("name") or value["symbol"])}
    except Exception as e:  # noqa: BLE001
        log(f"RS benchmark setting not read ({e}); using Nifty 500.")
    for pick in (chosen, DEFAULT_RS_BENCHMARK):
        df = download([pick["symbol"]], "").get(pick["symbol"])
        if df is not None:
            if pick is not chosen:
                annotate("warning", f"RS: couldn't download {chosen['symbol']}; using {pick['name']} instead.")
            return pick, df["Close"]
    annotate("warning", "RS: couldn't download a benchmark; RS readings not updated.")
    return chosen, None


RT_TIGHT_COLUMNS = ("tight", "nr7", "squeeze", "dry_up", "pocket_pivot", "spread3", "range_ratio", "vol_ratio")


def rt_for(exchange: str, sym: str, name: str, df: pd.DataFrame, run_at: str, timeframe: str = "D") -> list[dict]:
    """RT tab rows for one stock's candles (daily or weekly)."""
    o, h, l, c, v = ([to_float(x) for x in df[k]] for k in ("Open", "High", "Low", "Close", "Volume"))
    dates = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index]
    return [
        {"exchange": exchange, "symbol": sym, "name": name, "scanned_at": run_at, **r}
        for r in retest.retests(dates, o, h, l, c, v, find_signals(o, h, c, v), timeframe)
    ]


def write_retests(table: str, exchange: str, rows: list[dict], scanned: set[str], universe: set[str], run_at: str) -> None:
    """Stores the RT rows, then clears rows this run didn't produce (as for signals)."""
    upsert = {"Prefer": "resolution=merge-duplicates,return=minimal"}
    try:
        for start in range(0, len(rows), 500):
            sb("POST", table, json=rows[start : start + 500], headers=upsert)
    except RuntimeError as e:
        # Tightness columns not added yet (supabase/retest-tight.sql): save without them.
        missing = [c for c in (*RT_TIGHT_COLUMNS, "adr_pct") if c in str(e)]
        if not missing:
            raise
        drop = set(RT_TIGHT_COLUMNS) | {"adr_pct"}
        annotate("warning", f"Run supabase/retest-tight.sql and supabase/adr-columns.sql: {table} lacks newer columns; saved without them.")
        rows = [{k: v for k, v in r.items() if k not in drop} for r in rows]
        for start in range(0, len(rows), 500):
            sb("POST", table, json=rows[start : start + 500], headers=upsert)
    stored: set[str] = set()
    offset = 0
    while True:
        page = sb("GET", f"{table}?exchange=eq.{exchange}&select=symbol&order=symbol&offset={offset}&limit=1000").json()
        stored |= {r["symbol"] for r in page}
        if len(page) < 1000:
            break
        offset += 1000
    stale = quote(f'(scanned_at.lt."{run_at}",scanned_at.is.null)', safe="(),.")
    targets = sorted(scanned | (stored - universe))
    for start in range(0, len(targets), 150):
        sb("DELETE", f"{table}?exchange=eq.{exchange}&symbol=in.{in_list(targets[start : start + 150])}&or={stale}")
    if table == "retests":
        bounced = sum(r["status"] == "bounced" for r in rows)
        inside = sum(r["inside_count"] > 0 for r in rows)
        tight = sum((r.get("tight") or 0) >= 60 for r in rows)
        annotate("notice", f"{exchange} RT: {len(rows)} retests ({len(rows) - bounced} retesting, {bounced} bounced, {inside} inside the breakout candle, {tight} tight 60+).")


def weekly_symbols(exchange: str, tables: tuple[str, ...]) -> set[str]:
    """Every symbol on these tables for one exchange (empty if a table can't be read)."""
    out: set[str] = set()
    for table in tables:
        offset = 0
        try:
            while True:
                page = sb("GET", f"{table}?exchange=eq.{exchange}&select=symbol&order=symbol&offset={offset}&limit=1000").json()
                out |= {r["symbol"] for r in page}
                if len(page) < 1000:
                    break
                offset += 1000
        except Exception as e:  # noqa: BLE001
            log(f"{table}: symbols not read ({e})")
    return out


def write_weekly(exchange: str, rows: list[dict], scanned: set[str], universe: set[str], run_at: str, since: str) -> None:
    """Stores the weekly Green Dots and GD Breakouts, then clears rows this run didn't produce (as for daily)."""
    save_rows(rows, "signals_weekly")
    gone = set()
    offset = 0
    while True:
        page = sb("GET", f"signals_weekly?exchange=eq.{exchange}&select=symbol&order=symbol&offset={offset}&limit=1000").json()
        gone |= {r["symbol"] for r in page}
        if len(page) < 1000:
            break
        offset += 1000
    gone -= universe
    stale = quote(f'(scanned_at.lt."{run_at}",scanned_at.is.null)', safe="(),.")
    targets = sorted(scanned | gone)
    for start in range(0, len(targets), 150):
        sb("DELETE", f"signals_weekly?exchange=eq.{exchange}&symbol=in.{in_list(targets[start : start + 150])}&or={stale}")
    sb("DELETE", f"signals_weekly?exchange=eq.{exchange}&signal_date=lt.{since}")
    dots = sum(r["signal_type"] == "green_dot" for r in rows)
    annotate("notice", f"{exchange} weekly: {dots} green dots, {len(rows) - dots} breakouts since {since}")


def write_rs(
    exchange: str, rows: list[dict], scanned: set[str], universe: set[str], bench: dict, as_of: str, status: str, table: str = "rs_daily"
) -> None:
    """Stores the RS tab readings (rs_daily, or rs_weekly for weekly candles). A failure here never fails the scan."""
    upsert = {"Prefer": "resolution=merge-duplicates,return=minimal"}
    try:
        for start in range(0, len(rows), 1000):
            sb("POST", table, json=rows[start : start + 1000], headers=upsert)
    except RuntimeError as e:
        # A column whose SQL hasn't been run yet: save the rest.
        files = {"dv_": "dvrs-screener", "rs_days": "rs-days", "adr_pct": "adr-columns"}
        lacks = next((c for c in files if c in str(e)), None)
        if not lacks:
            raise
        annotate("warning", f"Run supabase/{files[lacks]}.sql: {table} lacks {lacks}; saved without it.")
        rows = [{k: v for k, v in r.items() if not k.startswith(lacks)} for r in rows]
        for start in range(0, len(rows), 1000):
            sb("POST", table, json=rows[start : start + 1000], headers=upsert)
    days = sorted({r["day"] for r in rows})
    if days:
        cutoff = days[-luxrs.RS_DAYS] if len(days) >= luxrs.RS_DAYS else days[0]
        sb("DELETE", f"{table}?exchange=eq.{exchange}&day=lt.{cutoff}")
    # Stocks no longer listed go; a stock whose download failed keeps its previous rows.
    stored = set()
    offset = 0
    while True:
        page = sb("GET", f"{table}?exchange=eq.{exchange}&select=symbol&order=symbol&offset={offset}&limit=1000").json()
        stored |= {r["symbol"] for r in page}
        if len(page) < 1000:
            break
        offset += 1000
    gone = sorted(stored - universe)
    for start in range(0, len(gone), 150):
        sb("DELETE", f"{table}?exchange=eq.{exchange}&symbol=in.{in_list(gone[start : start + 150])}")
    if table != "rs_daily":
        week = [r for r in rows if r["day"] == days[-1]] if days else []
        annotate("notice", f"RS weekly ({bench['name']}): {len(rows)} rows. Latest week: {sum(r['rs_nh'] for r in week)} RS new highs, "
                 f"{sum(r['bg_started'] for r in week)} backgrounds started.")
        return
    sb(
        "POST",
        "rs_meta",
        json={
            "exchange": exchange,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "status": status,
            "benchmark": bench["symbol"],
            "benchmark_name": bench["name"],
            "as_of": as_of,
        },
        headers=upsert,
    )
    today = [r for r in rows if r["day"] == as_of]
    annotate(
        "notice",
        f"RS ({bench['name']}): {len(scanned)} stocks, {len(rows)} rows. Today: "
        f"{sum(r['rs_nh'] for r in today)} RS new highs, {sum(r['rs_before'] for r in today)} before price, "
        f"{sum(r['bg_started'] for r in today)} backgrounds started, {sum(r['strong_bull'] for r in today)} strong bullish. "
        f"DVRS: {sum(bool(r.get('dv_green')) for r in today)} green, {sum(bool(r.get('dv_started')) for r in today)} just turned green.",
    )


def fno_symbols() -> set[str] | None:
    """Stock symbols in NSE's F&O list (index rows such as NIFTY are left out), or None if unavailable."""
    for url in FNO_LIST_URLS:
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
            r.raise_for_status()
            symbols = set()
            for line in r.text.splitlines():
                cells = [c.strip() for c in line.split(",")]
                if len(cells) < 2 or not cells[1] or cells[1].upper() == "SYMBOL":
                    continue
                symbols.add(cells[1].upper())
            if symbols:
                return symbols
        except Exception as e:  # noqa: BLE001
            log(f"F&O list from {url} failed: {e}")
    return None


def write_fno(universe: set[str]) -> None:
    """Replaces the stored F&O list. A failure here never fails the scan."""
    symbols = fno_symbols()
    if symbols is None:
        annotate("warning", "FnO: couldn't download NSE's F&O list; keeping the stored list.")
        return
    stocks = sorted(symbols & universe)  # drops index rows (NIFTY, BANKNIFTY, …)
    if len(stocks) < FNO_MIN:
        annotate("warning", f"FnO: only {len(stocks)} F&O stocks found; keeping the stored list.")
        return
    now = datetime.now(timezone.utc).isoformat()
    sb("POST", "fno_stocks", json=[{"symbol": s, "updated_at": now} for s in stocks], headers={"Prefer": "resolution=merge-duplicates,return=minimal"})
    sb("DELETE", f"fno_stocks?updated_at=lt.{quote(now, safe='')}")
    annotate("notice", f"FnO: {len(stocks)} F&O stocks.")


BACKTEST_KEEP = 500  # latest trades kept per setup and entry style for the trade list


def write_backtest(trades: list[dict], events: Counter, run_at: str, index: pd.Series | None = None) -> None:
    """Totals per setup and entry style, and the latest trades (Admin → Lab → Backtest)."""
    if not trades:
        annotate("warning", "Backtest: no trades found; keeping the stored results.")
        return
    # The market over the same days (the RS tab's index, Nifty 500 by default); without it, as before.
    if index is not None and len(index):
        backtest.add_market(trades, [pd.Timestamp(d).strftime("%Y-%m-%d") for d in index.index], list(index))
    last_day = max(t["exit_date"] for t in trades)
    keep: list[dict] = []
    runs: list[dict] = []
    for setup in backtest.SETUPS:
        for kind in backtest.ENTRIES:
            rows = [t for t in trades if t["setup"] == setup and t["entry_kind"] == kind]
            stats = backtest.summary(rows, last_day)
            runs.append({"setup": setup, "entry_kind": kind, "run_at": run_at, "breakouts": events.get(setup, 0), "stats": stats})
            keep.extend({**{k: v for k, v in t.items() if k != "market"}, "run_at": run_at} for t in sorted(rows, key=lambda t: t["entry_date"])[-BACKTEST_KEEP:])
        best = max((r for r in runs if r["setup"] == setup), key=lambda r: r["stats"].get("avg_ret") or -99)
        annotate("notice", f"Backtest {setup}: {events.get(setup, 0)} events; best entry {best['entry_kind']} ({best['stats'].get('trades', 0)} trades, average {best['stats'].get('avg_ret')}%).")
    sb("POST", "backtest_runs", json=runs, headers={"Prefer": "resolution=merge-duplicates,return=minimal"})
    for i in range(0, len(keep), 1000):
        sb("POST", "backtest_trades", json=keep[i : i + 1000], headers={"Prefer": "return=minimal"})
    sb("DELETE", f"backtest_trades?run_at=lt.{quote(run_at, safe='')}")


def write_surveillance() -> None:
    """ESM, ASM, GSM, insolvency and trade-to-trade per stock, for the chart's badge.
    A failure here never fails the scan."""

    def fetch(url: str) -> str | None:
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
        except requests.RequestException as e:
            log(f"Surveillance file {url} failed: {e}")
            return None
        return r.text if r.status_code == 200 else None

    got = surveillance.latest(fetch, (datetime.now(timezone.utc) + timedelta(hours=5, minutes=30)).date())
    if not got or len(got[1]) < 100:
        annotate("warning", "Surveillance: couldn't read NSE's indicator file; keeping the stored flags.")
        return
    day, found = got
    now = datetime.now(timezone.utc).isoformat()
    rows = [{"symbol": s, "flags": f, "as_of": day.isoformat(), "updated_at": now} for s, f in sorted(found.items())]
    for i in range(0, len(rows), 1000):
        sb("POST", "surveillance", json=rows[i : i + 1000], headers={"Prefer": "resolution=merge-duplicates,return=minimal"})
    sb("DELETE", f"surveillance?updated_at=lt.{quote(now, safe='')}")
    annotate("notice", f"Surveillance: {len(rows)} stocks flagged (NSE file of {day}).")


def write_price_bands(universe: set[str]) -> None:
    """Each stock's circuit band (%) for the chart's chip; F&O and "No Band" stocks are left out.
    A failure here never fails the scan."""
    import csv
    import io

    bands: dict[str, float] = {}
    for url in PRICE_BAND_URLS:
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
            r.raise_for_status()
            for row in csv.DictReader(io.StringIO(r.text)):
                sym = (row.get("Symbol") or "").strip().upper()
                try:
                    band = float((row.get("Band") or "").strip())
                except ValueError:
                    continue  # "No Band"
                # A stock can be listed in more than one series; the EQ row wins.
                if sym and (sym not in bands or (row.get("Series") or "").strip() == "EQ"):
                    bands[sym] = band
            if bands:
                break
        except Exception as e:  # noqa: BLE001
            log(f"Price bands from {url} failed: {e}")
    if not bands:
        annotate("warning", "Circuit: couldn't download NSE's price bands; keeping the stored ones.")
        return
    fno = fno_symbols() or set()
    rows = [{"symbol": s, "band": b} for s, b in sorted(bands.items()) if s in universe and s not in fno]
    if len(rows) < 500:
        annotate("warning", f"Circuit: only {len(rows)} price bands found; keeping the stored ones.")
        return
    now = datetime.now(timezone.utc).isoformat()
    for i in range(0, len(rows), 1000):
        sb("POST", "price_bands", json=[{**r, "updated_at": now} for r in rows[i : i + 1000]], headers={"Prefer": "resolution=merge-duplicates,return=minimal"})
    sb("DELETE", f"price_bands?updated_at=lt.{quote(now, safe='')}")
    annotate("notice", f"Circuit: {len(rows)} price bands.")


def main() -> int:
    exchange = (sys.argv[1] if len(sys.argv) > 1 else "NSE").upper()
    if exchange not in YAHOO_SUFFIX:
        annotate("error", f"Unknown exchange {exchange}; use NSE or BSE.")
        return 1
    if not SUPABASE_URL or not SUPABASE_KEY:
        annotate("error", "Missing SUPABASE_URL or SUPABASE_SERVICE_KEY secret.")
        return 1

    now = datetime.now(IST)
    days = lookback_days()
    since = (now.date() - timedelta(days=days)).isoformat()
    log(f"Lookback {days} days (signals since {since})")

    universe = nse_universe() if exchange == "NSE" else bse_universe()
    names = {s: n for s, n, _ in universe}
    listed = {s: d for s, _, d in universe}
    symbols = list(names)
    run_at = datetime.now(timezone.utc).isoformat()
    log(f"{len(symbols)} {exchange} stocks to scan")

    # Themes tab (NSE only): keep the candles of every stock in a theme basket.
    themes = load_themes() if exchange == "NSE" else []
    theme_symbols = {s for t in themes for s in t["symbols"]}
    theme_data: dict[str, theme_math.StockData] = {}
    # Market weather: how many NSE stocks close above their 50 / 200-day EMAs.
    breadth = {"total": 0, "above50": 0, "above200": 0, "adv": 0, "dec": 0, "upVol": 0.0, "downVol": 0.0, "highs52": 0, "lows52": 0}

    # Market health card (Themes tab): the whole market's highs, moves and stages, session by session.
    market = health.Health()

    # RS tab: LuxRS readings for every stock, against the admin's benchmark.
    rs_bench, rs_closes = rs_benchmark() if exchange in RS_EXCHANGES else (None, None)
    rs_rows: list[dict] = []
    # Weekly timeframe: the same signals and RS on weekly candles, kept for a year.
    weekly_since = (now.date() - timedelta(days=max(days, WEEKLY_LOOKBACK_DAYS))).isoformat()
    weekly_rows: list[dict] = []
    # Weekly candles barely move during a day: the weekly signals, weekly RT and weekly RS are worked
    # out after the close (and on runs started by hand), not in the intraday runs. Saves GitHub minutes.
    scheduled = os.environ.get("GITHUB_EVENT_NAME") == "schedule" or os.environ.get("SCHEDULED_RUN") == "true"
    do_weekly = not scheduled or now.weekday() >= 5 or now.time() >= datetime.strptime("15:35", "%H:%M").time()
    if not do_weekly:
        log("Weekly signals, RT and RS: after the close only (this is an intraday run)")
    # RT tab: breakouts back at the 10 / 20 EMA, daily and weekly.
    rt_rows: list[dict] = []
    rt_weekly_rows: list[dict] = []
    # GD Breakout backtest (Admin → Lab): the Friday evening NSE scan, or any run with BACKTEST=1.
    do_backtest = exchange == "NSE" and (
        os.environ.get("BACKTEST") == "1" or (now.weekday() == 4 and now.time() >= datetime.strptime("19:00", "%H:%M").time())
    )
    bt_trades: list[dict] = []
    bt_events: Counter = Counter()
    rs_weekly_rows: list[dict] = []
    rs_bench_weekly = weekly(pd.DataFrame({"Open": rs_closes, "High": rs_closes, "Low": rs_closes, "Close": rs_closes, "Volume": 0}))["Close"] if rs_closes is not None else None

    # Stored candles from earlier scans: only the last month is downloaded for those (see price_cache.py).
    # A full download of the reference index sets the first day of the window, same as a full download.
    cache, built = price_cache.load(exchange, now.date())
    reference = download(["^NSEI"], "")
    ref = reference.get("^NSEI")
    window_start = ref.index[0] if ref is not None and len(ref) else None
    if window_start is None:
        cache, built = {}, None
    cache_stats = {"recent": 0, "full": 0, "nse": 0, "today": 0}
    # NSE: every past day from NSE's own end-of-day files (official prices, SME included; see
    # nse_prices.py). Yahoo only adds today's candle until NSE publishes the day's file (about 7 pm),
    # and covers any stock missing from NSE's files. NSE_PRICES=0 goes back to Yahoo for everything.
    nse_hist = None
    if exchange == "NSE" and window_start is not None and os.environ.get("NSE_PRICES", "1") != "0":
        try:
            nse_hist = nse_prices.history(pd.Timestamp(window_start).date(), now.date(), log=log)
            log(f"NSE prices: {len(nse_hist)} symbols from NSE's daily files")
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"NSE price files unavailable ({type(e).__name__}: {str(e)[:150]}); using Yahoo for this run.")
            nse_hist = None

    rows: list[dict] = []
    latest_bar = ""
    scanned: set[str] = set()
    # Chart page: the exact candles each stock was scanned on (see charts.py).
    chart_data: dict[str, pd.DataFrame] = {}
    for start in range(0, len(symbols), BATCH):
        batch = symbols[start : start + BATCH]
        if nse_hist is not None:
            data = nse_batch(batch, nse_hist, now.date(), cache, window_start, cache_stats)
        else:
            data = download_with_cache(batch, YAHOO_SUFFIX[exchange], cache, window_start, now.date(), cache_stats)
        for sym, df in data.items():
            try:
                rows.extend(scan_symbol(exchange, sym, names[sym], listed[sym], df, since, run_at, now.date()))
                scanned.add(sym)
                chart_data[sym] = df
                if sym in theme_symbols:
                    theme_data[sym] = theme_stock(sym, names[sym], df)
                if themes:
                    try:
                        market.add(df)
                    except Exception as e:  # noqa: BLE001
                        log(f"{sym} health: {e}")
                    closes = [to_float(v) for v in df["Close"]]
                    e50, e200 = theme_math.ema(closes, 50), theme_math.ema(closes, 200)
                    if e50 is not None:
                        breadth["total"] += 1
                        breadth["above50"] += closes[-1] > e50
                        breadth["above200"] += e200 is not None and closes[-1] > e200
                        # Market mood: advances / declines (with volume) over the last 5 sessions, so one
                        # red or green day doesn't swing it, and 52-week highs / lows.
                        vols = [to_float(v) for v in df["Volume"].iloc[-6:]]
                        for k in range(1, min(6, len(closes))):
                            now_c, prev_c = closes[-k], closes[-k - 1]
                            if now_c != now_c or prev_c != prev_c:
                                continue
                            vol = vols[-k] if len(vols) >= k and vols[-k] == vols[-k] else 0.0
                            if now_c > prev_c:
                                breadth["adv"] += 1
                                breadth["upVol"] += vol
                            elif now_c < prev_c:
                                breadth["dec"] += 1
                                breadth["downVol"] += vol
                        year = df.iloc[-252:]
                        if len(year) >= 200:
                            breadth["highs52"] += to_float(year["High"].iloc[-1]) >= to_float(year["High"].max())
                            breadth["lows52"] += to_float(year["Low"].iloc[-1]) <= to_float(year["Low"].min())
                # The stock's ADR % (daily candles), shown on its RS and RT rows, daily and weekly alike.
                adr = rounded(adr_pct([to_float(v) for v in df["High"]], [to_float(v) for v in df["Low"]]))
                if rs_closes is not None:
                    for r in luxrs.luxrs(df, rs_closes) or []:
                        rs_rows.append({"exchange": exchange, "symbol": sym, "name": names[sym], "scanned_at": run_at, **r, "adr_pct": adr})
                try:
                    rt_rows.extend({**r, "adr_pct": adr} for r in rt_for(exchange, sym, names[sym], df, run_at))
                except Exception as e:  # noqa: BLE001
                    log(f"{sym} RT: {e}")
                if do_backtest:
                    try:
                        bo, bh, bl, bc, bv = ([to_float(x) for x in df[k]] for k in ("Open", "High", "Low", "Close", "Volume"))
                        bdates = [pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index]
                        sigs = find_signals(bo, bh, bc, bv)
                        bt_events.update(backtest.counts(bo, bh, bl, bc, sigs))
                        bt_trades.extend({"symbol": sym, **t} for t in backtest.trades(bdates, bo, bh, bl, bc, sigs))
                    except Exception as e:  # noqa: BLE001
                        log(f"{sym} backtest: {e}")
                try:
                    wk = weekly(df) if do_weekly else df.iloc[0:0]
                    if do_weekly and len(wk) >= MIN_CANDLES:
                        weekly_rows.extend(scan_symbol(exchange, sym, names[sym], listed[sym], wk, weekly_since, run_at, now.date()))
                        rt_weekly_rows.extend({**r, "adr_pct": adr} for r in rt_for(exchange, sym, names[sym], wk, run_at, "W"))
                        if rs_bench_weekly is not None:
                            for r in luxrs.luxrs(wk, rs_bench_weekly, year=52) or []:
                                rs_weekly_rows.append({"exchange": exchange, "symbol": sym, "name": names[sym], "scanned_at": run_at, **r, "adr_pct": adr})
                except Exception as e:  # noqa: BLE001
                    log(f"{sym} weekly: {e}")
                latest_bar = max(latest_bar, pd.Timestamp(df.index[-1]).strftime("%Y-%m-%d"))
            except Exception as e:  # noqa: BLE001
                log(f"{sym}: {e}")
        log(f"Scanned {min(start + BATCH, len(symbols))}/{len(symbols)} · {len(rows)} signals so far")
        time.sleep(1)

    # The exact candles this scan used, for the admin's screeners step right after it (screeners.py).
    try:
        # Plus Nifty 50 (LuxLead's market filter) and the RS benchmark, under names no stock has.
        extra: dict[str, pd.DataFrame] = {}
        if ref is not None:
            extra["^NSEI"] = ref
        if rs_closes is not None:
            extra["^RSBENCH"] = pd.DataFrame({"Close": rs_closes})
        screener_data.save(exchange, {**chart_data, **extra})
    except Exception as e:  # noqa: BLE001
        log(f"Screener candles not saved: {e}")
    # Keep the candles for the next scan (best effort; the scan never depends on it).
    if window_start is not None:
        try:
            price_cache.save(exchange, {s: cache[s] for s in scanned if s in cache}, built or now.date())
        except Exception as e:  # noqa: BLE001
            log(f"Price cache not saved: {e}")
    log(
        f"Prices: {cache_stats['nse']} from NSE's files ({cache_stats['today']} with today's candle from Yahoo), "
        f"{cache_stats['recent']} topped up from Yahoo with the last month, {cache_stats['full']} downloaded in full"
    )

    # Yahoo has no data for some thinly traded BSE scrips, so BSE needs a lower floor.
    if len(scanned) < len(symbols) * (0.5 if exchange == "NSE" else 0.3):
        annotate("error", f"Only {len(scanned)} of {len(symbols)} stocks downloaded; keeping the previous data.")
        return 1
    coverage = len(scanned) / max(len(symbols), 1)
    if coverage < COVERAGE_WARN[exchange]:
        annotate(
            "warning",
            f"{exchange}: only {coverage:.0%} of stocks downloaded ({len(scanned)} of {len(symbols)}); "
            "the rest keep their previous signals until the next run.",
        )

    # Market holiday: a scheduled weekday run finds no candle for today and nothing has changed since
    # the last confirmed close, so leave the data and its "updated" time alone.
    if (
        (os.environ.get("GITHUB_EVENT_NAME") == "schedule" or os.environ.get("SCHEDULED_RUN") == "true")
        and now.weekday() < 5
        and latest_bar
        and latest_bar < now.date().isoformat()
        and already_confirmed(exchange, latest_bar)
    ):
        annotate("notice", f"{exchange}: no candle for today yet (latest {latest_bar}; before the open or a market holiday); data already final, nothing written.")
        return 0

    # Write the new results first, then remove rows this run didn't produce (older signals, or
    # intraday signals that disappeared by the close). If a write fails, the previous data stays.
    rows = save_rows(rows)

    # Old rows go only for stocks this run actually scanned, plus stocks no longer listed. A stock
    # whose download failed keeps its previous signals rather than vanishing from the screener.
    gone = stored_symbols(exchange) - set(symbols)
    stale = quote(f'(scanned_at.lt."{run_at}",scanned_at.is.null)', safe="(),.")
    targets = sorted(scanned | gone)
    for start in range(0, len(targets), 150):
        batch = targets[start : start + 150]
        sb("DELETE", f"signals?exchange=eq.{exchange}&symbol=in.{in_list(batch)}&or={stale}")
    # Signals past the History window go for every stock, scanned or not.
    sb("DELETE", f"signals?exchange=eq.{exchange}&signal_date=lt.{since}")

    # Confirmed once today's candle has closed (after 15:30 IST); provisional during market hours.
    closed = latest_bar < now.date().isoformat() or now.time() >= datetime.strptime("15:35", "%H:%M").time()
    sb(
        "POST",
        "feed_meta",
        json={"exchange": exchange, "updated_at": datetime.now(timezone.utc).isoformat(), "status": "confirmed" if closed else "provisional"},
        headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
    )

    for table, rt in (("retests", rt_rows), ("retests_weekly", rt_weekly_rows)) if do_weekly else (("retests", rt_rows),):
        try:
            write_retests(table, exchange, rt, scanned, set(symbols), run_at)
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"RT ({table}) not updated ({type(e).__name__}: {str(e)[:200]}). Run supabase/retest.sql if you haven't.")

    try:
        # An intraday run computed no weekly rows: leave the stored ones alone (writing would clear them).
        if do_weekly:
            write_weekly(exchange, weekly_rows, scanned, set(symbols), run_at, weekly_since)
    except Exception as e:  # noqa: BLE001
        annotate("warning", f"Weekly signals not updated ({type(e).__name__}: {str(e)[:200]}). Run supabase/weekly.sql if you haven't.")

    if do_backtest:
        try:
            write_backtest(bt_trades, bt_events, run_at, rs_closes)
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"Backtest not saved ({type(e).__name__}: {str(e)[:200]}). Run supabase/backtest.sql if you haven't.")

    if exchange == "NSE":
        try:
            write_fno(set(symbols))
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"FnO: list not updated ({type(e).__name__}: {str(e)[:200]}). Run supabase/fno.sql if you haven't.")
        try:
            write_price_bands(set(symbols))
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"Circuit: price bands not updated ({type(e).__name__}: {str(e)[:200]}). Run supabase/price-bands.sql if you haven't.")
        try:
            write_surveillance()
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"Surveillance: flags not updated ({type(e).__name__}: {str(e)[:200]}). Run supabase/surveillance.sql if you haven't.")

    if rs_closes is not None and rs_rows:
        try:
            luxrs.add_ratings(rs_rows)
            write_rs(exchange, rs_rows, scanned, set(symbols), rs_bench, latest_bar, "confirmed" if closed else "provisional")
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"RS: readings not updated ({type(e).__name__}: {str(e)[:200]}). Run supabase/rs.sql if you haven't.")

    if do_weekly and rs_closes is not None and rs_weekly_rows:
        try:
            luxrs.add_ratings(rs_weekly_rows)
            write_rs(exchange, rs_weekly_rows, scanned, set(symbols), rs_bench, latest_bar, "confirmed" if closed else "provisional", table="rs_weekly")
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"RS weekly: readings not updated ({type(e).__name__}: {str(e)[:200]}). Run supabase/weekly.sql if you haven't.")

    if window_start is not None:
        try:
            if exchange == "NSE":
                keep, chart_universe = chart_data, set(symbols)
            else:
                # BSE: only the stocks a member can tap (signals, weekly signals, RT).
                tappable = {r["symbol"] for r in rows + weekly_rows + rt_rows + rt_weekly_rows}
                if not do_weekly:
                    # An intraday run worked out no weekly rows: keep the charts of stocks on the stored weekly lists.
                    tappable |= weekly_symbols(exchange, ("signals_weekly", "retests_weekly"))
                keep, chart_universe = {s: d for s, d in chart_data.items() if s in tappable}, tappable
            bench = (rs_bench["symbol"], rs_closes) if rs_closes is not None and rs_bench else None
            extra = chart_indexes(rs_bench["symbol"] if rs_bench else None) if exchange == "NSE" else []
            # NSE: new listings, too new for the scan, still get their chart and a place in its search.
            if exchange == "NSE" and nse_hist is not None:
                young = new_listings.pick(nse_hist, symbols, scanned, now.date(), MIN_CANDLES)
                young = add_today(young, now.date())
                # Listed today (or NSE's file isn't out yet): Yahoo's candles, from the first day.
                fresh = new_listings.just_listed(listed, scanned | set(young), now.date())
                if fresh:
                    for s, df in download(fresh, ".NS", period="1mo", min_candles=1).items():
                        df.index = pd.to_datetime(df.index).tz_localize(None)
                        young[s] = df
                keep = {**keep, **young}
                try:
                    save_listing_file(new_listings.PATH, exchange, new_listings.rows(young, names))
                    log(f"New listings: {len(young)} stocks too new for the scan, charted and searchable")
                except Exception as e:  # noqa: BLE001
                    annotate("warning", f"New listings: search list not saved ({type(e).__name__}: {str(e)[:150]}).")
                try:
                    board = new_listings.board({**chart_data, **young}, listing_days(exchange, listed), names, SME_SYMBOLS, now.date())
                    save_listing_file(new_listings.BOARD_PATH, exchange, board)
                    log(f"Recently listed: {len(board)} stocks, {sum(r['good'] for r in board)} doing well")
                except Exception as e:  # noqa: BLE001
                    annotate("warning", f"Recently listed: list not saved ({type(e).__name__}: {str(e)[:150]}).")
            chart_store.write(sb, sb_get, in_list, exchange, keep, pd.Timestamp(window_start).date(), bench, chart_universe, log=log, indexes=extra)
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"Charts: candles not stored ({type(e).__name__}: {str(e)[:200]}). Run supabase/charts.sql if you haven't.")

    if themes:
        try:
            write_themes(themes, theme_data, rows, latest_bar, "confirmed" if closed else "provisional", breadth, market)
        except Exception as e:  # noqa: BLE001
            annotate("warning", f"Themes: readings not updated ({type(e).__name__}: {e}).")

    # Channel report: how many signals got a position, how they spread over the zones, and a read-back
    # from the database to confirm the values were stored.
    placed = [r for r in rows if r.get("channel_dev") is not None]
    spread = {
        kind: Counter(channel_zone(r["channel_dev"]) for r in placed if r["signal_type"] == kind)
        for kind in ("green_dot", "breakout")
    }
    stored = sb(
        "GET",
        f"signals?exchange=eq.{exchange}&channel_dev=not.is.null&select=symbol",
        headers={"Prefer": "count=exact", "Range": "0-0"},
    ).headers.get("content-range", "?/?").split("/")[-1]
    fmt = lambda c: f"<4 {c['<4']}, 4 {c['4']}, 3 {c['3']}, upper {c['upper']}"  # noqa: E731
    annotate(
        "notice",
        f"{exchange} channel: {len(placed)}/{len(rows)} signals placed, {stored} stored. "
        f"Green dots: {fmt(spread['green_dot'])}. Breakouts: {fmt(spread['breakout'])}.",
    )

    dots = sum(r["signal_type"] == "green_dot" for r in rows)
    annotate("notice", f"{exchange} done: {len(scanned)} stocks, {dots} green dots, {len(rows) - dots} breakouts, latest candle {latest_bar}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # noqa: BLE001
        annotate("error", f"{type(e).__name__}: {e}")
        raise
