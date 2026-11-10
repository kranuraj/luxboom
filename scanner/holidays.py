"""Fetches NSE's trading-holiday list and stores it in Supabase (market_holidays), for NSE and BSE.

Run once a year by .github/workflows/holidays.yml (and by hand when NSE changes the list). Standard
library only. NSE's site needs its own cookies first, so the home page is opened before the API.
"""

import http.cookiejar
import json
import os
import sys
import time
import urllib.request
from datetime import datetime

HOME = "https://www.nseindia.com/resources/exchange-communication-holidays"
API = "https://www.nseindia.com/api/holiday-master?type=trading"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": HOME,
}


def fetch() -> list[dict]:
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    for attempt in range(4):
        try:
            opener.open(urllib.request.Request(HOME, headers=HEADERS), timeout=30).read()
            with opener.open(urllib.request.Request(API, headers=HEADERS), timeout=30) as r:
                data = json.load(r)
            rows = data.get("CM") or []
            out = []
            for h in rows:
                day = datetime.strptime(h["tradingDate"], "%d-%b-%Y").date().isoformat()
                out.append({"day": day, "name": (h.get("description") or "").strip() or None})
            if out:
                return out
        except Exception as e:  # noqa: BLE001
            print(f"Attempt {attempt + 1} failed: {e}")
        time.sleep(5 * (attempt + 1))
    return []


def main() -> int:
    holidays = fetch()
    if not holidays:
        print("::error::Couldn't read NSE's holiday list; the stored list is unchanged.")
        return 1
    url = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/market_holidays"
    key = os.environ["SUPABASE_SERVICE_KEY"]
    rows = [{**h, "exchange": ex} for h in holidays for ex in ("NSE", "BSE")]
    req = urllib.request.Request(
        url,
        data=json.dumps(rows).encode(),
        method="POST",
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        },
    )
    urllib.request.urlopen(req, timeout=30).read()
    years = sorted({h["day"][:4] for h in holidays})
    listed = ", ".join(f"{h['day']} {h['name'] or ''}".strip() for h in holidays)
    print(f"::notice::Market holidays for {', '.join(years)}: {len(holidays)} days stored. {listed}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
