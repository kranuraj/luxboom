"""Keeps each stock's daily candles between scans, so a scan downloads only the last month.

The result is the same as downloading the full history every time:
  * the last month always comes fresh from Yahoo (today's candle, revised volumes, late corrections);
  * if any stored price in the overlap doesn't match Yahoo's (a split, bonus or restated history),
    that stock is downloaded in full again;
  * the stored part is cut to start on the same day as a full download (the reference index's first day);
  * everything is downloaded in full again at least every REFRESH_DAYS days.

The cache lives in the scan workflow's GitHub Actions cache (scanner/price-cache). Without it, every
stock is simply downloaded in full, as before.
"""

from __future__ import annotations

import gzip
import os
import pickle
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

DIR = Path(os.environ.get("PRICE_CACHE_DIR", Path(__file__).with_name("price-cache")))
REFRESH_DAYS = 7
# A stored history must reach at least this close to today to be extended with a one-month download.
MAX_GAP_DAYS = 20
PRICES = ["Open", "High", "Low", "Close"]


def load(exchange: str, today: date) -> tuple[dict[str, pd.DataFrame], date | None]:
    """Stored candles for this exchange and the day they were last fully downloaded; nothing when
    there are none or a full refresh is due."""
    path = DIR / f"{exchange}.pkl.gz"
    try:
        with gzip.open(path, "rb") as f:
            saved = pickle.load(f)
        built = date.fromisoformat(saved["built"])
    except Exception:  # noqa: BLE001  (no cache yet, or unreadable: download in full)
        return {}, None
    if (today - built).days >= REFRESH_DAYS:
        return {}, None
    return saved.get("data") or {}, built


def save(exchange: str, data: dict[str, pd.DataFrame], built: date) -> None:
    DIR.mkdir(parents=True, exist_ok=True)
    tmp = DIR / f"{exchange}.pkl.gz.tmp"
    with gzip.open(tmp, "wb", compresslevel=6) as f:
        pickle.dump({"built": built.isoformat(), "data": data}, f, protocol=pickle.HIGHEST_PROTOCOL)
    tmp.replace(DIR / f"{exchange}.pkl.gz")


def usable(old: pd.DataFrame | None, today: date) -> bool:
    return old is not None and len(old) > 0 and (today - pd.Timestamp(old.index[-1]).date()).days <= MAX_GAP_DAYS


def merge(old: pd.DataFrame, new: pd.DataFrame, window_start: pd.Timestamp | None) -> pd.DataFrame | None:
    """Stored history up to the fresh month, then the fresh month; None if they don't agree."""
    if new is None or new.empty or old.index[-1] < new.index[0]:
        return None
    # Days in both, except the newest stored day (it may be an unfinished candle from an earlier run).
    overlap = old.index.intersection(new.index)
    overlap = overlap[overlap < old.index[-1]]
    if len(overlap) == 0:
        return None
    a = old.loc[overlap, PRICES].astype(float)
    b = new.loc[overlap, PRICES].astype(float)
    if ((a - b).abs() > b.abs() * 1e-6 + 1e-9).to_numpy().any():
        return None
    merged = pd.concat([old[old.index < new.index[0]], new])
    if window_start is not None:
        merged = merged[merged.index >= window_start]
    return merged
