import unittest

import numpy as np
import pandas as pd

import gap_follow as gf


def candles(after=(), gap_volume=3_000_000.0, dip=None):
    """A flat stock that gaps up 8%, rests two days, then breaks out; then the closes in `after`."""
    rows = [(100.0, 100.5, 99.5, 100.0, 1_000_000.0)] * 80
    rows.append((108.0, 111.0, 107.0, 110.5, gap_volume))        # the gap-up
    rows.append((110.0, 111.0, dip or 109.0, dip or 110.0, 800_000.0))
    rows.append((110.0, 111.0, 109.5, 110.4, 800_000.0))         # the quiet day
    rows.append((111.0, 116.0, 110.5, 115.5, 2_000_000.0))       # the breakout
    rows += [(x, x * 1.005, x * 0.995, x, 1_000_000.0) for x in after]
    return pd.DataFrame(rows, columns=["Open", "High", "Low", "Close", "Volume"], index=pd.bdate_range("2025-01-01", periods=len(rows)))


class GapFollow(unittest.TestCase):
    def test_the_breakout_after_a_rest_is_found(self):
        df = candles()
        self.assertEqual(gf.found(df), [(len(df) - 1, len(df) - 4)])
        got = gf.hits({"A": df}, df.index[-1])
        self.assertEqual(got, [("A", {"days": 0, "gap": 8.0, "wait": 3, "vol": 1.9, "state": "new", "since": None})])

    def test_no_gap_volume_or_a_fall_under_the_gap_day_is_not_listed(self):
        self.assertEqual(gf.found(candles(gap_volume=1_000_000.0)), [])
        self.assertEqual(gf.found(candles(dip=106.0)), [])

    def test_how_it_did_since(self):
        t = len(candles()) - 1
        self.assertEqual(gf.since(candles([116, 120]), t), {"state": "open", "since": round((120 / 116 - 1) * 100, 1)})
        self.assertEqual(gf.since(candles([116, 105]), t), {"state": "stopped", "since": round((105 / 116 - 1) * 100, 1)})


if __name__ == "__main__":
    unittest.main()
