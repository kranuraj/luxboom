"""The "Highest volume + gap up" scan's rules. Run: python3 -m unittest test_volume_gap"""

import gzip
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import pandas as pd

import screeners as S
import volume_gap as G


def candles(n=300, volumes=None, gap_at=None, price=100.0, end="2026-12-23"):
    """Flat days (high 101, low 99); the day `gap_at` from the end opens at 105."""
    idx = pd.bdate_range(end=end, periods=n)
    price = float(price)
    df = pd.DataFrame({"Open": price, "High": price * 1.01, "Low": price * 0.99, "Close": price, "Volume": 1000.0}, index=idx)
    for ago, v in (volumes or {}).items():
        df.iloc[n - 1 - ago, 4] = v
    if gap_at is not None:
        df.iloc[n - 1 - gap_at, :4] = [price * 1.05, price * 1.08, price * 1.04, price * 1.07]
    return df


class Hit(unittest.TestCase):
    def test_levels(self):
        self.assertEqual(G.hit(candles(volumes={0: 5000}, gap_at=0))["level"], "all")
        self.assertEqual(G.hit(candles(volumes={0: 5000, 260: 9000}, gap_at=0))["level"], "year")
        self.assertEqual(G.hit(candles(volumes={0: 5000, 100: 9000}, gap_at=0))["level"], "quarter")
        self.assertIsNone(G.hit(candles(volumes={0: 5000, 30: 9000}, gap_at=0)))

    def test_the_edges_of_a_quarter_and_a_year(self):
        self.assertIsNone(G.hit(candles(volumes={0: 5000, 62: 9000}, gap_at=0)))
        self.assertEqual(G.hit(candles(volumes={0: 5000, 63: 9000}, gap_at=0))["level"], "quarter")
        self.assertEqual(G.hit(candles(volumes={0: 5000, 251: 9000}, gap_at=0))["level"], "quarter")
        self.assertEqual(G.hit(candles(volumes={0: 5000, 252: 9000}, gap_at=0))["level"], "year")

    def test_needs_both_the_volume_and_the_gap(self):
        self.assertIsNone(G.hit(candles(volumes={0: 5000})))
        self.assertIsNone(G.hit(candles(gap_at=0)))
        df = candles(volumes={0: 5000}, gap_at=0)
        df.iloc[-1, 0] = 100.5  # above the last close, but inside yesterday's range
        self.assertIsNone(G.hit(df))

    def test_figures_and_recent_days(self):
        got = G.hit(candles(volumes={3: 5000}, gap_at=3))
        self.assertEqual((got["days"], got["gap"], got["vol"]), (3, 5.0, 5.0))
        self.assertIsNone(G.hit(candles(volumes={5: 5000}, gap_at=5)))

    def test_left_out(self):
        self.assertIsNone(G.hit(candles(n=40, volumes={0: 5000}, gap_at=0)))  # too new
        self.assertIsNone(G.hit(candles(volumes={0: 5000}, gap_at=0, price=10)))  # under ₹20
        self.assertIsNone(G.hit(candles(volumes={0: 5000}, gap_at=0), pd.Timestamp("2027-01-05")))  # not trading


class Ever(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        p = mock.patch.object(G, "CACHE", Path(tmp.name) / "x" / "v.json")
        p.start()
        self.addCleanup(p.stop)
        self.df = candles(volumes={0: 5000}, gap_at=0)
        self.first = G.day_no(self.df.index[0])

    def level(self, old, df=None):
        df = self.df if df is None else df
        return G.settle([("A", G.hit(df))], {"A": df}, "NSE", lambda s, f: old)[0][1]

    def test_against_the_older_history(self):
        self.assertEqual(self.level({"max": 4000, "day": self.first, "close": 100})["level"], "ever")
        self.assertNotIn("_v", self.level(None))

    def test_an_older_record_makes_it_a_year(self):
        self.assertEqual(self.level({"max": 6000, "day": self.first, "close": 100})["level"], "year")

    def test_a_split_since_the_file(self):
        # The file is from before a 1-to-2 split: 3,000 shares then are 6,000 now.
        self.assertEqual(self.level({"max": 3000, "day": self.first, "close": 200})["level"], "year")

    def test_unknown_is_never_called_ever(self):
        self.assertEqual(self.level(None)["level"], "year")
        self.assertEqual(self.level({"max": 1, "day": self.first - 900, "close": 100})["level"], "year")
        short = candles(n=100, volumes={0: 5000}, gap_at=0)
        self.assertEqual(self.level(None, short)["level"], "quarter")

    def test_nothing_older_means_ever(self):
        self.assertEqual(self.level({"max": 0, "day": 0, "close": 0})["level"], "ever")

    def test_each_history_is_downloaded_once(self):
        self.level({"max": 4000, "day": self.first, "close": 100})
        get = mock.Mock(side_effect=AssertionError("downloaded again"))
        self.assertEqual(G.settle([("A", G.hit(self.df))], {"A": self.df}, "NSE", get)[0][1]["level"], "ever")

    def test_reads_the_stored_file_and_fills_the_space_after_it(self):
        f = self.first
        file = mock.Mock(ok=True, content=gzip.compress(json.dumps({"days": [f - 90, f - 80], "close": [50, 51], "volume": [7, None]}).encode()))
        table = mock.Mock(json=lambda: [{"days": [f - 70, f], "close": [52, 53], "volume": [9, 3]}])
        with mock.patch.object(G.requests, "get", side_effect=[file, table]):
            self.assertEqual(G.fetch("u", {}, "NSE", "M&M", f), {"max": 9, "day": f, "close": 53})
        with mock.patch.object(G.requests, "get", side_effect=[file]):
            self.assertEqual(G.fetch("u", {}, "NSE", "A", f - 85), {"max": 7, "day": f - 80, "close": 51})
        with mock.patch.object(G.requests, "get", return_value=mock.Mock(ok=False)):
            self.assertIsNone(G.fetch("u", {}, "NSE", "A", f))

    def test_through_the_scan(self):
        data = {"A": self.df, "B": candles(), "^NSEI": candles()}
        with mock.patch.object(G, "fetch", return_value={"max": 1, "day": self.first, "close": 100}), \
             mock.patch.dict("os.environ", {"SUPABASE_URL": "u", "SUPABASE_SERVICE_KEY": "k"}):
            hits = S.run({"builtin": "volgap", "exchange": "NSE"}, data)
        self.assertEqual([(s, i["level"], i["chg"]) for s, i in hits], [("A", "ever", 7.0)])


if __name__ == "__main__":
    unittest.main()
