"""Times the reads the website makes when the screener opens, and their sizes (for slow-loading checks)."""

import json
import os
import time
import urllib.request
from datetime import date, timedelta

URL = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/"
KEY = os.environ["SUPABASE_SERVICE_KEY"]


def get(path: str, extra: dict | None = None):
    req = urllib.request.Request(URL + path, headers={"apikey": KEY, "Authorization": f"Bearer {KEY}", "Accept-Encoding": "identity", **(extra or {})})
    t = time.time()
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read()
        rng = r.headers.get("content-range")
    return (time.time() - t) * 1000, len(body), rng


since = (date.today() - timedelta(days=90)).isoformat()
cols = "symbol,name,signal_type,signal_date,green_dot_date,dot_shade,ema_order,close,rvol,listed_on,dot_close,adr_pct,rsi,channel_dev,from_high52"
checks = [
    ("settings", "settings?select=key,value", None),
    ("holidays", "market_holidays?select=day,name&exchange=eq.NSE&order=day&limit=60", None),
    ("feed_meta", "feed_meta?select=updated_at,status", None),
    ("signals count", f"signals?select=symbol&exchange=eq.NSE&signal_date=gte.{since}", {"Prefer": "count=exact", "Range": "0-0"}),
    ("signals page 1", f"signals?select={cols}&exchange=eq.NSE&signal_date=gte.{since}&order=signal_date.desc,symbol.asc,signal_type.asc&offset=0&limit=1000", None),
    ("signals page 5", f"signals?select={cols}&exchange=eq.NSE&signal_date=gte.{since}&order=signal_date.desc,symbol.asc,signal_type.asc&offset=4000&limit=1000", None),
    ("theme_feed", "theme_feed?select=data&exchange=eq.NSE", None),
    ("rs_daily (tab)", "rs_daily?select=*&exchange=eq.NSE&order=day.desc,ts.desc.nullslast&limit=3000", None),
    ("fno", "fno_stocks?select=symbol", None),
]
total = 0
for name, path, extra in checks:
    try:
        ms, size, rng = get(path, extra)
        total += size
        print(f"::notice::{name}: {ms:.0f} ms, {size / 1024:.0f} KB" + (f", rows {rng}" if rng else ""))
    except Exception as e:  # noqa: BLE001
        print(f"::warning::{name}: {e}")
print(f"::notice::Total uncompressed: {total / 1024:.0f} KB")
