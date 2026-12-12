"""Splits and bonuses for the chart's S markers (supabase/splits.sql): each NSE stock's full record
back to its listing, from Yahoo (free, no key). Yahoo lists a bonus as a split (a 1:1 bonus is 2 for 1).
Nothing here changes the scan or its signals.

Modes:
  probe   print the record for a few stocks, write nothing (checks the source still works)
  all     every stock with chart candles; replaces each stock's record
  check   every stored chart against that record: a split or bonus still showing as a price jump in the
          older history marks the stock for a rebuild (chart_history.py stale, Sundays); jumps in the
          scan's candles, and big overnight jumps with no split on record (demergers, rights), are listed
          in the run's summary to look at by hand

Usage: python splits.py probe|all|check [NSE|BSE]
"""

from __future__ import annotations

import gzip
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import requests
import yfinance as yf

PROBE = ["ANGELONE", "BAJFINANCE", "RELIANCE", "TCS", "INFY"]
SUFFIX = {"NSE": ".NS", "BSE": ".BO"}
EPOCH = date(1970, 1, 1)
# A day's open this far from the last close, with no split on record, is listed for a look.
BIG_GAP = 0.45


def log(msg: str) -> None:
    print(msg, flush=True)


def record(sym: str, exchange: str = "NSE") -> list[tuple[str, float]]:
    """(ex-date, new shares per old one), oldest first."""
    s = yf.Ticker(f"{sym}{SUFFIX[exchange]}").splits
    if s is None or not len(s):
        return []
    return [(ix.date().isoformat(), round(float(v), 6)) for ix, v in s.items() if float(v) > 0 and float(v) != 1]


def summary(lines: list[str]) -> None:
    """The run's summary page on GitHub (and the log)."""
    for line in lines:
        log(line)
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")


def jumps(series: dict) -> list[tuple[date, float]]:
    """(day, last close / that day's open) for each candle."""
    out = []
    days, opens, closes = series["days"], series["open"], series["close"]
    for i in range(1, len(days)):
        o, c = opens[i], closes[i - 1]
        if o and c and o > 0 and c > 0:
            out.append((EPOCH + timedelta(days=days[i]), c / o))
    return out


def real_jumps(moves: list[tuple[date, float]]) -> list[tuple[date, float]]:
    """Big jumps, leaving out one-day bad prices (a jump undone the next day)."""
    out = []
    for k, (d, m) in enumerate(moves):
        if not (m > 1 + BIG_GAP or m < 1 / (1 + BIG_GAP)):
            continue
        nxt = moves[k + 1][1] if k + 1 < len(moves) else 1.0
        prv = moves[k - 1][1] if k > 0 else 1.0
        if abs(m * nxt - 1) < 0.2 or abs(m * prv - 1) < 0.2:
            continue
        out.append((d, m))
    return out


def unadjusted(moves: list[tuple[date, float]], day: date, ratio: float) -> bool:
    """True when the price still jumps by about the split's ratio on its ex-date (a few days' slack)."""
    if ratio < 1.15 and ratio > 1 / 1.15:
        return False  # too small to tell from an ordinary move
    for d, m in moves:
        if abs((d - day).days) <= 4 and abs(m / ratio - 1) < 0.12:
            return True
    return False


def adjust_candles(exchange: str, sym: str, events: list[tuple[date, float]], url: str, head: dict) -> bool:
    """Scales the stored chart candles before each missed ex-date by its ratio (volumes the other way),
    as the scan does for the splits it catches. Only quarters that hold earlier candles are rewritten."""
    import hashlib  # noqa: PLC0415

    from chart_history import rest  # noqa: PLC0415

    q = requests.utils.quote(sym, safe="")
    try:
        rows = rest(f"chart_candles?exchange=eq.{exchange}&symbol=eq.{q}&select=period,days,open,high,low,close,volume")
        for row in rows:
            changed = False
            for i, n in enumerate(row["days"]):
                day = EPOCH + timedelta(days=n)
                f = 1.0
                for d, r in events:
                    # The candle sits before the jump: find the jump's exact day near the recorded date.
                    if day < d - timedelta(days=4) or (day < d + timedelta(days=4) and jump_after(rows, n, r)):
                        f *= r
                if f != 1.0:
                    for k in ("open", "high", "low", "close"):
                        if row[k][i] is not None:
                            row[k][i] = round(row[k][i] / f, 4)
                    if row["volume"][i] is not None:
                        row["volume"][i] = round(row["volume"][i] * f)
                    changed = True
            if changed:
                body = {k: row[k] for k in ("days", "open", "high", "low", "close", "volume")}
                body["hash"] = hashlib.sha1(json.dumps(body, separators=(",", ":")).encode()).hexdigest()
                requests.patch(
                    f"{url}/rest/v1/chart_candles?exchange=eq.{exchange}&symbol=eq.{q}&period=eq.{row['period']}",
                    headers={**head, "Content-Type": "application/json", "Prefer": "return=minimal"},
                    json=body,
                    timeout=60,
                ).raise_for_status()
        return True
    except Exception as e:  # noqa: BLE001
        log(f"  {sym}: candles not adjusted ({e})")
        return False


def jump_after(rows: list[dict], n: int, ratio: float) -> bool:
    """True when the candle on day n is the last one before a jump of about `ratio` (close → next open)."""
    seq = sorted((d, o, c) for r in rows for d, o, c in zip(r["days"], r["open"], r["close"]))
    for k in range(len(seq) - 1):
        if seq[k][0] == n:
            c, o = seq[k][2], seq[k + 1][1]
            if c and o and abs((c / o) / ratio - 1) < 0.12:
                return True
            # Not the last candle before the jump: is a later candle (still before the ex-date) the one?
            return any(seq[j][2] and seq[j + 1][1] and abs((seq[j][2] / seq[j + 1][1]) / ratio - 1) < 0.12 for j in range(k + 1, min(k + 6, len(seq) - 1)))
    return False


def check(exchange: str, url: str, head: dict) -> int:
    from chart_history import BUCKET, chart_symbols, key, rest  # noqa: PLC0415

    record_of: dict[str, list[tuple[date, float]]] = {}
    for r in rest(f"splits?exchange=eq.{exchange}&select=symbol,day,ratio&order=symbol,day"):
        record_of.setdefault(r["symbol"], []).append((date.fromisoformat(r["day"]), float(r["ratio"])))
    stocks = chart_symbols(exchange)
    log(f"{exchange}: {len(stocks)} charts, {len(record_of)} with splits or bonuses on record")
    stale, recent, odd = [], [], []

    def moves_of(sym: str) -> tuple[str, list, list] | None:
        try:
            rows = rest(f"chart_candles?exchange=eq.{exchange}&symbol=eq.{requests.utils.quote(sym, safe='')}&select=days,open,close&order=period")
            recent_moves = jumps({k: [v for r in rows for v in r[k]] for k in ("days", "open", "close")})
            older_moves: list[tuple[date, float]] = []
            res = requests.get(f"{url}/storage/v1/object/{BUCKET}/{exchange}/{key(sym)}.json.gz", headers=head, timeout=60)
            if res.ok and res.content:
                raw = res.content
                body = json.loads(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)
                older_moves = jumps(body)
            return sym, recent_moves, older_moves
        except Exception as e:  # noqa: BLE001
            log(f"  {sym}: not checked ({e})")
            return None

    # Many charts at once: the time goes in waiting for the network.
    with ThreadPoolExecutor(max_workers=16) as pool:
        for k, got in enumerate(pool.map(moves_of, stocks), 1):
            if k % 500 == 0:
                log(f"  {k}/{len(stocks)}")
            if got is None:
                continue
            sym, recent_moves, older_moves = got
            events = record_of.get(sym, [])
            if any(unadjusted(older_moves, d, r) for d, r in events):
                stale.append(sym)
            bad = [(d, r) for d, r in events if unadjusted(recent_moves, d, r)]
            if bad:
                fixed = adjust_candles(exchange, sym, bad, url, head)
                recent.append(f"{sym} ({', '.join(d.isoformat() for d, _ in bad)}{'' if fixed else ', not fixed'})")
            # A jump matching all the splits since it (stored candles older than the scan's window that were
            # never rescaled for later splits): fixed the same way, as one event on that day.
            seams = []
            for d, m in real_jumps(recent_moves):
                later = [r for x, r in events if x > d + timedelta(days=4)]
                if later and not any(abs((d - x).days) <= 4 for x, _ in events):
                    total = 1.0
                    for r in later:
                        total *= r
                    if abs(m / total - 1) < 0.12:
                        seams.append((d, m))
            if seams:
                fixed = adjust_candles(exchange, sym, seams, url, head)
                recent.append(f"{sym} ({', '.join(d.isoformat() for d, _ in seams)}, older candles{'' if fixed else ', not fixed'})")
            known = {d for d, _ in events} | {d for d, _ in seams}
            for d, m in real_jumps(recent_moves) + real_jumps(older_moves):
                if not any(abs((d - x).days) <= 4 for x in known):
                    odd.append(f"{sym} {d.isoformat()} ({m:.2f}×)")
    if stale:
        requests.post(
            f"{url}/rest/v1/chart_history_stale",
            headers={**head, "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"},
            json=[{"exchange": exchange, "symbol": s} for s in stale],
            timeout=60,
        ).raise_for_status()
    summary(
        [
            f"## {exchange} splits and bonuses check",
            f"- Older history still unadjusted: **{len(stale)}** (marked for Sunday's rebuild){': ' + ', '.join(stale[:60]) if stale else ''}",
            f"- Chart candles (last 3 years) that were unadjusted, now fixed: **{len(recent)}**{': ' + ', '.join(recent[:60]) if recent else ''}",
            f"- Big jumps with no split on record (demergers, rights; look by hand): **{len(odd)}**",
            *[f"  - {o}" for o in odd[:80]],
        ]
    )
    return 0


def main() -> int:
    mode = (sys.argv[1:] + ["probe"])[0]
    exchange = (sys.argv[2:] + ["NSE"])[0]
    if exchange not in SUFFIX:
        print(__doc__)
        return 2
    if mode == "probe":
        for s in PROBE:
            log(f"{s}: {record(s, exchange)}")
        return 0
    if mode == "check":
        url = os.environ["SUPABASE_URL"].rstrip("/")
        k = os.environ["SUPABASE_SERVICE_KEY"]
        return check(exchange, url, {"apikey": k, "Authorization": f"Bearer {k}"})
    if mode != "all":
        print(__doc__)
        return 2
    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_KEY"]
    head = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    from chart_history import chart_symbols  # noqa: PLC0415

    symbols = chart_symbols(exchange)
    log(f"{len(symbols)} {exchange} stocks")
    found = failed = 0
    for k, sym in enumerate(symbols, 1):
        try:
            rows = record(sym, exchange)
        except Exception as e:  # noqa: BLE001
            log(f"  {sym}: Yahoo failed ({e})")
            rows = None
        if rows is not None:
            found += bool(rows)
            try:
                # Replace the stock's record; the symbol goes as a query parameter so M&M is encoded.
                requests.delete(f"{url}/rest/v1/splits", params={"exchange": f"eq.{exchange}", "symbol": f"eq.{sym}"}, headers=head, timeout=60).raise_for_status()
                if rows:
                    body = [{"exchange": exchange, "symbol": sym, "day": d, "ratio": r} for d, r in rows]
                    requests.post(f"{url}/rest/v1/splits", headers=head, json=body, timeout=60).raise_for_status()
            except requests.RequestException as e:
                failed += 1
                log(f"  {sym}: not saved ({e})")
        else:
            failed += 1
        if k % 100 == 0:
            log(f"  {k}/{len(symbols)}: {found} with splits or bonuses")
        time.sleep(0.2)
    log(f"Done: {found} of {len(symbols)} stocks have splits or bonuses; {failed} failed.")
    return 1 if failed > 50 else 0


if __name__ == "__main__":
    raise SystemExit(main())
