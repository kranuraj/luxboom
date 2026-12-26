"""Shows what NSE's site answers for IPOs and results days. Prints only."""
import http.cookiejar, json, urllib.request
H = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", "Accept": "application/json, text/plain, */*", "Accept-Language": "en-US,en;q=0.9"}
for base in ("https://www.nseindia.in", "https://www.nseindia.com"):
    o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    home = base + "/market-data/all-upcoming-issues-ipo"
    try:
        r = o.open(urllib.request.Request(home, headers=H), timeout=20); print("HOME", base, r.status, r.url, len(r.read()))
    except Exception as e:  # noqa: BLE001
        print("HOME", base, repr(e)[:200])
    for p in ("all-upcoming-issues?category=ipo", "ipo-current-issue", "public-past-issues", "new-listing-today", "event-calendar", "corporate-board-meetings?index=equities", "holiday-master?type=trading"):
        try:
            with o.open(urllib.request.Request(f"{base}/api/{p}", headers={**H, "Referer": home}), timeout=20) as r:
                t = r.read().decode("utf-8", "replace")
            try:
                d = json.loads(t); rows = d if isinstance(d, list) else next((v for v in d.values() if isinstance(v, list)), [])
                print("==", p, len(rows), json.dumps(rows[:3])[:1500])
            except ValueError:
                print("==", p, "not json", len(t), t[:150])
        except Exception as e:  # noqa: BLE001
            print("==", p, repr(e)[:200])
