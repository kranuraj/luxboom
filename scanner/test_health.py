"""Market health: the counts match a plain recount, and the verdict follows the checks."""
import json
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

import health
import screeners

CHARTS = Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "charts"


def frame(closes, end="2026-12-24"):
    c = np.asarray(closes, dtype=float)
    return pd.DataFrame({"Open": c, "High": c, "Low": c, "Close": c, "Volume": 1000.0}, index=pd.bdate_range(end=end, periods=len(c)))


def run(*frames):
    h = health.Health()
    for f in frames:
        h.add(f)
    return h.result()


class MarketHealth(unittest.TestCase):
    def test_counts(self):
        stocks = []
        for f in sorted(CHARTS.glob("*.json")):
            c = json.loads(f.read_text())["candles"]
            stocks.append(pd.DataFrame({k.title(): np.array(c[k], dtype=float) for k in ("open", "high", "low", "close", "volume")}, index=pd.to_datetime(c["date"])))
        got = run(*stocks)
        for back in (1, 7, 40):
            day = pd.Timestamp(got["days"][-back])
            want = dict.fromkeys(("hi", "lo", "up", "dn", "up4", "dn4"), 0)
            for df in stocks:
                upto = df.loc[:day]
                if upto.index[-1] != day or len(upto) < 2:
                    continue
                a, b = upto["Close"].iloc[-2], upto["Close"].iloc[-1]
                year = upto.iloc[-252:]
                want["up"] += b > a
                want["dn"] += b < a
                want["up4"] += b / a - 1 >= 0.04
                want["dn4"] += b / a - 1 <= -0.04
                if len(year) >= 200:
                    want["hi"] += year["High"].iloc[-1] >= year["High"].max()
                    want["lo"] += year["Low"].iloc[-1] <= year["Low"].min()
            self.assertEqual(want, {k: got[k][-back] for k in want}, str(day))
        self.assertEqual(len(got["days"]), len(got["a50"]))
        self.assertGreater(sum(map(sum, got["stages"])), 0)

    def test_weeks_are_the_screeners_weeks(self):
        for f in sorted(CHARTS.glob("*.json"))[:6]:
            c = json.loads(f.read_text())["candles"]
            df = pd.DataFrame({k.title(): np.array(c[k], dtype=float) for k in ("open", "high", "low", "close", "volume")}, index=pd.to_datetime(c["date"])).dropna()
            _, got = health.weekly(df.index, *(df[k].to_numpy() for k in ("High", "Low", "Close", "Volume")))
            want = screeners.resample(df, "W")
            np.testing.assert_allclose(got.to_numpy(), want[["High", "Low", "Close", "Volume"]].to_numpy())
            self.assertEqual(screeners.stage_weekly(got)["stage"], screeners.stage_weekly(want)["stage"])

    def test_verdict(self):
        n = 400
        up, down = np.linspace(100, 300, n), np.linspace(300, 100, n)
        good = run(frame(up), frame(up), frame(down))
        self.assertTrue(good["checks"]["highs"] and good["checks"]["stages"] and good["checks"]["above50"])
        self.assertEqual(good["verdict"], "Healthy")
        bad = run(frame(down), frame(down), frame(up))
        self.assertEqual((bad["good"], bad["verdict"]), (0, "Weak"))

    def test_a_day_few_stocks_have_is_left_out(self):
        n = 300
        odd = pd.concat([frame(np.linspace(100, 200, n)), frame([201], "2026-12-25")])
        self.assertEqual(run(odd, *[frame(np.linspace(100, 200, n))] * 3)["days"][-1], "2026-12-24")
        self.assertIsNone(run())


if __name__ == "__main__":
    unittest.main()
