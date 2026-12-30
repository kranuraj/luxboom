"""The "CAN SLIM" scan (screeners.py, built-in "canslim"): William O'Neil's checklist, as far as free data allows.

C  latest quarter's profit up 25% or more on the same quarter a year before
A  yearly profit up 25% or more a year, on average, over the last 3 years
N  within 15% of the 52-week high
S  more shares traded on up days than on down days over the last 50 sessions
L  stronger over the last year than 4 in 5 liquid stocks (the latest quarter counted twice)
I  left out: there is no free, dependable record of fund buying
M  no names while the average liquid stock is below its 50-day average

The price tests run on every stock; profits are read (Yahoo, free) only for those that pass, and kept a week.
A stock whose profit figures are missing is left out rather than guessed.
Tested on NSE prices from June 2020 to December 2026 (price tests only, profits can't be replayed): bought at the next
open, new names did 0.45% better than the average liquid stock over 20 sessions (1.6% on average, under half rose),
and lagged it in 2023, 2024 and 2025.
"""

from __future__ import annotations

import json
import time
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

import price_cache

MIN_PRICE = 20
MIN_TURNOVER = 1e7    # ₹1 crore a day, the average of the last 50
STALE_DAYS = 7
YEAR = 252
STRONG = 0.80
NEAR_HIGH = 0.85
QUARTER_GROWTH = 25   # per cent, on the same quarter a year before
YEARLY_GROWTH = 25    # per cent a year, over 3 years
OLD_QUARTER = 200     # days: a newest quarter older than this is out of date
KEEP_DAYS = 7         # profits are read again after this
FETCH_SECONDS = 90    # per run, so the scan step stays inside its time limit; the rest follow next run
# An overnight jump no trading day makes: a price record that wasn't adjusted.
JUMP = (0.65, 1.25)


def log(msg: str) -> None:
    print(msg, flush=True)


def reading(df: pd.DataFrame, newest: pd.Timestamp) -> dict | None:
    """One stock's price numbers, or None when it is too thin, too new or out of date."""
    if len(df) <= YEAR or newest - pd.Timestamp(df.index[-1]) > timedelta(days=STALE_DAYS):
        return None
    o, h, c, v = (df[k].to_numpy(float)[-YEAR - 1 :] for k in ("Open", "High", "Close", "Volume"))
    if not np.isfinite([o, h, c]).all() or not (c > 0).all():
        return None
    v = np.nan_to_num(v)
    if c[-1] < MIN_PRICE or not (c[-50:] * v[-50:]).mean() >= MIN_TURNOVER:
        return None
    gap = o[1:] / c[:-1]
    if (gap < JUMP[0]).any() or (gap > JUMP[1]).any():
        return None
    move = np.diff(c)[-50:]
    now = c[-1]
    return {
        "strength": 0.4 * now / c[-64] + 0.2 * (now / c[-127] + now / c[-190] + now / c[-253]),
        "high": float(now / h[-YEAR:].max()),
        "demand": bool(v[-50:][move > 0].sum() > v[-50:][move < 0].sum()),
    }


def price_side(data: dict[str, pd.DataFrame], newest: pd.Timestamp) -> list[tuple[str, dict]]:
    """N, S, L and M: the stocks worth reading profits for, strongest first."""
    read, moves = {}, {}
    for sym, df in data.items():
        if sym.startswith("^") or df is None or not len(df):
            continue
        try:
            r = reading(df, pd.Timestamp(newest))
        except Exception:  # noqa: BLE001  (one odd stock never stops the scan)
            continue
        if r and np.isfinite(r["strength"]):
            read[sym] = r
            moves[sym] = df["Close"].astype(float).pct_change(fill_method=None).iloc[-YEAR:]
    if not read:
        return []
    # The average stock, each day's move capped at 20% against bad records. (Not the middle stock: its daily move
    # is usually below zero, so compounding it falls even in a rising market.)
    market = (1 + pd.DataFrame(moves).clip(-0.2, 0.2).mean(axis=1).fillna(0)).cumprod()
    if not market.iloc[-1] > market.ewm(span=50).mean().iloc[-1]:
        log("CAN SLIM: the market is below its 50-day average: no names.")
        return []
    rank = pd.Series({s: r["strength"] for s, r in read.items()}).rank(pct=True)
    out = [
        (s, {"rank": int(min(99, max(1, round(rank[s] * 99)))), "high52": round((r["high"] - 1) * 100, 1)})
        for s, r in read.items()
        if rank[s] >= STRONG and r["high"] >= NEAR_HIGH and r["demand"]
    ]
    return sorted(out, key=lambda x: (-x[1]["rank"], x[0]))


def growth(quarters: dict[str, float], years: dict[str, float], today: date) -> dict:
    """{"q": quarter's growth %, "y": yearly growth %}; a number is missing when it can't be worked out.
    Both arguments map a period's last day (ISO) to its profit."""
    out: dict = {}
    if quarters:
        last = max(quarters)
        end = date.fromisoformat(last)
        ago = [v for d, v in quarters.items() if 350 <= (end - date.fromisoformat(d)).days <= 380]
        if ago and ago[0] > 0 and (today - end).days <= OLD_QUARTER:
            out["q"] = round((quarters[last] / ago[0] - 1) * 100)
    if len(years) >= 4:
        order = sorted(years)
        first, last_y = years[order[-4]], years[order[-1]]
        if first > 0 and last_y > 0:
            out["y"] = round(((last_y / first) ** (1 / 3) - 1) * 100)
    return out


def fetch(sym: str, exchange: str) -> tuple[dict[str, float], dict[str, float]]:
    """The stock's quarterly and yearly profit from Yahoo."""
    import yfinance as yf  # noqa: PLC0415

    t = yf.Ticker(f"{sym}.{'BO' if exchange == 'BSE' else 'NS'}")
    got = []
    for freq in ("quarterly", "yearly"):
        table = t.get_income_stmt(freq=freq)
        row = table.loc["NetIncome"].dropna() if table is not None and "NetIncome" in table.index else pd.Series(dtype=float)
        got.append({pd.Timestamp(d).date().isoformat(): float(v) for d, v in row.items()})
    return got[0], got[1]


def profits(symbols: list[str], exchange: str, today: date, path: Path) -> dict[str, dict]:
    """Each symbol's {"at", "q", "y"} profits, from the kept file, reading what is missing or over a week old."""
    try:
        kept = json.loads(path.read_text())
    except Exception:  # noqa: BLE001
        kept = {}
    stale = [s for s in symbols if (kept.get(s) or {}).get("at", "") < (today - timedelta(days=KEEP_DAYS)).isoformat()]
    stale.sort(key=lambda s: s in kept)  # never read first
    started, read, failed = time.monotonic(), 0, 0
    for sym in stale:
        if time.monotonic() - started > FETCH_SECONDS or failed >= 8:
            break
        try:
            q, y = fetch(sym, exchange)
            if not q and not y:  # Yahoo gives nothing when it turns us away: try again next run
                raise ValueError("no figures")
            kept[sym] = {"at": today.isoformat(), "q": q, "y": y}
            read, failed = read + 1, 0
        except Exception:  # noqa: BLE001
            failed += 1
        time.sleep(0.3)
    if read:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(kept))
    waiting = sum(s not in kept for s in symbols)
    log(f"CAN SLIM: profits read for {read} stocks; {waiting} of {len(symbols)} still to read.")
    return kept


def hits(data: dict[str, pd.DataFrame], newest: pd.Timestamp, exchange: str = "NSE") -> list[tuple[str, dict]]:
    """The stocks on the list, strongest first."""
    strong = price_side(data, newest)
    if not strong:
        return []
    today = date.today()
    kept = profits([s for s, _ in strong], exchange, today, price_cache.DIR / f"profits-{exchange}.json")
    out = []
    for sym, info in strong:
        got = kept.get(sym)
        if not got:
            continue
        g = growth(got["q"], got["y"], today)
        if g.get("q", -1e9) >= QUARTER_GROWTH and g.get("y", -1e9) >= YEARLY_GROWTH:
            out.append((sym, {**info, "qg": g["q"], "yg": g["y"]}))
    return out
