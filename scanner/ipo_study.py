"""Collects past IPOs for a study: the bids by investor type, the terms, and how each did after listing.
Prints one JSON line per IPO; stores nothing.

Usage: python ipo_study.py [first year]
"""

from __future__ import annotations

import http.cookiejar
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date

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
    first = int(sys.argv[1]) if len(sys.argv) > 1 else 2021
    web = opener()
    for year in range(first, date.today().year + 1):
        got = get(web, f"NextApi/apiClient/commonApi?functionName=getIPOTrackerSummaryWithDate&fromDate={year}-01-01&toDate={year}-12-31")
        rows = got.get("data") or []
        print("YEAR", year, len(rows), got.get("error", ""))
        for r in rows:
            print("T", json.dumps(r, separators=(",", ":")))
    past = [r for r in get(web, "public-past-issues") if r.get("securityType") in M.KINDS and (d := M.day(r.get("listingDate"))) and d.year >= first]

    def one(part: list[dict]) -> list[str]:
        mine, out = opener(), []
        for r in part:
            sme = M.KINDS[r["securityType"]]
            d = get(mine, f"ipo-detail?symbol={urllib.request.quote(r['symbol'])}&series={'SME' if sme else 'EQ'}")
            info = {i.get("title"): i.get("value") for i in ((d.get("issueInfo") or {}).get("dataList") or [])}
            bids = [[b.get("srNo"), b.get("category"), b.get("noOfSharesOffered"), b.get("noOfsharesBid"), b.get("noOfTime")] for b in d.get("bidDetails") or [] if "(" not in str(b.get("srNo"))]
            out.append("D " + json.dumps({"s": r["symbol"], "sme": sme, "close": r.get("ipoEndDate"), "list": r.get("listingDate"), "price": r.get("issuePrice"), "band": r.get("priceRange"), "type": r.get("issueType"),
                                          "industry": (d.get("metaInfo") or {}).get("industry"), "bids": bids, "info": {k: info.get(k) for k in KEEP}, "error": d.get("error")}, separators=(",", ":")))
            time.sleep(0.15)
        return out

    with ThreadPoolExecutor(4) as pool:
        for lines in pool.map(one, [past[k::4] for k in range(4)]):
            print("\n".join(lines))


if __name__ == "__main__":
    main()
