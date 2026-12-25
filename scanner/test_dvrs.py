"""The scanner's DVRS gives the chart's numbers (tests/fixtures/dvrs-golden.json, written by the chart's code)."""
import json
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

import rs

FIXTURES = Path(__file__).resolve().parent.parent / "tests" / "fixtures"


class Dvrs(unittest.TestCase):
    def test_same_as_the_chart(self):
        golden = json.loads((FIXTURES / "dvrs-golden.json").read_text())
        self.assertGreater(len(golden), 5)
        greens = 0
        for symbol, want in golden.items():
            f = json.loads((FIXTURES / "charts" / f"{symbol}.json").read_text())
            c = f["candles"]
            df = pd.DataFrame({k.title(): np.array(c[k], dtype=float) for k in ("open", "high", "low", "close", "volume")}, index=pd.to_datetime(c["date"]))
            b = f["benchmark"]
            bench = pd.Series(np.array(b["close"], dtype=float), index=pd.to_datetime(b["date"])).dropna()
            rows = rs.luxrs(df, bench)
            for k in range(1, len(rows) + 1):
                (ts, ms, bg, up, high, before), got = want[-k], rows[-k]
                at = f"{symbol} {got['day']}"
                for a, b_ in ((ts, got["dv_ts"]), (ms, got["dv_ms"])):
                    self.assertEqual(a is None, b_ is None, at)
                    if a is not None:
                        self.assertAlmostEqual(a, b_, delta=0.0506, msg=at)
                self.assertEqual((bg == "g", up, high, before), (got["dv_green"], got["dv_line_up"], got["dv_nh"], got["dv_before"]), at)
                self.assertEqual(got["dv_started"], bg == "g" and want[-k - 1][2] != "g", at)
                self.assertEqual(got["dv_trend_up"], ts is not None and want[-k - 1][0] is not None and ts > 0 >= want[-k - 1][0], at)
                greens += got["dv_started"]
        self.assertGreater(greens, 0)

    def test_weekly_and_young(self):
        idx = pd.date_range("2025-01-01", periods=70, freq="B")
        c = np.linspace(100, 160, 70) + np.sin(np.arange(70))
        df = pd.DataFrame({"Close": c, "High": c, "Low": c, "Volume": 1000.0}, index=idx)
        for year in (252, 52):
            last = rs.luxrs(df, pd.Series(100.0, index=idx), year)[-1]
            self.assertTrue(last["dv_green"])
            self.assertGreater(last["dv_ts"], 30)


if __name__ == "__main__":
    unittest.main()
