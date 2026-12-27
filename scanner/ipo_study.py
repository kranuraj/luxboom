"""What NSE publishes about each IPO, as a look before building anything (prints, stores nothing).

Usage: python ipo_study.py
"""

from __future__ import annotations

import http.cookiejar
import json
import urllib.request

import market_calendar as M


def main() -> None:
    web = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    web.open(urllib.request.Request(M.HOME, headers=M.HEADERS), timeout=30).read()

    def get(path: str):
        try:
            with web.open(urllib.request.Request(f"{M.SITE}/api/{path}", headers=M.HEADERS), timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            return f"{type(e).__name__}: {str(e)[:100]}"

    past = get("public-past-issues")
    now = get("ipo-current-issue")
    print("PAST", len(past), json.dumps(past[:2]))
    print("NOW", json.dumps(now)[:900])
    print("TRACKER", json.dumps(get("NextApi/apiClient/GetQuoteApi?functionName=getIPOTrackerSummary"))[:900])
    seen: dict[str, int] = {}
    picks = [(r["symbol"], r.get("series") or "EQ") for r in now[:2]]
    for r in past:  # one main-board and one SME issue from each year
        listed = M.day(r.get("listingDate"))
        kind = r.get("securityType")
        if listed and kind in M.KINDS and seen.get(f"{kind}{listed.year}", 0) < 1:
            seen[f"{kind}{listed.year}"] = 1
            picks.append((r["symbol"], "SME" if M.KINDS[kind] else "EQ"))
    for n, (s, series) in enumerate(picks[:16]):
        for path in ("ipo-detail", "ipo-active-category"):
            print(s, series, path, json.dumps(get(f"{path}?symbol={s}&series={series}"))[: 9000 if n < 1 or n == 3 else 700])


if __name__ == "__main__":
    main()
