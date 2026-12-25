"""RS Ratings: 1-99 per day, and the 1/3/6/9/12-month set on daily readings only."""
import unittest

import numpy as np
import pandas as pd

import rs


def frame(closes, freq="B"):
    c = np.asarray(closes, dtype=float)
    return pd.DataFrame({"Close": c, "High": c, "Low": c, "Volume": np.full(len(c), 1000.0)}, index=pd.date_range("2025-01-01", periods=len(c), freq=freq))


def rated(series, year):
    n = max(len(s) for s in series.values())
    bench = pd.Series(np.full(n, 100.0), index=pd.date_range("2025-01-01", periods=n, freq="B"))
    rows = []
    for name, s in series.items():
        rows += [{"symbol": name, **r} for r in rs.luxrs(frame(s), bench, year)]
    rs.add_ratings(rows)
    return {r["symbol"]: r for r in rows if r["day"] == max(x["day"] for x in rows)}, rows


class Ratings(unittest.TestCase):
    def test_periods(self):
        n = 300
        flat = np.full(n, 100.0)
        early = np.concatenate([np.linspace(100, 200, n - 30), np.full(30, 200.0)])  # strong year, quiet month
        late = np.concatenate([np.full(n - 15, 100.0), np.linspace(101, 130, 15)])  # quiet year, strong month
        last, rows = rated({"FLAT": flat, "EARLY": early, "LATE": late}, 252)
        self.assertEqual(last["LATE"]["rs_ratings"][0], 99)
        self.assertEqual(last["EARLY"]["rs_ratings"][3], 99)
        for r in rows:
            self.assertEqual(len(r["rs_ratings"]), 5)
            self.assertEqual(r["rs_ratings"][4], r["rs_rating"])
            self.assertFalse([k for k in r if k.startswith("_")])

    def test_young_stock_has_only_the_periods_it_lived(self):
        last, _ = rated({"A": np.linspace(100, 150, 80), "B": np.full(80, 100.0)}, 252)
        self.assertEqual(last["A"]["rs_ratings"], [99, 99, None, None, None])

    def test_rs_days(self):
        # Up on 3 of every 4 days against a flat index; too young for a month of days: none.
        n = 100
        steps = np.where(np.arange(n) % 4 == 0, 0.98, 1.01)
        last, _ = rated({"A": 100 * np.cumprod(steps), "B": np.full(n, 100.0)}, 252)
        self.assertIn(last["A"]["rs_days"], (71, 76))
        self.assertEqual(last["B"]["rs_days"], 0)

    def test_weekly_has_no_set(self):
        last, _ = rated({"A": np.linspace(100, 150, 80), "B": np.full(80, 100.0)}, 52)
        self.assertNotIn("rs_ratings", last["A"])
        self.assertNotIn("rs_days", last["A"])
        self.assertEqual(last["A"]["rs_rating"], 99)


if __name__ == "__main__":
    unittest.main()
