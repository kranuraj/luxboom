"""Decides which exchanges this scheduled run scans, from the admin's Exchanges setting.

Standard library only, so it runs before anything is installed and a run with nothing to do
finishes in seconds. Writes `exchanges=NSE BSE` (or fewer, or empty) to $GITHUB_OUTPUT.

Slots (see .github/workflows/scan.yml and lib/schedule.ts, keep the three in step):
  single  intraday runs, only when exactly one exchange is switched on (every two hours)
  both    the midday run when both exchanges are on
  always  the after-close run, and manual runs: every exchange that is switched on
"""

import json
import os
import sys
import urllib.request

ALL = ["NSE", "BSE"]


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


def main() -> int:
    slot = os.environ.get("SLOT", "always")
    on = enabled_exchanges()
    if slot == "single":
        scan = on if len(on) == 1 else []
    elif slot == "both":
        scan = on if len(on) == 2 else []
    else:
        scan = on

    off = [ex for ex in ALL if ex not in on]
    note = f"Slot {slot}; switched on: {' '.join(on)}" + (f"; switched off: {' '.join(off)}" if off else "")
    print(f"::notice::{note}. Scanning: {' '.join(scan) or 'nothing this time'}.")
    with open(os.environ.get("GITHUB_OUTPUT", os.devnull), "a") as out:
        out.write(f"exchanges={' '.join(scan)}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
