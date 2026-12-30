"""Earnings dates for the chart's E markers (supabase/earnings.sql): past results days and the next
expected one, per stock, from Yahoo (free, no key). Nothing here changes the scan or its signals.

Modes:
  probe   print the dates for a few stocks, write nothing (checks the source still works)
  all     every NSE stock with chart candles; replaces each stock's dates

Usage: python earnings.py probe|all
"""

from __future__ import annotations

import os
import sys
import time
from datetime import date

import pandas as pd
import requests
import yfinance as yf

PROBE = ["RELIANCE", "TCS", "HDFCBANK", "APTUS", "ARIS"]
# Past results kept per stock (about three years of quarters).
KEEP = 16


def log(msg: str) -> None:
    print(msg, flush=True)


def dates_for(sym: str) -> tuple[list[str], str | None]:
    """Past results days (newest first) and the next expected one, or ([], None)."""
    today = date.today()
    t = yf.Ticker(f"{sym}.NS")
    days: set[date] = set()
    try:
        df = t.get_earnings_dates(limit=KEEP + 4)
        if df is not None and len(df):
            days.update(pd.Timestamp(ix).date() for ix in df.index)
    except Exception as e:  # noqa: BLE001
        log(f"  {sym}: earnings dates failed ({e})")
    try:
        cal = t.calendar or {}
        for d in cal.get("Earnings Date") or []:
            days.add(pd.Timestamp(d).date())
    except Exception as e:  # noqa: BLE001
        log(f"  {sym}: calendar failed ({e})")
    past = sorted((d for d in days if d <= today), reverse=True)[:KEEP]
    upcoming = min((d for d in days if d > today), default=None)
    return [d.isoformat() for d in past], upcoming.isoformat() if upcoming else None


def main() -> int:
    mode = (sys.argv[1:] + ["probe"])[0]
    if mode == "probe":
        for s in PROBE:
            log(f"{s}: {dates_for(s)}")
        # Temporary: does NSE give each company's last five quarters? Prints only, stores nothing.
        from market_calendar import visitor  # noqa: PLC0415

        get = visitor()
        for s in [*PROBE, "DIXON", "KAYNES", "SKYGOLD", "NEWGEN"]:
            try:
                got = get(f"results-comparision?symbol={s}")
                rows = got.get("resCmpData") or []
                log(f"NSE {s}: " + str([(r.get("re_to_dt"), r.get("re_net_profit") or r.get("re_con_pro_loss"), r.get("re_basic_eps_for_cont_dic_opr") or r.get("re_basic_eps")) for r in rows]))
                if rows and s == "TCS":
                    log(f"keys: {sorted(rows[0])}")
            except Exception as e:  # noqa: BLE001
                log(f"NSE {s}: {type(e).__name__}: {str(e)[:150]}")
            time.sleep(1)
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
    found = 0
    failed = 0
    for k, sym in enumerate(symbols, 1):
        past, upcoming = dates_for(sym)
        if past or upcoming:
            found += 1
            rows = [{"exchange": "NSE", "symbol": sym, "day": d, "upcoming": False} for d in past]
            if upcoming:
                rows.append({"exchange": "NSE", "symbol": sym, "day": upcoming, "upcoming": True})
            # Replace the stock's dates (an expected date moves as the company announces it). The symbol goes
            # as a query parameter so names like M&M are encoded; one stock's failure doesn't stop the run.
            try:
                requests.delete(f"{url}/rest/v1/earnings", params={"exchange": "eq.NSE", "symbol": f"eq.{sym}"}, headers=head, timeout=60).raise_for_status()
                requests.post(f"{url}/rest/v1/earnings", headers=head, json=rows, timeout=60).raise_for_status()
            except requests.RequestException as e:
                failed += 1
                log(f"  {sym}: not saved ({e})")
        if k % 100 == 0:
            log(f"  {k}/{len(symbols)}: {found} with dates")
        time.sleep(0.2)
    log(f"Done: {found} of {len(symbols)} stocks have earnings dates; {failed} not saved.")
    return 1 if failed > 50 else 0


if __name__ == "__main__":
    raise SystemExit(main())
