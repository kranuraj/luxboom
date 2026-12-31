import unittest

import numpy as np
import pandas as pd

import momentum_monthly as mm

DAYS = pd.bdate_range("2025-01-01", "2026-03-31")


def stock(rate, fall_from=None):
    """A steady climb of `rate` a day; from `fall_from` it gives it back twice as fast."""
    steps = np.full(len(DAYS), rate)
    if fall_from:
        steps[DAYS >= fall_from] = -4 * rate
    c = 100 * np.cumprod(1 + steps + 0.01 * (-1.0) ** np.arange(len(DAYS)))  # the same daily jitter for all
    return pd.DataFrame({"Open": c, "High": c, "Low": c, "Close": c, "Volume": 1e7}, index=DAYS)


class MonthlyMomentum(unittest.TestCase):
    def test_month_ends(self):
        days = pd.bdate_range("2026-01-28", "2026-03-31")
        self.assertEqual([days[i].strftime("%m-%d") for i in mm.month_ends(days)], ["01-30", "02-27", "03-31"])
        self.assertEqual([days[i].strftime("%m-%d") for i in mm.month_ends(days[:-1])], ["01-30", "02-27"])

    def test_buys_the_strongest_and_sells_one_that_drops_out(self):
        # 45 climbers, the first the fastest; S00 turns down in February 2026.
        data = {f"S{i:02d}": stock(0.004 - i * 0.00005) for i in range(45)}
        before = dict(mm.hits({s: d[:"2026-01-30"] for s, d in data.items()}))
        self.assertEqual(len(before), mm.HOLD)
        self.assertIn("S00", before)
        data["S00"] = stock(0.004, fall_from="2026-02-02")
        got = dict(mm.hits({s: d[:"2026-02-27"] for s, d in data.items()}))
        self.assertEqual(got["S00"]["turn"], "sell")
        self.assertGreater(got["S00"]["gain"], 0)  # bought long before it turned, so still ahead
        self.assertEqual(sum(1 for x in got.values() if x["turn"] != "sell"), mm.HOLD)
        self.assertEqual(got["S01"]["turn"], "hold")
        self.assertEqual(got["S20"]["turn"], "buy")   # the next in line takes the empty place
        self.assertNotIn("S00", dict(mm.hits(data)))  # gone a month later

    def test_thin_stocks_are_left_out(self):
        df = stock(0.003)
        df["Volume"] = 1000.0
        self.assertEqual(mm.hits({"THIN": df}), [])


if __name__ == "__main__":
    unittest.main()
