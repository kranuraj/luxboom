"""NSE prices every 15 minutes in market hours (supabase/live-prices.sql), from NSE's public MCP server.

Reads every equity and SME stock's latest price and replaces the one stored row. Standard library only.
The scans don't use this. Nothing is stored unless the prices are from today and nearly every stock
came back, so a bad answer never replaces good prices.

Usage: python live_prices.py [--dry-run]   (dry run: fetch and report, store nothing)
"""

from __future__ import annotations

import json
import os
import string
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

URL = "https://mcp.nseindia.in/cmmkt/mcp"
IST = timezone(timedelta(hours=5, minutes=30))
PREFIXES = string.ascii_uppercase + string.digits
TOOLS = ("cm_get_equity_stocks", "cm_get_sme_stocks")
CAP = 500  # most rows one answer holds
# A good answer lists nearly every stock (about 3,600); right after the open many haven't traded yet, so
# fewer have a price from today (about 2,650 at 9:22 am on 23 Dec 2026).
MIN_ROWS = 3000
MIN_STOCKS = 1500
# A stock listed in more than one series: the first of these wins.
SERIES = {"EQ": 0, "BE": 1, "BZ": 2, "SM": 3, "ST": 4, "SZ": 5}


def note(level: str, msg: str) -> None:
    print(f"::{level}::{msg}", flush=True)


class Mcp:
    """The few calls of the MCP protocol this needs (JSON-RPC over HTTP)."""

    def __init__(self) -> None:
        self.headers = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "User-Agent": "mcp-client/1.0"}
        self.n = 0
        start = {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "mcp-client", "version": "1.0"}}
        self.post({"method": "initialize", "params": start, "id": 0})
        self.post({"method": "notifications/initialized"})

    def post(self, body: dict) -> dict | None:
        req = urllib.request.Request(URL, data=json.dumps({"jsonrpc": "2.0", **body}).encode(), headers=self.headers)
        with urllib.request.urlopen(req, timeout=30) as r:
            if r.headers.get("mcp-session-id"):
                self.headers["Mcp-Session-Id"] = r.headers["mcp-session-id"]
            text = r.read().decode()
        if "id" not in body:
            return None
        if not text.lstrip().startswith("{"):  # an event stream: the last data line is the answer
            text = [line[5:] for line in text.splitlines() if line.startswith("data:")][-1]
        return json.loads(text)["result"]

    def stocks(self, tool: str, prefix: str) -> list[dict]:
        for attempt in range(3):
            try:
                self.n += 1
                res = self.post({"method": "tools/call", "params": {"name": tool, "arguments": {"limit": CAP, "symbolFilter": prefix}}, "id": self.n})
                return json.loads(res["content"][0]["text"])["stocks"]
            except Exception:  # noqa: BLE001  (tried again, then given up by the caller)
                if attempt == 2:
                    raise
                time.sleep(2 * (attempt + 1))
        return []


def fetch(source) -> tuple[list[dict], int]:
    """Every stock's row, and how many requests failed. A full answer is split by the next letter."""
    rows: list[dict] = []
    failed = 0
    todo = [(t, p) for t in TOOLS for p in PREFIXES]
    while todo:
        tool, prefix = todo.pop(0)
        try:
            got = source.stocks(tool, prefix)
        except Exception as e:  # noqa: BLE001
            failed += 1
            print(f"{tool} {prefix}: {type(e).__name__}: {str(e)[:150]}")
            continue
        rows += got
        if len(got) >= CAP and len(prefix) < 3:
            todo += [(tool, prefix + c) for c in PREFIXES + "&-"]
    return rows, failed


def compact(rows: list[dict], today: str) -> tuple[dict[str, list[float]], str]:
    """{symbol: [last, change %, high, low, value traded in crore]} for stocks traded today, and the newest
    price's time (IST). The value is left out for SME stocks (sold in large lots) and when NSE gives none."""
    best: dict[str, tuple[int, list[float]]] = {}
    newest = ""
    for r in rows:
        stamp = str(r.get("latestTimestamp") or "")
        rank = SERIES.get(str(r.get("series")))
        if rank is None or not stamp.startswith(today):
            continue
        try:
            last, chg, high, low = (round(float(r[k]), 2) for k in ("lastTradedPrice", "perChange", "highPrice", "lowPrice"))
        except (KeyError, TypeError, ValueError):
            continue
        if not (0 < low <= last <= high):  # not traded yet, or a broken row
            continue
        quote = [last, chg, high, low]
        value = r.get("value")
        if rank < 3 and isinstance(value, (int, float)) and value > 0:
            quote.append(round(value, 1))
        newest = max(newest, stamp)
        sym = r["symbol"]
        if sym not in best or rank < best[sym][0]:
            best[sym] = (rank, quote)
    return {s: v for s, (_, v) in sorted(best.items())}, newest


def refuse(rows: int, prices: int, failed: int) -> str:
    """Why this answer isn't stored, or nothing."""
    if failed > 3:
        return f"{failed} requests failed"
    if rows < MIN_ROWS:
        return f"only {rows} stocks listed"
    return f"only {prices} stocks with a price from today" if prices < MIN_STOCKS else ""


def rest(method: str, path: str, body=None):
    key = os.environ["SUPABASE_SERVICE_KEY"]
    req = urllib.request.Request(
        os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/" + path,
        data=None if body is None else json.dumps(body, separators=(",", ":")).encode(),
        headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"},
        method=method,
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        text = r.read()
    return json.loads(text) if text else None


def main() -> int:
    dry = "--dry-run" in sys.argv
    now = datetime.now(IST)
    today = now.date().isoformat()
    began = time.time()
    try:
        rows, failed = fetch(Mcp())
        prices, newest = compact(rows, today)
        why = refuse(len(rows), len(prices), failed)
    except Exception as e:  # noqa: BLE001
        rows, failed, prices, newest, why = [], 0, {}, "", f"{type(e).__name__}: {str(e)[:200]}"
    print(f"{len(rows)} rows, {len(prices)} prices, newest {newest or 'none'}, now {now:%H:%M:%S} IST, {time.time() - began:.0f} s, {failed} failed")
    if dry:
        note("notice" if not why else "warning", f"Dry run: {why or 'would be stored'}.")
        return 0
    if why:
        note("warning", f"Prices not updated: {why}. The site keeps the last ones.")
        # One failed run a day at most (it opens an issue): the last run, when nothing came in all day.
        if now.strftime("%H:%M") < "15:30":
            return 0
        stored = rest("GET", "live_prices?select=day") or []
        return 0 if stored and stored[0]["day"] == today else 1
    if failed:  # a few letters missing: their stocks keep today's earlier price
        old = rest("GET", "live_prices?select=day,prices") or []
        if old and old[0]["day"] == today:
            prices = {**old[0]["prices"], **prices}
    as_of = datetime.strptime(newest, "%Y-%m-%d %H:%M:%S").replace(tzinfo=IST).isoformat()
    rest("POST", "live_prices", {"id": 1, "day": today, "as_of": as_of, "stocks": len(prices), "prices": prices, "updated_at": now.isoformat()})
    note("notice", f"Prices: {len(prices)} NSE stocks as of {newest[11:16]} IST.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
