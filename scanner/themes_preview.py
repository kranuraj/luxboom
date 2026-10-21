"""Works out theme readings for the starter themes in supabase/themes.sql without touching the
database: a dry run to check the maths and the symbols on real data.

Usage: python themes_preview.py out.json
Needs no secrets (signals aren't computed here, so signal counts are 0).
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import yfinance as yf

import themes as theme_math


def seed_themes() -> list[dict]:
    sql = Path(__file__).resolve().parent.parent.joinpath("supabase", "themes.sql").read_text()
    rows = re.findall(r"\('([^']+)', '\{([^}]*)\}', (\d+)\)", sql)
    return [{"id": int(pos), "name": name, "symbols": [s for s in syms.split(",") if s]} for name, syms, pos in rows]


def candles(tickers: list[str]) -> dict[str, pd.DataFrame]:
    data = yf.download(tickers, period="2y", interval="1d", auto_adjust=False, group_by="ticker", threads=True, progress=False)
    out = {}
    for tk in tickers:
        try:
            df = data[tk].dropna(subset=["Open", "High", "Low", "Close"])
        except KeyError:
            continue
        if len(df) >= 35:
            out[tk] = df
    return out


def main() -> int:
    themes = seed_themes()
    symbols = sorted({s for t in themes for s in t["symbols"]})
    frames = candles([f"{s}.NS" for s in symbols] + ["^NSEI"])
    data = {}
    for s in symbols:
        df = frames.get(f"{s}.NS")
        if df is None:
            continue
        closes = [float(v) for v in df["Close"]]
        data[s] = theme_math.StockData(
            symbol=s,
            name=s,
            dates=[pd.Timestamp(d).strftime("%Y-%m-%d") for d in df.index],
            closes=closes,
            highs=[float(v) for v in df["High"]],
            volumes=[float(v) for v in df["Volume"]],
        )
    nifty = frames["^NSEI"]
    as_of = max(d.dates[-1] for d in data.values())
    feed = theme_math.build_feed(themes, data, [float(v) for v in nifty["Close"]], datetime.now(timezone.utc).isoformat(), as_of, "confirmed")
    Path(sys.argv[1] if len(sys.argv) > 1 else "themes-preview.json").write_text(json.dumps(feed, indent=1))

    print(f"Nifty: {feed['nifty']['ret']}")
    print(f"{'#':>3} {'was':>4} {'theme':<26}{'score':>6}{'1w ago':>7} {'state':<9}{'1W %':>7}{'1M %':>7}{'>50EMA':>8}  stocks")
    for t in feed["themes"]:
        print(
            f"{t['rank']:>3} {t['rankW'] or '-':>4} {t['name']:<26}{t['score']:>6}{t['scoreW'] or '-':>7} {t['state']:<9}"
            f"{t['ret']['w'] or 0:>7.2f}{t['ret']['m'] or 0:>7.2f}{t['breadth50']:>7}%  {t['count']}/{t['size']}"
        )
    latest = sorted({d.dates[-1] for d in data.values()})[-3:]
    table = [f"Nifty {feed['nifty']['ret']} last {nifty.index[-1]}; stock last dates {latest}"]
    for t in feed["themes"]:
        table.append(
            f"{t['rank']}. {t['name']} score {t['score']} (1w ago {t['scoreW']}, rank was {t['rankW']}) {t['state']} "
            f"1W {t['ret']['w']}% 1M {t['ret']['m']}% rs1M {t['rs']['m']} >50EMA {t['breadth50']}% stacked {t['stacked']}% highs {t['newHighs']}%"
        )
    print("::notice title=Theme table::" + "%0A".join(table))
    missing = sorted({s for t in feed["themes"] for s in t["missing"]} | {s for t in themes for s in t["symbols"] if s not in data})
    print(f"::notice::Theme preview: {len(feed['themes'])} themes, as of {as_of}. Not found: {', '.join(missing) or 'none'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
