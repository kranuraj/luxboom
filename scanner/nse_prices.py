"""Daily candles from NSE's own end-of-day price files (bhavcopy), for every stock it lists.

One file per trading day covers the main board (series EQ, BE) and SME (SM, ST). Files since July 2024
use NSE's newer format; older days use the classic one. Each day's file is kept in a local folder, so
only new days are downloaded after the first build.

Splits and bonuses are adjusted as TradingView's charts do: on the ex-date every earlier candle is
scaled by the action's ratio (volumes the other way); ordinary dividends are not adjusted (TradingView's
default doesn't either). Two ways of finding them:
  * NSE's classic files (before July 2024) give each stock's previous close already adjusted: on an
    ex-date it differs from the actual previous close by the ratio (moves under 3% are dividends: left alone).
  * NSE's newer files don't adjust the previous close, so the ex-date is a gap no trading day makes (an
    overnight move past SPLIT_GAP). Each such gap is checked against Yahoo's record of splits and bonuses
    and its exact ratio used; a gap Yahoo doesn't confirm (a real crash) is left alone.
"""

from __future__ import annotations

import io
import json
import math
import os
import time
import zipfile
from datetime import date, timedelta
from pathlib import Path

import pandas as pd
import requests

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept": "*/*",
    "Referer": "https://www.nseindia.com/",
}
NEW = "https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_{d:%Y%m%d}_F_0000.csv.zip"
OLD = "https://nsearchives.nseindia.com/content/historical/EQUITIES/{d:%Y}/{m}/cm{d:%d}{m}{d:%Y}bhav.csv.zip"
SERIES = {"EQ", "BE", "SM", "ST"}
DIR = Path(os.environ.get("NSE_PRICE_DIR", Path(__file__).with_name("nse-prices")))
ACTION_MIN = 0.03  # smaller adjustments (dividends) are ignored
# An overnight move this large (close to next open, either way) is looked up as a possible split / bonus.
SPLIT_GAP = 0.3
YAHOO_EVENTS = "https://query1.finance.yahoo.com/v8/finance/chart/{sym}.NS?period1={p1}&period2={p2}&interval=1d&events=split"


def yahoo_splits(sym: str, start: date, end: date) -> dict[date, float] | None:
    """Yahoo's splits and bonuses for an NSE stock: ex-date -> price factor for earlier candles
    (a 10-for-1 split gives 0.1). None when Yahoo can't be reached (then nothing is adjusted)."""
    # Once a day per stock (the window's start moves daily; the events in it don't).
    cached = DIR / f"splits-{sym}-{end.isoformat()}.json"
    if cached.exists():
        try:
            return {date.fromisoformat(k): v for k, v in json.loads(cached.read_text()).items()}
        except Exception:  # noqa: BLE001
            pass
    p1 = int(time.mktime((start - timedelta(days=5)).timetuple()))
    p2 = int(time.mktime((end + timedelta(days=5)).timetuple()))
    try:
        r = requests.get(YAHOO_EVENTS.format(sym=sym.replace("&", "%26"), p1=p1, p2=p2), headers={"User-Agent": HEADERS["User-Agent"]}, timeout=20)
        r.raise_for_status()
        res = (r.json().get("chart", {}).get("result") or [{}])[0]
    except Exception:  # noqa: BLE001
        return None
    out: dict[date, float] = {}
    for e in ((res.get("events") or {}).get("splits") or {}).values():
        num, den = float(e.get("numerator") or 0), float(e.get("denominator") or 0)
        if num > 0 and den > 0:
            # Yahoo stamps the ex-date at the start of the Indian trading day.
            d = (pd.Timestamp(e["date"], unit="s", tz="UTC").tz_convert("Asia/Kolkata")).date()
            out[d] = den / num
    DIR.mkdir(parents=True, exist_ok=True)
    cached.write_text(json.dumps({k.isoformat(): v for k, v in out.items()}))
    return out


def _simple(x: float) -> float:
    """The nearest simple share ratio (a/b: a up to 5, b up to 20) to a price gap: 0.1005 -> 0.1."""
    best = min(((a / b) for a in range(1, 6) for b in range(1, 21)), key=lambda r: abs(math.log(r / x)))
    return best


def _get(url: str) -> bytes | None:
    for attempt in range(3):
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
            if r.status_code == 404:
                return None
            r.raise_for_status()
            return r.content
        except Exception:  # noqa: BLE001
            time.sleep(2 * (attempt + 1))
    return None


def _read_zip(blob: bytes) -> pd.DataFrame:
    z = zipfile.ZipFile(io.BytesIO(blob))
    return pd.read_csv(io.BytesIO(z.read(z.namelist()[0])))


def fetch_day(d: date) -> pd.DataFrame | None:
    """One day's candles (symbol, open, high, low, close, prev, volume), or None for a holiday."""
    cached = DIR / f"{d.isoformat()}.v2.pkl"
    if cached.exists():
        df = pd.read_pickle(cached)
        return None if df.empty else df
    out = None
    blob = _get(NEW.format(d=d))
    if blob:
        raw = _read_zip(blob)
        raw = raw[raw["SctySrs"].astype(str).str.strip().isin(SERIES)]
        out = pd.DataFrame(
            {
                "symbol": raw["TckrSymb"].astype(str).str.strip(),
                "open": raw["OpnPric"], "high": raw["HghPric"], "low": raw["LwPric"], "close": raw["ClsPric"],
                "prev": raw["PrvsClsgPric"], "volume": raw["TtlTradgVol"], "last": raw["LastPric"],
            }
        )
    else:
        blob = _get(OLD.format(d=d, m=d.strftime("%b").upper()))
        if blob:
            raw = _read_zip(blob)
            raw.columns = [c.strip() for c in raw.columns]
            raw = raw[raw["SERIES"].astype(str).str.strip().isin(SERIES)]
            out = pd.DataFrame(
                {
                    "symbol": raw["SYMBOL"].astype(str).str.strip(),
                    "open": raw["OPEN"], "high": raw["HIGH"], "low": raw["LOW"], "close": raw["CLOSE"],
                    "prev": raw["PREVCLOSE"], "volume": raw["TOTTRDQTY"], "last": raw["LAST"],
                }
            )
    DIR.mkdir(parents=True, exist_ok=True)
    # A missing file is a market holiday or a weekend without a session: remember it as empty. Today's file may simply
    # not be out yet, so today is never cached empty.
    if out is not None or d < date.today() - timedelta(days=3):
        (out if out is not None else pd.DataFrame()).to_pickle(cached)
    if out is None or out.empty:
        return None
    return out.drop_duplicates("symbol", keep="first").reset_index(drop=True)


def history(start: date, end: date, log=print, symbols: set[str] | None = None) -> dict[str, pd.DataFrame]:
    """Every stock's daily candles from start to end, adjusted for splits and bonuses.

    `symbols`: only these stocks (keeps memory small over many years).

    Each frame has the columns the scan expects (Open, High, Low, Close, Volume) indexed by date.
    """
    frames = []
    d = start
    fetched = 0
    while d <= end:
        # Weekends too: NSE's special sessions (Muhurat trading on a Sunday, budget days, Saturday drills)
        # are real candles TradingView shows; missing one shifts every later signal by a day. A weekend
        # without a session is a 404, remembered like a holiday, so it costs one request once.
        if True:
            day = fetch_day(d)
            if day is not None and symbols is not None:
                day = day[day["symbol"].isin(symbols)]
            if day is not None and len(day):
                day = day.assign(date=pd.Timestamp(d))
                frames.append(day)
            fetched += 1
            if fetched % 100 == 0:
                log(f"NSE prices: {fetched} days read, up to {d}")
        d += timedelta(days=1)
    if not frames:
        return {}
    allrows = pd.concat(frames, ignore_index=True).sort_values(["symbol", "date"])
    out: dict[str, pd.DataFrame] = {}
    for sym, g in allrows.groupby("symbol", sort=False):
        g = g.set_index("date")
        # NSE_CLOSE=last: the day's last traded price instead of NSE's official (30-minute average) close.
        close_col = "last" if os.environ.get("NSE_CLOSE") == "last" else "close"
        o, h, low, c, prev, v = (g[k].astype(float).to_numpy().copy() for k in ("open", "high", "low", close_col, "prev", "volume"))
        raw_close = g["close"].astype(float).to_numpy()
        days = [ts.date() for ts in g.index]
        # Newer files: overnight gaps no trading day makes, confirmed (with their exact ratio) by Yahoo.
        confirmed: dict[int, float] = {}
        gaps = [i for i in range(1, len(c)) if raw_close[i - 1] > 0 and o[i] > 0 and abs(o[i] / raw_close[i - 1] - 1) > SPLIT_GAP and abs(prev[i] / raw_close[i - 1] - 1) <= ACTION_MIN]
        if gaps:
            events = yahoo_splits(sym, days[0], days[-1]) or {}
            for i in gaps:
                # The event on this day (or the trading days just around it, as Yahoo's dates can drift).
                near = [f for d, f in events.items() if abs((d - days[i]).days) <= 3]
                if near:
                    # Yahoo sometimes lists only half of a same-day pair (Bajaj Finance, 16 Jun 2025: a 2-for-1
                    # split and a 4:1 bonus, Yahoo has only the split). When the gap itself is far from Yahoo's
                    # ratio, the gap's own ratio (as the nearest simple fraction) is used.
                    confirmed[i] = near[0]
                    implied = o[i] / raw_close[i - 1]
                    if abs(math.log(implied / near[0])) > math.log(1.5):
                        confirmed[i] = _simple(implied)
        # Walk back from the newest day: each ex-date's ratio scales every earlier candle.
        factor = 1.0
        for i in range(len(c) - 1, -1, -1):
            o[i] *= factor
            h[i] *= factor
            low[i] *= factor
            c[i] *= factor
            v[i] /= factor
            if i > 0 and prev[i] > 0 and raw_close[i - 1] > 0:
                ratio = prev[i] / float(raw_close[i - 1])
                if abs(ratio - 1) > ACTION_MIN:
                    factor *= ratio
                elif i in confirmed:
                    factor *= confirmed[i]
        out[sym] = pd.DataFrame({"Open": o, "High": h, "Low": low, "Close": c, "Volume": v}, index=g.index)
    return out
