"""Decides which exchanges this scheduled run scans, from the admin's Exchanges setting.

Standard library only, so it runs before anything is installed and a run with nothing to do
finishes in seconds. Writes `exchanges=NSE BSE` (or fewer, or empty) to $GITHUB_OUTPUT.

Slots (see .github/workflows/scan.yml and lib/schedule.ts, keep the three in step):
  single  intraday runs, only when exactly one exchange is switched on (every two hours)
  both    the midday run when both exchanges are on
  always  the after-close run, and manual runs: every exchange that is switched on
  official  the evening run (about 7:30 pm IST), after NSE publishes the day's official prices: NSE only
"""

import json
import os
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

ALL = ["NSE", "BSE"]
IST = timezone(timedelta(hours=5, minutes=30))


def enabled_exchanges() -> list[str]:
    url = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/settings?key=eq.exchanges&select=value"
    key = os.environ["SUPABASE_SERVICE_KEY"]
    req = urllib.request.Request(url, headers={"apikey": key, "Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            rows = json.load(r)
        value = rows[0]["value"] if rows else None
    except Exception as e:  # noqa: BLE001  (setting unreadable: scan everything, as before)
        print(f"::warning::Couldn't read the Exchanges setting ({e}); scanning both.")
        return ALL
    on = [ex for ex in ALL if isinstance(value, list) and ex in value]
    return on or ALL


def holidays_today() -> dict[str, str]:
    """Exchanges closed today (IST) for a market holiday, with its name; empty if unknown or unreadable."""
    today = datetime.now(IST).date().isoformat()
    url = os.environ["SUPABASE_URL"].rstrip("/") + f"/rest/v1/market_holidays?day=eq.{today}&select=exchange,name"
    key = os.environ["SUPABASE_SERVICE_KEY"]
    req = urllib.request.Request(url, headers={"apikey": key, "Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return {row["exchange"]: row.get("name") or "market holiday" for row in json.load(r)}
    except Exception as e:  # noqa: BLE001  (no holiday list: scan as usual; scan.py still skips a day with no candle)
        print(f"::warning::Couldn't read the holiday list ({e}); scanning as usual.")
        return {}


# A scheduled run right after another one has nothing new to fetch.
RECENT_MINUTES = 45


def already_fresh(exchanges: list[str]) -> dict[str, str]:
    """Exchanges a scheduled run can skip, with the reason: today's close is already scanned, or a scan
    finished in the last few minutes. Supabase starts each run on time and GitHub's backup timer often
    repeats it hours later; this keeps the repeat from downloading everything again."""
    url = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/feed_meta?select=exchange,updated_at,status"
    key = os.environ["SUPABASE_SERVICE_KEY"]
    req = urllib.request.Request(url, headers={"apikey": key, "Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            rows = json.load(r)
    except Exception as e:  # noqa: BLE001  (unreadable: scan as usual)
        print(f"::warning::Couldn't read when each exchange was last scanned ({e}); scanning as usual.")
        return {}
    now = datetime.now(IST)
    skip: dict[str, str] = {}
    for row in rows:
        ex = row.get("exchange")
        if ex not in exchanges or not row.get("updated_at"):
            continue
        try:
            updated = datetime.fromisoformat(row["updated_at"].replace("Z", "+00:00")).astimezone(IST)
        except ValueError:
            continue
        closed_scan_today = row.get("status") == "confirmed" and updated.date() == now.date() and updated.strftime("%H:%M") >= "15:35"
        if closed_scan_today:
            skip[ex] = f"today's close already scanned at {updated:%H:%M} IST"
        elif now - updated < timedelta(minutes=RECENT_MINUTES):
            skip[ex] = f"scanned {int((now - updated).total_seconds() // 60)} min ago"
    return skip


def main() -> int:
    slot = os.environ.get("SLOT", "always")
    on = enabled_exchanges()
    # Scheduled runs skip a market holiday before downloading anything; runs started by hand still scan.
    if os.environ.get("AUTOMATIC") == "true":
        closed = holidays_today()
        if closed:
            print(f"::notice::Market holiday ({', '.join(sorted(set(closed.values())))}): {' '.join(sorted(closed))} closed; not scanned.")
            on = [ex for ex in on if ex not in closed]
            if not on:
                with open(os.environ.get("GITHUB_OUTPUT", os.devnull), "a") as out:
                    out.write("exchanges=\n")
                return 0
    if slot == "official":
        # Re-scans NSE on the exchange's official end-of-day prices, even though today's close was
        # already scanned at 4:45 pm on Yahoo's candle.
        scan = [ex for ex in on if ex == "NSE"]
        with open(os.environ.get("GITHUB_OUTPUT", os.devnull), "a") as out:
            out.write(f"exchanges={' '.join(scan)}\n")
        print(f"::notice::Slot official: {'NSE re-scanned on official prices' if scan else 'NSE is switched off'}.")
        return 0
    if slot == "single":
        scan = on if len(on) == 1 else []
    elif slot == "both":
        scan = on if len(on) == 2 else []
    else:
        scan = on

    # Scheduled runs with nothing new skip those exchanges, before installing or downloading anything.
    if scan and os.environ.get("AUTOMATIC") == "true":
        fresh = already_fresh(scan)
        for ex, why in fresh.items():
            print(f"::notice::{ex} not scanned: {why}.")
        scan = [ex for ex in scan if ex not in fresh]

    off = [ex for ex in ALL if ex not in on]
    note = f"Slot {slot}; switched on: {' '.join(on)}" + (f"; switched off: {' '.join(off)}" if off else "")
    print(f"::notice::{note}. Scanning: {' '.join(scan) or 'nothing this time'}.")
    with open(os.environ.get("GITHUB_OUTPUT", os.devnull), "a") as out:
        out.write(f"exchanges={' '.join(scan)}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
