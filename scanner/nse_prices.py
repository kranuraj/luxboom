"""Daily candles from NSE's own end-of-day price files (bhavcopy), for every stock it lists.

One file per trading day covers the main board (series EQ, BE) and SME (SM, ST). Files since July 2024
use NSE's newer format; older days use the classic one. Each day's file is kept in a local folder, so
only new days are downloaded after the first build.

Splits and bonuses: NSE's file gives each stock's previous close adjusted for corporate actions. On an
ex-date it differs from the actual previous close by the action's ratio; earlier prices are scaled by
that ratio (volumes the other way), as TradingView's charts do. Moves under 3% are left alone so
ordinary dividends don't change history (TradingView's default doesn't adjust for them either).
"""

from __future__ import annotations

import io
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
    # A missing file on a weekday is a market holiday: remember it as empty. Today's file may simply
    # not be out yet, so today is never cached empty.
    if out is not None or d < date.today() - timedelta(days=3):
        (out if out is not None else pd.DataFrame()).to_pickle(cached)
    if out is None or out.empty:
        return None
    return out.drop_duplicates("symbol", keep="first").reset_index(drop=True)


def history(start: date, end: date, log=print) -> dict[str, pd.DataFrame]:
    """Every stock's daily candles from start to end, adjusted for splits and bonuses.

    Each frame has the columns the scan expects (Open, High, Low, Close, Volume) indexed by date.
    """
    frames = []
    d = start
    fetched = 0
    while d <= end:
        if d.weekday() < 5:
            day = fetch_day(d)
            if day is not None:
                day = day.assign(date=pd.Timestamp(d))
                frames.append(day)
            fetched += 1
            if fetched % 100 == 0:
                log(f"NSE prices: {fetched} weekdays read, up to {d}")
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
        # Walk back from the newest day: each ex-date's ratio scales every earlier candle.
        factor = 1.0
        for i in range(len(c) - 1, -1, -1):
            o[i] *= factor
            h[i] *= factor
            low[i] *= factor
            c[i] *= factor
            v[i] /= factor
            if i > 0 and prev[i] > 0 and g["close"].iloc[i - 1] > 0:
                ratio = prev[i] / float(g["close"].iloc[i - 1])
                if abs(ratio - 1) > ACTION_MIN:
                    factor *= ratio
        out[sym] = pd.DataFrame({"Open": o, "High": h, "Low": low, "Close": c, "Volume": v}, index=g.index)
    return out
