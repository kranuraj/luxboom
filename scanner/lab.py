"""The Lab: a forward test of the Themes tab's picks (admin only).

Every after-close scan records what the Themes tab picked that day (themes under each lens, and the
stocks in Setups and Early), then fills in what happened next: returns after 1, 3, 5, 10 and 20
sessions, the same against Nifty, and for stocks the best and worst move along the way.

A theme is measured as its basket: the equal-weighted average return of its stocks. Each day also gets
a baseline pick (all theme stocks), so every lens can be judged on whether it beat the average.
Past days are back-filled from theme_history for the lenses it can rebuild (Strongest, Rising, Move).
"""

from __future__ import annotations

import math
from typing import Any

HORIZONS = (1, 3, 5, 10, 20)
TOP = 5
STATES_UP = ("leading", "emerging")


def _ok(x: float | None) -> bool:
    return x is not None and not (isinstance(x, float) and math.isnan(x))


# ── Today's picks ──────────────────────────────────────────────────────────────


def _theme_pick(day: str, lens: str, t: dict, rank: int, mood: str | None) -> dict:
    return {
        "day": day,
        "kind": "theme",
        "lens": lens,
        "key": t["id"],
        "label": t["name"],
        "rank": rank,
        "members": [s["symbol"] for s in t.get("stocks", [])],
        "context": {
            "score": t.get("score"),
            "rank": t.get("rank"),
            "rising": (t["score"] - t["scoreW"]) if t.get("scoreW") is not None else None,
            "state": t.get("state"),
            "breadth50": t.get("breadth50"),
            "rsM": (t.get("rs") or {}).get("m"),
            "retW": (t.get("ret") or {}).get("w"),
            "fit": t.get("fit"),
            "count": len(t.get("stocks", [])),
            "ignition": bool((t.get("ignition") or {}).get("on")),
            "mood": mood,
        },
    }


def _stock_pick(day: str, lens: str, s: dict, t: dict, rank: int, mood: str | None, why: str | None = None) -> dict:
    return {
        "day": day,
        "kind": "stock",
        "lens": lens,
        "key": s["symbol"],
        "label": s.get("name") or s["symbol"],
        "rank": rank,
        "members": [s["symbol"]],
        "context": {
            "theme": t["name"],
            "themeState": t.get("state"),
            "themeScore": t.get("score"),
            "why": why,
            "fit": s.get("fit"),
            "rsi": s.get("rsi"),
            "adr": s.get("adr"),
            "rvol": s.get("rvol"),
            "rsHigh": bool(s.get("rsHigh")),
            "tight": bool(s.get("tight")),
            "entry": s.get("close"),
            "mood": mood,
        },
    }


def _theme_why(t: dict) -> str | None:
    """Same as the Themes tab's Early list (components/Themes.tsx, themeWhy)."""
    b = t.get("badges") or {}
    if b.get("jumper"):
        return "Rank jumper"
    if b.get("accum"):
        return "Accumulating"
    if t.get("state") == "emerging":
        return "Emerging"
    return None


def picks_for(feed: dict) -> list[dict]:
    """Everything the Themes tab picked on the feed's day, as Lab rows."""
    day = feed["asOf"]
    themes = feed.get("themes") or []
    mood = ((feed.get("market") or {}).get("mood") or {}).get("zone")
    rows: list[dict] = []

    def top(lens: str, key) -> None:
        ranked = sorted([t for t in themes if key(t) is not None], key=lambda t: -key(t))[:TOP]
        rows.extend(_theme_pick(day, lens, t, i + 1, mood) for i, t in enumerate(ranked))

    top("strongest", lambda t: -t["rank"])
    top("rising", lambda t: (t["score"] - t["scoreW"]) if t.get("scoreW") is not None else None)
    top("fit", lambda t: (t.get("fit") or 0) / len(t["stocks"]) if t.get("stocks") else None)
    top("move_w", lambda t: (t.get("ret") or {}).get("w"))
    top("move_m", lambda t: (t.get("ret") or {}).get("m"))
    for lens, test in (
        ("ignition", lambda t: (t.get("ignition") or {}).get("on")),
        ("leader", lambda t: (t.get("badges") or {}).get("leader")),
        ("thrust", lambda t: (t.get("badges") or {}).get("thrust")),
        ("accum", lambda t: (t.get("badges") or {}).get("accum")),
        ("jumper", lambda t: (t.get("badges") or {}).get("jumper")),
    ):
        hits = [t for t in themes if test(t)]
        rows.extend(_theme_pick(day, lens, t, i + 1, mood) for i, t in enumerate(hits))

    # Setups: GD stocks without a breakout yet, in leading / emerging themes (as on the Themes tab).
    seen: set[str] = set()
    n = 0
    for t in sorted(themes, key=lambda t: -t["score"]):
        if t.get("state") not in STATES_UP:
            continue
        for s in sorted(t.get("stocks", []), key=lambda s: -(s.get("fit") or 0)):
            if not s.get("dot") or s.get("breakout") or s["symbol"] in seen:
                continue
            seen.add(s["symbol"])
            n += 1
            rows.append(_stock_pick(day, "setup", s, t, n, mood))

    # Early: RS at or near a high while price is quiet, in themes turning up (as on the Themes tab).
    seen, early = set(), []
    for t in sorted(themes, key=lambda t: -t["score"]):
        why = _theme_why(t)
        if not why:
            continue
        for s in t.get("stocks", []):
            quiet = s.get("tight") or (s.get("volRatio") is not None and s["volRatio"] < 0.8)
            if not (s.get("rsHigh") or s.get("rsNear")) or not quiet or s.get("breakout") or s["symbol"] in seen:
                continue
            seen.add(s["symbol"])
            early.append((s, t, why))
    early.sort(key=lambda x: -int(bool(x[0].get("rsHigh"))))
    rows.extend(_stock_pick(day, "early", s, t, i + 1, mood, why) for i, (s, t, why) in enumerate(early))

    # Baseline: every theme stock, equally weighted. Each lens is judged against this.
    members = sorted({s["symbol"] for t in themes for s in t.get("stocks", [])})
    base = {"day": day, "label": "All theme stocks", "rank": 0, "members": members, "context": {"mood": mood}}
    rows.append({**base, "kind": "theme", "lens": "baseline", "key": "ALL"})
    rows.append({**base, "kind": "stock", "lens": "baseline", "key": "ALL"})
    return rows


def backfill_picks(history: list[dict], baskets: dict[str, list[str]], known_days: set[str]) -> list[dict]:
    """Rebuilds the lenses theme_history can support for past days not in the Lab yet."""
    rows: list[dict] = []
    by_day = sorted(history, key=lambda h: h["asOf"])
    score_at: dict[str, list[tuple[str, float]]] = {}
    for h in by_day:
        for t in h.get("themes") or []:
            score_at.setdefault(t["id"], []).append((h["asOf"], t["score"]))
    all_members = sorted({s for m in baskets.values() for s in m})
    for h in by_day:
        day = h["asOf"]
        if day in known_days:
            continue
        mood = (h.get("mood") or {}).get("zone")
        themes = []
        for t in h.get("themes") or []:
            if t["id"] not in baskets:
                continue
            past = [sc for d, sc in score_at.get(t["id"], []) if d < day]
            score_w = past[-5] if len(past) >= 5 else None
            themes.append({**t, "scoreW": score_w, "stocks": [{"symbol": s} for s in baskets[t["id"]]]})
        if not themes:
            continue

        def top(lens: str, key) -> None:
            ranked = sorted([t for t in themes if key(t) is not None], key=lambda t: -key(t))[:TOP]
            for i, t in enumerate(ranked):
                p = _theme_pick(day, lens, t, i + 1, mood)
                p["context"]["backfilled"] = True
                rows.append(p)

        top("strongest", lambda t: -t["rank"])
        top("rising", lambda t: (t["score"] - t["scoreW"]) if t.get("scoreW") is not None else None)
        top("move_w", lambda t: (t.get("ret") or {}).get("w"))
        top("move_m", lambda t: (t.get("ret") or {}).get("m"))
        rows.append(
            {"day": day, "kind": "theme", "lens": "baseline", "key": "ALL", "label": "All theme stocks", "rank": 0,
             "members": all_members, "context": {"mood": mood, "backfilled": True}}
        )
    return rows


# ── What happened next ─────────────────────────────────────────────────────────


def _forward(dates: list[str], closes: list[float], day: str, horizon: int):
    """Return after `horizon` sessions from `day`'s close."""
    try:
        i = dates.index(day)
    except ValueError:
        return None
    entry = closes[i]
    if not _ok(entry) or entry <= 0 or i + horizon >= len(closes):
        return None
    later = closes[i + horizon]
    if not _ok(later):
        return None
    return later / entry - 1


def outcomes(pick: dict, prices: dict[str, Any], nifty: tuple[list[str], list[float]]) -> dict:
    """Fills r1…r20 (basket or stock return, %), x1…x20 (minus Nifty), and for stocks mfe / mae over 20 sessions."""
    out: dict[str, float | bool | None] = {}
    members = [m for m in pick["members"] if m in prices]
    n_dates, n_closes = nifty
    done = True
    for h in HORIZONS:
        rets = [r for m in members if (r := _forward(prices[m].dates, prices[m].closes, pick["day"], h)) is not None]
        nret = _forward(n_dates, n_closes, pick["day"], h)
        if not rets or nret is None:
            done = False
            continue
        r = sum(rets) / len(rets) * 100
        out[f"r{h}"] = round(r, 2)
        out[f"x{h}"] = round(r - nret * 100, 2)
    if pick["kind"] == "stock" and pick["key"] != "ALL" and members:
        d = prices[members[0]]
        try:
            i = d.dates.index(pick["day"])
        except ValueError:
            i = -1
        if i >= 0 and _ok(d.closes[i]) and d.closes[i] > 0:
            window_hi = [x for x in d.highs[i + 1 : i + 21] if _ok(x)]
            window_lo = [x for x in (d.lows or d.closes)[i + 1 : i + 21] if _ok(x)]
            if window_hi:
                out["mfe"] = round((max(window_hi) / d.closes[i] - 1) * 100, 2)
            if window_lo:
                out["mae"] = round((min(window_lo) / d.closes[i] - 1) * 100, 2)
    out["done"] = done
    return out
