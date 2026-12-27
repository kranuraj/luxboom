"""Results days and IPOs for Today (supabase/market-calendar.sql), from NSE's own site.

Results: companies whose board meets for financial results in the next two weeks, the most traded first.
IPOs: open now, opening soon, and waiting to list. NSE names the listing day only once a stock lists, so
until then it is worked out: the third trading day after the issue closes (SEBI's rule), marked as not
sure. Each IPO also gets its terms, bids and figures (ipo_details.py). Standard library only, and pdftotext
for the prospectuses. Nothing is stored unless every list came back.

Usage: python market_calendar.py [--dry-run]   (dry run: fetch, check and report, store nothing)
"""

from __future__ import annotations

import http.cookiejar
import json
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta

import ipo_details
import live_prices as L

SITE = "https://www.nseindia.in"
HOME = f"{SITE}/market-data/all-upcoming-issues-ipo"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": HOME,
}
AHEAD = 14  # days of results kept
KINDS = {"Equity": False, "EQ": False, "SME": True}  # the rest are debt, REITs and InvITs
LATE = 10  # days an IPO that should have listed is still shown, without a date


def day(text) -> date | None:
    try:
        return datetime.strptime(str(text).strip().title(), "%d-%b-%Y").date()
    except ValueError:
        return None


def prices(text) -> list[float]:
    """"Rs.100 to Rs.106" → [100, 106]; one price → [81]."""
    return [float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*(?:\.\d+)?", str(text or ""))][:2]


def listing_day(close: date, closed: set[date]) -> date:
    """The third trading day after the issue closes."""
    d, left = close, 3
    while left:
        d += timedelta(days=1)
        if d.weekday() < 5 and d not in closed:
            left -= 1
    return d


def results_from(rows: list[dict], today: date, value: dict[str, float]) -> list[list]:
    first: dict[str, tuple[date, str]] = {}
    for r in rows:
        d = day(r.get("date"))
        if d and today <= d <= today + timedelta(days=AHEAD) and "financial result" in str(r.get("purpose")).lower():
            if r["symbol"] not in first or d < first[r["symbol"]][0]:
                first[r["symbol"]] = (d, str(r.get("company") or r["symbol"]).strip())
    out = [[s, name, d.isoformat(), value.get(s)] for s, (d, name) in first.items()]
    return sorted(out, key=lambda r: (-(r[3] or 0), r[0]))


def ipos_from(ahead: list[dict], past: list[dict], today: date, closed: set[date]) -> list[dict]:
    """Every IPO not listed yet (or listing today), the next to list or open first."""
    out: dict[str, dict] = {}
    for r in past + ahead:  # the same IPO in both: the newer list wins
        kind = r.get("securityType") or r.get("series")
        opens, closes = day(r.get("ipoStartDate") or r.get("issueStartDate")), day(r.get("ipoEndDate") or r.get("issueEndDate"))
        if kind not in KINDS or not opens or not closes or not r.get("symbol") or "withdrawn" in f"{r.get('issueType')} {r.get('status')}".lower():
            continue
        given = day(r.get("listingDate"))
        lists = given or listing_day(closes, closed)
        if lists < today:
            if given or lists < today - timedelta(days=LATE):
                continue
            lists = None  # late: NSE hasn't said when
        out[r["symbol"]] = {
            "s": r["symbol"],
            "n": str(r.get("company") or r.get("companyName") or r["symbol"]).strip(),
            "sme": KINDS[kind],
            "open": opens.isoformat(),
            "close": closes.isoformat(),
            "price": prices(r.get("priceRange") or r.get("issuePrice")),
            "lists": lists.isoformat() if lists else None,
            "sure": bool(given),
            "type": r.get("issueType"),
        }
    return sorted(out.values(), key=lambda i: (i["lists"] or "9999", i["sme"], i["s"]))


def rule_check(past: list[dict], closed: set[date], year: int) -> tuple[int, int]:
    """How many of the year's listings came on the day the rule gives, and how many there were."""
    pairs = [(day(r.get("ipoEndDate")), day(r.get("listingDate"))) for r in past if r.get("securityType") in KINDS]
    pairs = [(c, d) for c, d in pairs if c and d and c.year == d.year == year]
    return sum(listing_day(c, closed) == d for c, d in pairs), len(pairs)


def visitor():
    """A visitor to NSE's site: its cookies, and a reader of its lists."""
    web = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    web.open(urllib.request.Request(HOME, headers=HEADERS), timeout=30).read()

    def get(path: str):
        for attempt in range(3):
            try:
                with web.open(urllib.request.Request(f"{SITE}/api/{path}", headers=HEADERS), timeout=30) as r:
                    return json.load(r)
            except Exception:  # noqa: BLE001
                if attempt == 2:
                    raise
                time.sleep(3 * (attempt + 1))

    return get


def fetch() -> dict[str, object]:
    today = datetime.now(L.IST).date()
    span = f"from_date={today:%d-%m-%Y}&to_date={today + timedelta(days=AHEAD):%d-%m-%Y}"
    paths = {
        "results": f"event-calendar?index=equities&{span}",
        "upcoming": "all-upcoming-issues?category=ipo",
        "open": "ipo-current-issue",
        "past": "public-past-issues",
        "holidays": "holiday-master?type=trading",
    }
    for attempt in range(4):
        try:
            get = visitor()
            return {name: get(path) for name, path in paths.items()}
        except Exception as e:  # noqa: BLE001
            print(f"Attempt {attempt + 1} failed: {type(e).__name__}: {str(e)[:150]}")
            time.sleep(10 * (attempt + 1))
    return {}


def traded() -> dict[str, float]:
    """Crore traded in each main-board stock's last session; empty when it can't be had (only the order needs it)."""
    try:
        rows, _ = L.fetch(L.Mcp())
    except Exception as e:  # noqa: BLE001
        print(f"No traded values: {type(e).__name__}")
        return {}
    return {r["symbol"]: round(r["value"], 1) for r in rows if L.SERIES.get(str(r.get("series")), 9) < 3 and isinstance(r.get("value"), (int, float)) and r["value"] > 0}


def refuse(got: dict) -> str:
    """Why this answer isn't stored, or nothing."""
    for name in ("results", "upcoming", "open", "past"):
        if not isinstance(got.get(name), list):
            return f"no {name} list"
    if len(got["past"]) < 500:
        return f"only {len(got['past'])} past IPOs"
    holidays = got.get("holidays")
    return "" if isinstance(holidays, dict) and holidays.get("CM") else "no holiday list"


def main() -> int:
    got = fetch()
    why = refuse(got)
    if why:
        L.note("error", f"Results and IPOs not updated: {why}. The site keeps the last ones.")
        return 1
    now = datetime.now(L.IST)
    today = now.date()
    closed = {d for h in got["holidays"]["CM"] if (d := day(h.get("tradingDate")))}
    results = results_from(got["results"], today, traded())
    ipos = ipos_from(got["upcoming"] + got["open"], got["past"], today, closed)
    dry = "--dry-run" in sys.argv
    before = {} if dry else ipo_details.stored(L.rest)
    try:
        get = visitor()
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(lambda i: ipo_details.add(get, i, before.get(i["s"])), ipos))
    except Exception as e:  # noqa: BLE001
        print(f"No IPO details: {type(e).__name__}")
        ipos = [{**before.get(i["s"], {}), **{k: v for k, v in i.items() if k != "type"}} for i in ipos]
    right, of = rule_check(got["past"], closed, today.year)
    summary = f"{len(results)} results in {AHEAD} days, {len(ipos)} IPOs ahead; the listing-day rule was right for {right} of {of} this year."
    if dry:
        for r in results:
            print("R", r)
        for i in ipos:
            print("I", json.dumps(i))
        L.note("notice", f"Dry run: {summary}")
        return 0
    try:
        L.rest("POST", "market_calendar", {"id": 1, "as_of": now.isoformat(), "results": results, "ipos": ipos})
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
        L.note("warning", "Nothing stored: the table isn't there yet. Run supabase/market-calendar.sql in Supabase.")
        return 0
    L.note("notice", summary)
    return 0


if __name__ == "__main__":
    sys.exit(main())
