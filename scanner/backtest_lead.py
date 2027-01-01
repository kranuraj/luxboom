"""LuxLead backtest: does a "leadership breakout" beat simpler choices on NSE stocks?

Rules (fixed before testing; a small grid around them checks they aren't a lucky fit):
  market    the benchmark (Nifty 500) closes above its 200-day average
  leader    close within NEAR of its 52-week high, and the RS line (close ÷ benchmark) within 5% of its
            own 52-week high
  setup     the last BASE days' range is at most TIGHT of the close; 10-day ATR under 0.8× the 50-day
            ATR; 10-day volume under the 50-day volume (drying up)
  trigger   close above the base's high (before today) on volume over 1.5× its 50-day average
  trade     buy at the next open; stop at the base's low; then a trailing stop 3× ATR(14) under the
            highest close; sell at the next open after a close below either
  portfolio up to 10 positions, 10% of equity each; more signals than room: closest RS to its high
  costs     0.5% round trip (STT, charges and slippage)

Compared with: buy-and-hold of the benchmark, an equal-weight buy-and-hold of the same stocks, and
monthly 6-month momentum (top 20). Results are split at 2018 (before = where the rules were chosen).

Caveat: today's stock list is used for the past (stocks that later delisted are missing), which flatters
every stock-picking result alike; the equal-weight line shows how much.

Usage: python backtest_lead.py   (writes the report to $GITHUB_STEP_SUMMARY and backtest-lead.md)
"""

from __future__ import annotations

import math
import os
import sys
import time
from dataclasses import dataclass

import numpy as np
import pandas as pd
import requests
import yfinance as yf

URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
BENCH = "^CRSLDX"
COST = 0.005
SLOTS = 10
MIN_TURNOVER_CR = 5.0  # average daily turnover, ₹ crore (liquid enough to trade)
SPLIT = pd.Timestamp("2018-01-01")


def log(msg: str) -> None:
    print(msg, flush=True)


def symbols() -> list[str]:
    """NSE stocks on the chart page (today's list)."""
    out: set[str] = set()
    start = 0
    while True:
        r = requests.get(
            f"{URL}/rest/v1/chart_candles?exchange=eq.NSE&select=symbol&order=symbol",
            headers={"apikey": KEY, "Authorization": f"Bearer {KEY}", "Range": f"{start}-{start + 999}"},
            timeout=60,
        )
        r.raise_for_status()
        page = r.json()
        out.update(p["symbol"] for p in page)
        if len(page) < 1000:
            return sorted(out)
        start += 1000


def download(tickers: list[str]) -> dict[str, pd.DataFrame]:
    out: dict[str, pd.DataFrame] = {}
    for i in range(0, len(tickers), 100):
        batch = tickers[i : i + 100]
        for attempt in range(3):
            try:
                data = yf.download(batch, period="max", interval="1d", auto_adjust=False, group_by="ticker", threads=True, progress=False)
                break
            except Exception as e:  # noqa: BLE001
                log(f"download retry ({e})")
                time.sleep(10 * (attempt + 1))
        else:
            continue
        for tk in batch:
            try:
                df = data[tk] if isinstance(data.columns, pd.MultiIndex) else data
            except KeyError:
                continue
            df = df[["Open", "High", "Low", "Close", "Volume"]].dropna(subset=["Open", "High", "Low", "Close"])
            df.index = pd.DatetimeIndex(pd.to_datetime(df.index)).tz_localize(None)
            if len(df) > 300:
                out[tk] = df
        log(f"  downloaded {min(i + 100, len(tickers))}/{len(tickers)}")
    return out


@dataclass(frozen=True)
class Params:
    near: float = 0.15
    base: int = 15
    tight: float = 0.12


def atr(h: pd.DataFrame, l: pd.DataFrame, c: pd.DataFrame, n: int) -> pd.DataFrame:
    pc = c.shift(1)
    tr = np.maximum(h - l, np.maximum((h - pc).abs(), (l - pc).abs()))
    return tr.ewm(alpha=1 / n, adjust=False).mean()


def signals(O, H, L, C, V, bench: pd.Series, p: Params):
    """Signal table (bool), base low for the stop, and the ranking score."""
    market = bench > bench.rolling(200).mean()
    hi52 = H.rolling(252, min_periods=252).max()
    rs = C.div(bench, axis=0)
    rs_hi = rs.rolling(252, min_periods=252).max()
    leader = (C >= (1 - p.near) * hi52) & (rs >= 0.95 * rs_hi)
    base_hi = H.rolling(p.base).max().shift(1)
    base_lo = L.rolling(p.base).min().shift(1)
    tight = (base_hi - base_lo) / C <= p.tight
    a10, a50 = atr(H, L, C, 10), atr(H, L, C, 50)
    contracting = (a10 < 0.8 * a50).shift(1, fill_value=False)
    v10, v50 = V.rolling(10).mean(), V.rolling(50).mean()
    dry = (v10 < v50).shift(1, fill_value=False)
    trigger = (C > base_hi) & (V > 1.5 * v50)
    liquid = (C * V).rolling(20).mean() >= MIN_TURNOVER_CR * 1e7
    sig = leader & tight & contracting & dry & trigger & liquid & market.reindex(C.index).fillna(False).values[:, None]
    score = rs / rs_hi
    return sig.fillna(False), base_lo, score


def simulate(O, H, L, C, sig, stop0, score, a14) -> tuple[pd.Series, list[float]]:
    """Daily equity (starts at 1) and each trade's return after costs."""
    dates = C.index
    cols = C.columns
    cash = 1.0
    pos: dict[str, dict] = {}
    equity = []
    trades: list[float] = []
    pending_buys: list[str] = []
    pending_sells: list[str] = []
    pending_stop: dict[str, float] = {}
    Ov, Cv, Sv, Kv, Av, Scv = O.values, C.values, sig.values, stop0.values, a14.values, score.values
    idx = {c: j for j, c in enumerate(cols)}
    for t in range(len(dates)):
        # Orders from yesterday's close fill at today's open.
        for s in pending_sells:
            p = pos.pop(s)
            px = Ov[t, idx[s]]
            if math.isnan(px):
                px = p["last"]
            value = p["shares"] * px * (1 - COST / 2)
            cash += value
            trades.append(value / p["cost"] - 1)
        pending_sells = []
        for s in pending_buys:
            if len(pos) >= SLOTS or s in pos:
                continue
            px = Ov[t, idx[s]]
            if math.isnan(px) or px <= 0:
                continue
            total = cash + sum(q["shares"] * q["last"] for q in pos.values())
            spend = min(cash, total / SLOTS)
            if spend <= 0:
                continue
            shares = spend * (1 - COST / 2) / px
            cash -= spend
            pos[s] = {"shares": shares, "cost": spend, "stop": pending_stop[s], "high": px, "last": px}
        pending_buys = []
        # Marks, stops and trailing stops at today's close.
        for s, p in pos.items():
            j = idx[s]
            c = Cv[t, j]
            if math.isnan(c):
                continue
            p["last"] = c
            p["high"] = max(p["high"], c)
            trail = p["high"] - 3 * Av[t, j] if not math.isnan(Av[t, j]) else -math.inf
            if c < max(p["stop"], trail):
                pending_sells.append(s)
        equity.append(cash + sum(p["shares"] * p["last"] for p in pos.values()))
        # New signals today: buy tomorrow, best RS first.
        room = SLOTS - len(pos) + len(pending_sells)
        if room > 0:
            hits = [(Scv[t, j], cols[j]) for j in np.flatnonzero(Sv[t]) if cols[j] not in pos]
            hits.sort(reverse=True)
            pending_stop = {}
            for _, s in hits[:room]:
                pending_buys.append(s)
                pending_stop[s] = Kv[t, idx[s]]
        else:
            pending_stop = {}
    return pd.Series(equity, index=dates), trades


def stats(eq: pd.Series) -> dict[str, float]:
    eq = eq.dropna()
    if len(eq) < 2 or eq.iloc[0] <= 0:
        return {"cagr": float("nan"), "dd": float("nan"), "sharpe": float("nan")}
    years = (eq.index[-1] - eq.index[0]).days / 365.25
    r = eq.pct_change().dropna()
    return {
        "cagr": (eq.iloc[-1] / eq.iloc[0]) ** (1 / years) - 1 if years > 0 else float("nan"),
        "dd": (eq / eq.cummax() - 1).min(),
        "sharpe": (r.mean() / r.std() * math.sqrt(252)) if r.std() > 0 else float("nan"),
    }


def momentum(C: pd.DataFrame, liquid: pd.DataFrame) -> pd.Series:
    """Monthly: hold the 20 liquid stocks with the best 6-month return, equal weight, 0.5% per switch."""
    ret6 = C / C.shift(126) - 1
    month_ends = C.groupby(C.index.to_period("M")).tail(1).index
    eq = [1.0]
    dates = [C.index[0]]
    held: list[str] = []
    daily = C.pct_change()
    for t in range(1, len(C.index)):
        d = C.index[t]
        r = daily.iloc[t][held].mean() if held else 0.0
        eq.append(eq[-1] * (1 + (0 if math.isnan(r) else r)))
        dates.append(d)
        if d in month_ends:
            cand = ret6.loc[d][liquid.loc[d].fillna(False)].dropna().sort_values(ascending=False).index[:20].tolist()
            turnover = len(set(cand) ^ set(held)) / max(1, 2 * 20)
            eq[-1] *= 1 - COST * turnover
            held = cand
    return pd.Series(eq, index=dates)


def main() -> int:
    syms = symbols()
    log(f"{len(syms)} NSE stocks")
    data = download([f"{s}.NS" for s in syms])
    b = yf.download(BENCH, period="max", interval="1d", auto_adjust=False, progress=False)
    bench = b["Close"].squeeze()
    bench.index = pd.DatetimeIndex(pd.to_datetime(bench.index)).tz_localize(None)
    frame = lambda k: pd.DataFrame({t: d[k] for t, d in data.items()})  # noqa: E731
    O, H, L, C, V = (frame(k) for k in ["Open", "High", "Low", "Close", "Volume"])
    start = max(bench.index[0], pd.Timestamp("2006-01-01"))
    keep = C.index[(C.index >= start) & C.index.isin(bench.index)]
    O, H, L, C, V = (x.reindex(keep) for x in (O, H, L, C, V))
    bench = bench.reindex(keep).ffill()
    a14 = atr(H, L, C, 14)
    liquid = (C * V).rolling(20).mean() >= MIN_TURNOVER_CR * 1e7
    log(f"{C.shape[1]} stocks with data, {len(keep)} days from {keep[0]:%Y-%m-%d}")

    rows = []
    grid = [Params(n, b_, t) for n in (0.10, 0.15, 0.25) for b_ in (10, 15, 25) for t in (0.08, 0.12, 0.18)]
    base = Params()
    curves: dict[str, pd.Series] = {}
    for p in grid:
        sig, stop0, score = signals(O, H, L, C, V, bench, p)
        eq, trades = simulate(O, H, L, C, sig, stop0, score, a14)
        pre, post = stats(eq[eq.index < SPLIT]), stats(eq[eq.index >= SPLIT])
        rows.append((p, stats(eq), pre, post, len(trades), np.mean([x > 0 for x in trades]) if trades else float("nan"), np.mean(trades) if trades else float("nan")))
        if p == base:
            curves["LuxLead"] = eq
        log(f"  {p}: {len(trades)} trades")
    curves["Nifty 500 (hold)"] = bench / bench.iloc[0]
    ew = C.pct_change().where(liquid.shift(1, fill_value=False)).mean(axis=1).fillna(0)
    curves["Same stocks, equal weight (hold)"] = (1 + ew).cumprod()
    curves["6-month momentum, top 20"] = momentum(C, liquid)

    pct = lambda x: "—" if x != x else f"{x * 100:.1f}%"  # noqa: E731
    num = lambda x: "—" if x != x else f"{x:.2f}"  # noqa: E731
    out = ["# LuxLead backtest", "", f"{C.shape[1]} NSE stocks (today's list; liquid ≥ ₹{MIN_TURNOVER_CR:g} Cr/day), {keep[0]:%b %Y} – {keep[-1]:%b %Y}, costs {COST * 100:.1f}% round trip.", ""]
    out += ["## Against the alternatives", "", "| | CAGR | Max drawdown | Sharpe | CAGR before 2018 | CAGR 2018 on |", "|---|---|---|---|---|---|"]
    for name, eq in curves.items():
        a, pre, post = stats(eq), stats(eq[eq.index < SPLIT]), stats(eq[eq.index >= SPLIT])
        out.append(f"| {name} | {pct(a['cagr'])} | {pct(a['dd'])} | {num(a['sharpe'])} | {pct(pre['cagr'])} | {pct(post['cagr'])} |")
    out += ["", "## LuxLead settings grid (near 52-week high, base days, base tightness)", "", "| Near high | Base | Tight | CAGR | Max DD | Sharpe | CAGR <2018 | CAGR 2018+ | Trades | Win rate | Avg trade |", "|---|---|---|---|---|---|---|---|---|---|---|"]
    for p, a, pre, post, n, win, avg in rows:
        mark = " **(chosen)**" if p == base else ""
        out.append(f"| {p.near:.0%}{mark} | {p.base} | {p.tight:.0%} | {pct(a['cagr'])} | {pct(a['dd'])} | {num(a['sharpe'])} | {pct(pre['cagr'])} | {pct(post['cagr'])} | {n} | {pct(win)} | {pct(avg)} |")
    report = "\n".join(out) + "\n"
    with open("backtest-lead.md", "w") as f:
        f.write(report)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as f:
            f.write(report)
    print(report)
    return 0


if __name__ == "__main__":
    sys.exit(main())
