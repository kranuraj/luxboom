"""The four pattern scans' rules. Run: python3 -m unittest test_patterns"""

import unittest

import pandas as pd

import patterns as P
import screeners as S

WED, FRI = "2026-12-23", "2026-12-18"


def rising(n=120, end=WED, step=0.003, volume=1_000_000.0):
    """A steady rise: each day's low is under its close by 1%, its high over it by 1%."""
    idx = pd.bdate_range(end=end, periods=n)
    c = pd.Series([100 * (1 + step) ** i for i in range(n)], index=idx)
    return pd.DataFrame({"Open": c, "High": c * 1.01, "Low": c * 0.99, "Close": c, "Volume": volume})


def day(df, ago, o, h, l, c, v=None):
    """Sets a day's candle, as multiples of the close before it."""
    i = len(df) - 1 - ago
    was = df["Close"].iloc[i - 1]
    df.iloc[i, :4] = [was * o, was * h, was * l, was * c]
    if v:
        df.iloc[i, 4] = v
    return df


class Reversals(unittest.TestCase):
    def test_upside(self):
        got = P.hit(day(rising(), 0, 1.0, 1.02, 0.97, 1.015), "upside")
        self.assertEqual((got["days"], got["range"], got["vol"]), (0, 90, 1.0))
        self.assertAlmostEqual(got["under"], -2.0, places=1)

    def test_upside_needs_each_part(self):
        self.assertIsNone(P.hit(rising(), "upside"))
        self.assertIsNone(P.hit(day(rising(), 0, 1.0, 1.02, 0.995, 1.015), "upside"))  # never under the low
        self.assertIsNone(P.hit(day(rising(), 0, 1.0, 1.02, 0.97, 0.999), "upside"))  # closed down
        self.assertIsNone(P.hit(day(rising(), 0, 1.0, 1.08, 0.97, 1.01), "upside"))  # far from the high
        self.assertIsNone(P.hit(day(rising(), 0, 1.0, 1.02, 0.97, 1.015, v=500_000), "upside"))  # thin volume
        self.assertIsNone(P.hit(day(rising(step=-0.003), 0, 1.0, 1.02, 0.97, 1.015), "upside"))  # under its 50 EMA

    def test_oops(self):
        self.assertEqual(P.hit(day(rising(), 0, 0.98, 1.0, 0.975, 0.998), "oops")["days"], 0)
        self.assertIsNone(P.hit(day(rising(), 0, 0.995, 1.0, 0.975, 0.998), "oops"))  # opened inside the day before
        self.assertIsNone(P.hit(day(rising(), 0, 0.98, 0.995, 0.975, 0.985), "oops"))  # stayed under the low

    def test_recent_days_until_it_fails(self):
        def after(ago, last=None):
            df = day(rising(), ago, 1.0, 1.02, 0.97, 1.015)
            for k in range(ago - 1, -1, -1):
                day(df, k, 1.0, 1.01, 0.995, 1.002)
            return day(df, 0, 1.0, 1.0, 0.94, 0.945) if last else df

        self.assertEqual(P.hit(after(2), "upside")["days"], 2)
        self.assertIsNone(P.hit(after(3), "upside"))
        self.assertIsNone(P.hit(after(2, last="falls"), "upside"))


class Reclaim(unittest.TestCase):
    def test_all_three_in_one_day(self):
        dip = rising()
        for k in range(8, 0, -1):
            day(dip, k, 1.0, 1.0, 0.97, 0.975)
        self.assertEqual(P.hit(day(dip.copy(), 0, 1.0, 1.2, 1.0, 1.2), "reclaim")["days"], 0)
        self.assertIsNone(P.hit(day(dip.copy(), 0, 1.0, 1.06, 1.0, 1.05), "reclaim"))  # not over all three
        self.assertIsNone(P.hit(rising(), "reclaim"))  # was over them already


class Tight(unittest.TestCase):
    def flat(self, end=FRI, n=120, closes=(1.0, 1.0, 1.0)):
        """A rise, then three weeks that close at these multiples of the price where they began."""
        extra = len(pd.bdate_range("2026-12-21", end)) if end > FRI else 0
        df = rising(n=n, end=end)
        first = n - extra - 15
        base = df["Close"].iloc[first - 1]
        for i in range(first, n):
            c = base * closes[min(2, (i - first) // 5)]
            df.iloc[i, :4] = [c, c * 1.01, c * 0.99, c]
        return df

    def test_found(self):
        got = P.hit(self.flat(closes=(1.0, 1.012, 1.004)), "tight3")
        self.assertEqual(got["tight"], 1.2)
        self.assertGreaterEqual(got["rise"], 20)
        self.assertGreater(got["to"], 0)

    def test_left_out(self):
        self.assertIsNone(P.hit(self.flat(closes=(1.0, 1.02, 1.02)), "tight3"))  # 2% apart
        self.assertIsNone(P.hit(rising(step=0.0005, end=FRI), "tight3"))  # tight, but no rise before it

    def test_a_week_in_progress_does_not_count(self):
        df = self.flat(end=WED)
        self.assertEqual(P.whole_weeks(df).index[-1], pd.Period(FRI, "W-FRI"))
        self.assertIsNotNone(P.hit(df, "tight3"))
        self.assertEqual(P.whole_weeks(self.flat()).index[-1], pd.Period(FRI, "W-FRI"))


class Runner(unittest.TestCase):
    def test_left_out(self):
        good = day(rising(), 0, 1.0, 1.02, 0.97, 1.015)
        self.assertIsNotNone(P.hit(good, "upside"))
        self.assertIsNone(P.hit(good, "upside", pd.Timestamp("2027-01-05")))  # not trading
        self.assertIsNone(P.hit(day(rising(volume=10_000.0), 0, 1.0, 1.02, 0.97, 1.015), "upside"))  # hardly traded
        self.assertIsNone(P.hit(good.iloc[-40:], "upside"))  # too new

    def test_the_scan_runs_it(self):
        data = {"UP": day(rising(), 0, 1.0, 1.02, 0.97, 1.015), "FLAT": rising(), "^NSEI": rising()}
        hits = S.run({"builtin": "upside", "ast": None}, data)
        self.assertEqual([s for s, _ in hits], ["UP"])
        self.assertIn("close", hits[0][1])


if __name__ == "__main__":
    unittest.main()
