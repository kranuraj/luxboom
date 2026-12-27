"""Collects past IPOs for a study: the bids by investor type, the terms, and how each did after listing.
Prints one JSON line per IPO; stores nothing.

Usage: python ipo_study.py FIRST_YEAR LAST_YEAR
"""

from __future__ import annotations

import http.cookiejar
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import market_calendar as M

KEEP = ("Issue Size", "Issue Type", "Price Range", "Face Value", "Bid Lot", "Book Running Lead Managers", "Ratios / Basis of Issue Price")


def opener():
    web = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    web.open(urllib.request.Request(M.HOME, headers=M.HEADERS), timeout=30).read()
    return web


def get(web, path: str):
    for attempt in range(3):
        try:
            with web.open(urllib.request.Request(f"{M.SITE}/api/{path}", headers=M.HEADERS), timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            why = f"{type(e).__name__}: {str(e)[:80]}"
            time.sleep(2 * (attempt + 1))
    return {"error": why}


def main() -> None:
    first, last = int(sys.argv[1]), int(sys.argv[2])
    web = opener()
    for year in range(first, last + 1):
        got = get(web, f"NextApi/apiClient/commonApi?functionName=getIPOTrackerSummaryWithDate&fromDate={year}-01-01&toDate={year}-12-31")
        rows = got.get("data") or []
        print("YEAR", year, len(rows), got.get("error", ""))
        for r in rows:
            print("T", json.dumps(r, separators=(",", ":")))
    past = [r for r in get(web, "public-past-issues") if M.KINDS.get(r.get("securityType")) is False and (d := M.day(r.get("listingDate"))) and first <= d.year <= last]

    def one(part: list[dict]) -> None:
        mine = opener()
        for r in part:
            sme = M.KINDS[r["securityType"]]
            d = get(mine, f"ipo-detail?symbol={urllib.request.quote(r['symbol'])}&series={'SME' if sme else 'EQ'}")
            info = {i.get("title"): i.get("value") for i in ((d.get("issueInfo") or {}).get("dataList") or [])}
            bids = [[b.get("srNo"), b.get("category"), b.get("noOfSharesOffered"), b.get("noOfsharesBid"), b.get("noOfTime")] for b in d.get("bidDetails") or [] if "(" not in str(b.get("srNo"))]
            more = get(mine, f"ipo-active-category?symbol={urllib.request.quote(r['symbol'])}&series={'SME' if sme else 'EQ'}")
            bids = [[b.get("srNo"), b.get("category"), b.get("noOfShareOffered"), b.get("noOfSharesBid"), b.get("noOfTotalMeant")] for b in (more.get("dataList") or [])[1:] if "(" not in str(b.get("srNo"))]
            print("D " + json.dumps({"s": r["symbol"], "sme": sme, "close": r.get("ipoEndDate"), "list": r.get("listingDate"), "price": r.get("issuePrice"), "band": r.get("priceRange"), "type": r.get("issueType"),
                                          "industry": (d.get("metaInfo") or {}).get("industry"), "bids": bids, "info": {k: info.get(k) for k in KEEP}, "error": d.get("error")}, separators=(",", ":")), flush=True)
            time.sleep(0.15)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(one, [past[k::4] for k in range(4)]))


if __name__ == "__main__":
    main()
