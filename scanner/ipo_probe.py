"""Shows what NSE's site answers for IPOs and results days. Prints only."""
import collections, http.cookiejar, json, urllib.request
from datetime import datetime
H = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", "Accept": "application/json, text/plain, */*", "Accept-Language": "en-US,en;q=0.9"}
base = "https://www.nseindia.in"
o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
home = base + "/market-data/all-upcoming-issues-ipo"
o.open(urllib.request.Request(home, headers=H), timeout=20).read()
def get(p):
    with o.open(urllib.request.Request(f"{base}/api/{p}", headers={**H, "Referer": home}), timeout=20) as r:
        return json.load(r)
print("== UP", json.dumps(get("all-upcoming-issues?category=ipo")))
P = get("public-past-issues")
print("== TYPES", collections.Counter((r["securityType"]) for r in P), collections.Counter(r["issueType"] for r in P).most_common(8))
def d(s):
    try: return datetime.strptime(s, "%d-%b-%Y")
    except ValueError: return None
print("== FIRST", [(r["symbol"], r["securityType"], r["ipoEndDate"], r["listingDate"], r["priceRange"], r["issuePrice"], r["issueType"]) for r in P[:40]])
L = [(d(r["listingDate"]) - d(r["ipoEndDate"])).days for r in P[:200] if d(r["listingDate"]) and d(r["ipoEndDate"])]
print("== GAP", collections.Counter(L).most_common(8), "future", [(r["symbol"], r["listingDate"]) for r in P if d(r["listingDate"]) and d(r["listingDate"]) > datetime.now()])
E1 = get("event-calendar")
print("== PURPOSE", collections.Counter(r["purpose"] for r in E1).most_common(20), "last", max(d(r["date"]) for r in E1))
print("== RES", [(r["symbol"], r["purpose"], r["date"]) for r in E1 if "esult" in r["purpose"]])
for p in ("event-calendar?index=equities&from_date=27-12-2026&to_date=31-01-2027", "event-calendar?index=equities&from_date=12-10-2026&to_date=16-10-2026", "event-calendar?index=sme", "home-corporate-actions?index=equities", "ipo-active-category?symbol=OSWALCABLE", "ipo-detail?symbol=OSWALCABLE&series=EQ"):
    try:
        x = get(p); rows = x if isinstance(x, list) else x.get("data", x)
        print("==", p, len(rows), json.dumps(rows[:2] if isinstance(rows, list) else rows)[:900])
        if "event" in p: print("== PURPOSE", collections.Counter(r["purpose"] for r in rows).most_common(8), "last", max((d(r["date"]) for r in rows), default=None))
    except Exception as e:  # noqa: BLE001
        print("==", p, repr(e)[:150])
