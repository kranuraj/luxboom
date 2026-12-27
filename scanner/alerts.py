"""Members' alerts (supabase/alerts.sql), checked at the end of each scan, TradingView's way: the
latest price against a value, a drawn line or channel, an EMA, or a move over a few days. A fired
alert writes a log entry; the site shows it as a pop-up and in the Alerts panel. Only stocks that
someone has an alert on are read. Never fails the scan.

Usage: python alerts.py
"""

from __future__ import annotations

import os
import sys
from datetime import date, datetime, timedelta, timezone

import requests

import push

URL = os.environ["SUPABASE_URL"].rstrip("/")
KEY = os.environ["SUPABASE_SERVICE_KEY"]
HEAD = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
DAY_MS = 86_400_000

WORDS = {
    "crossing": "crossed",
    "crossing_up": "crossed up",
    "crossing_down": "crossed down",
    "greater": "is above",
    "less": "is below",
    "entering": "entered",
    "exiting": "exited",
    "inside": "is inside",
    "outside": "is outside",
    "moving_up": "moved up",
    "moving_down": "moved down",
    "moving_up_pct": "moved up",
    "moving_down_pct": "moved down",
}


def log(msg: str) -> None:
    print(msg, flush=True)


def get(path: str) -> list[dict]:
    out: list[dict] = []
    start = 0
    while True:
        r = requests.get(f"{URL}/rest/v1/{path}", headers={**HEAD, "Range": f"{start}-{start + 999}"}, timeout=60)
        r.raise_for_status()
        page = r.json()
        out.extend(page)
        if len(page) < 1000:
            return out
        start += 1000


def shut_out() -> set[str]:
    """Members without access now (ended, removed or waiting): their alerts wait, and fire again once renewed."""
    today = (datetime.now(timezone.utc) + timedelta(hours=5, minutes=30)).date().isoformat()  # India's date
    return {
        p["id"]
        for p in get("profiles?is_admin=eq.false&select=id,status,expires_at&order=id")
        if p.get("status") != "approved" or (p.get("expires_at") and p["expires_at"] < today)
    }


def send(method: str, path: str, body=None, upsert: bool = False) -> None:
    prefer = "return=minimal" + (",resolution=merge-duplicates" if upsert else "")
    requests.request(method, f"{URL}/rest/v1/{path}", headers={**HEAD, "Prefer": prefer}, json=body, timeout=60).raise_for_status()


def candles(exchange: str, symbol: str, long: bool) -> dict[str, list[float]] | None:
    """Daily candles, oldest first (the last ~4 quarters; all stored ones when an EMA needs them)."""
    q = f"chart_candles?exchange=eq.{exchange}&symbol=eq.{requests.utils.quote(symbol)}&select=period,days,high,low,close&order=period.desc"
    rows = get(q if long else q + "&limit=4")
    if not rows:
        return None
    rows.reverse()
    out: dict[str, list[float]] = {"t": [], "high": [], "low": [], "close": []}
    for r in rows:
        for k, d in enumerate(r["days"]):
            c = r["close"][k]
            if c is None:
                continue
            out["t"].append(d * DAY_MS)
            out["close"].append(float(c))
            out["high"].append(float(r["high"][k] if r["high"][k] is not None else c))
            out["low"].append(float(r["low"][k] if r["low"][k] is not None else c))
    return out if len(out["close"]) >= 2 else None


def ema(values: list[float], period: int) -> list[float]:
    k = 2 / (period + 1)
    out: list[float] = []
    for v in values:
        out.append(v if not out else out[-1] + k * (v - out[-1]))
    return out


def level(target: dict, c: dict, back: int = 0) -> float | None:
    """The target's value at the last candle (back=1: the one before)."""
    kind = target.get("type")
    i = len(c["close"]) - 1 - back
    if kind == "value":
        return float(target["value"])
    if kind == "line":
        t1, v1, t2, v2 = (float(target[k]) for k in ("t1", "v1", "t2", "v2"))
        if t2 == t1:
            return v1
        return v1 + (v2 - v1) * (c["t"][i] - t1) / (t2 - t1)
    if kind == "ema":
        e = ema(c["close"], int(target["period"]))
        return e[i]
    return None


def check(a: dict, c: dict, prev_price: float | None) -> tuple[bool, float, str]:
    """(fired, price, what it was compared with). Without prev_price: yesterday's close."""
    cond, target = a["condition"], a["target"]
    price = c["close"][-1]
    prev = prev_price if prev_price is not None else c["close"][-2]
    if cond.startswith("moving"):
        bars = max(1, min(250, int(target.get("bars", 1))))
        amount = float(target.get("amount", 0))
        base = c["close"][max(0, len(c["close"]) - 1 - bars)]
        move = price - base
        if cond.endswith("_pct"):
            move = move / base * 100 if base else 0
        up = cond.startswith("moving_up")
        fired = move >= amount if up else -move >= amount
        unit = "%" if cond.endswith("_pct") else ""
        return fired, price, f"{amount:g}{unit} in {bars} day{'s' if bars > 1 else ''}"
    if target.get("type") == "channel":
        hi_now, lo_now = level(target["upper"], c), level(target["lower"], c)
        hi_prev, lo_prev = level(target["upper"], c, 1), level(target["lower"], c, 1)
        if None in (hi_now, lo_now, hi_prev, lo_prev):
            return False, price, ""
        hi_now, lo_now = max(hi_now, lo_now), min(hi_now, lo_now)
        hi_prev, lo_prev = max(hi_prev, lo_prev), min(hi_prev, lo_prev)
        inside_now = lo_now <= price <= hi_now
        inside_prev = lo_prev <= prev <= hi_prev
        fired = {
            "entering": inside_now and not inside_prev,
            "exiting": inside_prev and not inside_now,
            "inside": inside_now,
            "outside": not inside_now,
        }.get(cond, False)
        return fired, price, f"the channel {lo_now:,.2f}–{hi_now:,.2f}"
    now = level(target, c)
    before = level(target, c, 1) if prev_price is None else now
    if now is None or before is None:
        return False, price, ""
    fired = {
        "crossing": (prev - before) * (price - now) < 0 or (prev != before and price == now),
        "crossing_up": prev <= before and price > now,
        "crossing_down": prev >= before and price < now,
        "greater": price > now,
        "less": price < now,
    }.get(cond, False)
    kind = target.get("type")
    what = f"EMA {target.get('period')} ({now:,.2f})" if kind == "ema" else f"the line ({now:,.2f})" if kind == "line" else f"{now:,.2f}"
    return fired, price, what


def run(a: dict, lists: dict, data, done: set, today: str) -> list[dict]:
    """Checks one alert, saves what fired and then the alert itself. Returns its log entries."""
    long = a["target"].get("type") == "ema" or any(isinstance(v, dict) and v.get("type") == "ema" for v in a["target"].values())
    stock = a["scope"] == "stock"
    stocks = [(a["exchange"], a["symbol"])] if stock else lists.get(a["user_id"], [])
    logs: list[dict] = []
    last_price = None
    # A stock alert compares with the price it last saw, saved when it was made. If that is missing, this
    # scan only notes the price: yesterday's close would count a crossing from before the alert existed.
    # A watch list alert compares with the previous close.
    prev = a.get("last_price") if stock else None
    note_only = stock and prev is None and a["condition"] in ("crossing", "crossing_up", "crossing_down", "entering", "exiting")
    for ex, sym in stocks:
        if a["trigger"] == "daily" and (a["id"], ex, sym) in done:
            continue
        c = data(ex, sym, long)
        if not c:
            continue
        try:
            fired, price, what = check(a, c, float(prev) if prev is not None else None)
        except (KeyError, TypeError, ValueError):
            continue
        last_price = price
        if fired and not note_only:
            msg = f"{sym} {WORDS[a['condition']]} {what}" if what else f"{sym} {WORDS[a['condition']]}"
            if a.get("message"):
                msg += f": {a['message']}"
            logs.append({"user_id": a["user_id"], "alert_id": a["id"], "exchange": ex, "symbol": sym, "message": msg[:600], "price": round(price, 4)})
    # The log first: if it can't be saved, the alert stays as it was and fires on the next scan.
    for start in range(0, len(logs), 200):
        send("POST", "alert_log", logs[start : start + 200])
    patch: dict = {}
    if stock and last_price is not None:
        patch["last_price"] = last_price
    if logs:
        patch["last_fired"] = today
        if a["trigger"] == "once":
            patch["active"] = False
    if patch:
        try:
            send("PATCH", f"alerts?id=eq.{a['id']}", patch)
        except requests.RequestException as e:
            log(f"Alert {a['id']} fired but not updated ({e}).")
    return logs


def main() -> int:
    # The push key goes out first, so members can turn notifications on before any alert fires.
    try:
        priv, public_key = push.keys(KEY)
        push.publish(get, send, public_key)
    except Exception as e:  # noqa: BLE001
        priv = None
        log(f"Push key not published ({e})")
    try:
        alerts = get("alerts?active=eq.true&select=*")
    except requests.HTTPError as e:
        log(f"Alerts not readable ({e}); run supabase/alerts.sql.")
        return 0
    if not alerts:
        log("No active alerts.")
        return 0
    closed = shut_out()
    alerts = [a for a in alerts if a["user_id"] not in closed]
    now = datetime.now(timezone.utc)
    today = date.today().isoformat()
    live: list[dict] = []
    for a in alerts:
        if a.get("expires_at") and datetime.fromisoformat(a["expires_at"].replace("Z", "+00:00")) <= now:
            send("PATCH", f"alerts?id=eq.{a['id']}", {"active": False})
        elif a["scope"] == "stock" and a["trigger"] == "daily" and a.get("last_fired") == today:
            continue
        else:
            live.append(a)
    # Watch list alerts: every stock on that member's watch list(s).
    lists: dict[str, list[tuple[str, str]]] = {}
    users = {a["user_id"] for a in live if a["scope"] == "watchlist"}
    for u in users:
        lists[u] = [(r["exchange"], r["symbol"]) for r in get(f"watchlist_items?user_id=eq.{u}&select=exchange,symbol") if r["exchange"] in ("NSE", "BSE")]
    # Once a day means once per stock on a watch list alert: the ones already logged today are skipped.
    done: set[tuple[str, str, str]] = set()
    if any(a["scope"] == "watchlist" and a["trigger"] == "daily" and a.get("last_fired") == today for a in live):
        done = {(r["alert_id"], r["exchange"], r["symbol"]) for r in get(f"alert_log?fired_at=gte.{today}T00:00:00Z&select=alert_id,exchange,symbol&order=id")}
    cache: dict[tuple[str, str, bool], dict | None] = {}

    def data(ex: str, sym: str, long: bool) -> dict | None:
        k = (ex, sym, long)
        if k not in cache:
            cache[k] = candles(ex, sym, long)
        return cache[k]

    logs: list[dict] = []
    fired_n = failed = 0
    for a in live:
        # One alert's trouble doesn't stop the rest; an alert not updated here is checked again next scan.
        try:
            mine = run(a, lists, data, done, today)
        except requests.RequestException as e:
            failed += 1
            log(f"Alert {a['id']} not finished ({e}); the next scan tries again.")
            continue
        logs += mine
        fired_n += bool(mine)
    log(f"{len(live)} alerts checked, {fired_n} fired ({len(logs)} log entries), {failed} failed.")
    if priv is not None:
        try:
            push.deliver(get, send, priv, logs, log)
        except Exception as e:  # noqa: BLE001 - before supabase/push.sql, or any push problem
            log(f"Push not sent ({e})")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # noqa: BLE001 - an alert problem must never fail the scan
        log(f"Alert check failed: {e}")
        sys.exit(0)
