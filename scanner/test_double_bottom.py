import unittest
from unittest import mock

import numpy as np
import pandas as pd

import double_bottom as db


def candles(after=()):
    """A rise, a W (first low 80, a second a little under it) and the close above its middle; then `after`."""
    path = list(np.linspace(60, 100, 100))                # the rise
    for to, n in ((80, 15), (90, 15), (78, 15), (89, 15)):  # down, up to the middle, lower, back up
        path += list(np.linspace(path[-1], to, n + 1))[1:]
    path += [89.0] * 3 + [93.0] + list(after)
    c = np.array(path, float)
    v = np.full(len(c), 1_000_000.0)
    v[len(c) - 1 - len(after)] = 3_000_000.0
    o = np.r_[c[0], c[:-1]]
    return pd.DataFrame({"Open": o, "High": np.maximum(o, c) * 1.001, "Low": np.minimum(o, c) * 0.999, "Close": c, "Volume": v},
                        index=pd.bdate_range("2025-01-01", periods=len(c)))


class DoubleBottom(unittest.TestCase):
    def test_a_w_breaking_out_is_found_on_its_day(self):
        df = candles()
        got = db.found(df)
        self.assertEqual([i for i, _ in got], [len(df) - 1])
        self.assertAlmostEqual(got[0][1], 90.09, places=1)
        self.assertEqual(db.since(df, len(df) - 1), {"state": "new", "since": None})

    def test_quiet_volume_is_not_a_breakout(self):
        df = candles()
        df.loc[df.index[-1], "Volume"] = 1_000_000.0
        self.assertEqual(db.found(df), [])

    def test_a_stock_that_broke_out_twice_is_listed_once(self):
        df = candles([94.0] * 20)
        with mock.patch.object(db, "found", return_value=[(len(df) - 18, 90.0), (len(df) - 2, 92.0)]), \
             mock.patch.object(db.big_movers, "_strength", side_effect=lambda data, days: {d: {"A": 95} for d in days}):
            got = db.hits({"A": df}, df.index[-1])
        self.assertEqual([(s, i["days"]) for s, i in got], [("A", 1)])

    def test_how_it_did_since(self):
        t = len(candles()) - 1
        self.assertEqual(db.since(candles([94, 96]), t), {"state": "open", "since": round((96 / 93 - 1) * 100, 1)})
        self.assertEqual(db.since(candles([93, 80]), t), {"state": "stopped", "since": -8.0})

    def test_scan_marks_the_market_and_keeps_only_strong_stocks(self):
        long = candles()
        flat = pd.DataFrame({"Open": 100.0, "High": 100.5, "Low": 99.5, "Close": 100.0, "Volume": 1_000_000.0},
                            index=pd.bdate_range(end=long.index[-1], periods=300))
        early = flat.iloc[: 300 - len(long)].assign(Open=60.0, High=60.3, Low=59.7, Close=60.0)
        data = {"WWW": pd.concat([early, long.set_axis(flat.index[-len(long):])]), **{f"F{i}": flat.copy() for i in range(5)}}
        got = db.hits(data, flat.index[-1])
        self.assertEqual([s for s, _ in got], ["WWW"])
        self.assertEqual(got[0][1]["mom"], 99)  # the only one that rose
        self.assertEqual((got[0][1]["days"], got[0][1]["state"], got[0][1]["up"]), (0, "new", True))


if __name__ == "__main__":
    unittest.main()
