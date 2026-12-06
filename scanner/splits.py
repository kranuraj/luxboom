"""Splits and bonuses for the chart's S markers (supabase/splits.sql): each NSE stock's full record
back to its listing, from Yahoo (free, no key). Yahoo lists a bonus as a split (a 1:1 bonus is 2 for 1).
Nothing here changes the scan or its signals.

Modes:
  probe   print the record for a few stocks, write nothing (checks the source still works)
  all     every NSE stock with chart candles; replaces each stock's record

Usage: python splits.py probe|all
"""

from __future__ import annotations

import os
import sys
import time

import requests
import yfinance as yf

PROBE = ["ANGELONE", "BAJFINANCE", "RELIANCE", "TCS", "INFY"]


def log(msg: str) -> None:
    print(msg, flush=True)


def record(sym: str) -> list[tuple[str, float]]:
    """(ex-date, new shares per old one), oldest first."""
    s = yf.Ticker(f"{sym}.NS").splits
    if s is None or not len(s):
        return []
    return [(ix.date().isoformat(), round(float(v), 6)) for ix, v in s.items() if float(v) > 0 and float(v) != 1]


def main() -> int:
    mode = (sys.argv[1:] + ["probe"])[0]
    if mode == "probe":
        for s in PROBE:
            log(f"{s}: {record(s)}")
        return 0
    if mode != "all":
        print(__doc__)
        return 2
    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_KEY"]
    head = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    from chart_history import chart_symbols  # noqa: PLC0415

    symbols = chart_symbols("NSE")
    log(f"{len(symbols)} NSE stocks")
    found = failed = 0
    for k, sym in enumerate(symbols, 1):
        try:
            rows = record(sym)
        except Exception as e:  # noqa: BLE001
            log(f"  {sym}: Yahoo failed ({e})")
            rows = None
        if rows is not None:
            found += bool(rows)
            try:
                # Replace the stock's record; the symbol goes as a query parameter so M&M is encoded.
                requests.delete(f"{url}/rest/v1/splits", params={"exchange": "eq.NSE", "symbol": f"eq.{sym}"}, headers=head, timeout=60).raise_for_status()
                if rows:
                    body = [{"exchange": "NSE", "symbol": sym, "day": d, "ratio": r} for d, r in rows]
                    requests.post(f"{url}/rest/v1/splits", headers=head, json=body, timeout=60).raise_for_status()
            except requests.RequestException as e:
                failed += 1
                log(f"  {sym}: not saved ({e})")
        else:
            failed += 1
        if k % 100 == 0:
            log(f"  {k}/{len(symbols)}: {found} with splits or bonuses")
        time.sleep(0.2)
    log(f"Done: {found} of {len(symbols)} stocks have splits or bonuses; {failed} failed.")
    return 1 if failed > 50 else 0


if __name__ == "__main__":
    raise SystemExit(main())
