"""The Tight leaders scan's rules. Run: python3 -m unittest test_tight_leaders"""

import unittest

import numpy as np
import pandas as pd

import screeners as S
import tight_leaders as T

END = pd.Timestamp("2026-12-23")


def stock(step, wide=0.03, last=0.03, n=300, volume=1_000_000.0, end=END):
    """A steady climb (or fall) by `step` a day. Each day's range is `wide`, and `last` over the latest five."""
    c = 100 * (1 + step) ** np.arange(n)
    half = np.full(n, wide / 2)
    half[-5:] = last / 2
    return pd.DataFrame({"Open": c, "High": c * (1 + half), "Low": c * (1 - half), "Close": c, "Volume": volume}, index=pd.bdate_range(end=end, periods=n))


def market(**extra):
    """Twenty ordinary stocks to be stronger than."""
    return {**{f"S{i:02}": stock(0.0001 * (i - 10)) for i in range(20)}, **extra}


class TightLeaders(unittest.TestCase):
    def names(self, **extra):
        return [s for s, _ in T.hits(market(**extra), END)]

    def test_finds_the_tight_leader(self):
        (sym, info), = T.hits(market(LEAD=stock(0.003, last=0.012)), END)
        self.assertEqual((sym, info["now"], info["width"] < 50, info["high52"] > -3), ("LEAD", 1.2, True, True))

    def test_needs_each_part(self):
        self.assertEqual(self.names(WIDE=stock(0.003)), [])  # its usual swings
        self.assertEqual(self.names(WEAK=stock(-0.002, last=0.012)), [])  # falling
        self.assertEqual(self.names(THIN=stock(0.003, last=0.012, volume=1000)), [])
        self.assertEqual(self.names(NEW=stock(0.003, last=0.012, n=200)), [])
        self.assertEqual(self.names(OLD=stock(0.003, last=0.012, end=END - pd.Timedelta(days=20))), [])

    def test_a_price_jump_that_was_never_adjusted(self):
        df = stock(0.003, last=0.012)
        df.iloc[:-60, :4] /= 2  # doubles overnight
        self.assertEqual(self.names(JUMP=df), [])

    def test_tightest_first(self):
        self.assertEqual(self.names(B=stock(0.004, last=0.018), A=stock(0.003, last=0.009)), ["A", "B"])

    def test_runs_as_a_screener(self):
        got = S.run({"builtin": "tightlead"}, market(LEAD=stock(0.003, last=0.012)))
        self.assertEqual([s for s, _ in got], ["LEAD"])
        self.assertIn("close", got[0][1])
        self.assertIn("rsi", got[0][1])


if __name__ == "__main__":
    unittest.main()
