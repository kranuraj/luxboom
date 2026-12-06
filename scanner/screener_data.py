"""The candles a scan just used, handed to the screeners step (screeners.py) in the same run.
NSE's prices come from its daily files, which the price cache doesn't hold, so the screeners read this."""

from __future__ import annotations

import gzip
import os
import pickle
from pathlib import Path

import pandas as pd

DIR = Path(os.environ.get("SCREENER_DATA_DIR", Path(__file__).with_name("screener-data")))


def save(exchange: str, data: dict[str, pd.DataFrame]) -> None:
    DIR.mkdir(parents=True, exist_ok=True)
    with gzip.open(DIR / f"{exchange}.pkl.gz", "wb", compresslevel=1) as f:
        pickle.dump(data, f, protocol=pickle.HIGHEST_PROTOCOL)


def load(exchange: str) -> dict[str, pd.DataFrame]:
    with gzip.open(DIR / f"{exchange}.pkl.gz", "rb") as f:
        return pickle.load(f)
