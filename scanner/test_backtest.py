"""Backtest totals after costs and against the market. Run: cd scanner && python -m unittest test_backtest"""

import unittest

import backtest as B


def trade(signal, entry, exit_, ret, reason="trend"):
    return {"signal_date": signal, "entry_date": entry, "exit_date": exit_, "ret": ret, "days": 2, "reason": reason}


class Market(unittest.TestCase):
    dates = ["2026-01-01", "2026-01-02", "2026-01-05", "2026-01-06"]
    closes = [100.0, 102.0, float("nan"), 104.04]

    def test_the_index_is_measured_over_the_trades_own_days(self):
        rows = [
            trade("2026-01-01", "2026-01-01", "2026-01-02", 1),
            trade("2026-01-01", "2026-01-02", "2026-01-05", 1),  # no close that day: the last one before it
            trade("2026-01-01", "2026-01-02", "2026-01-06", 1),
            trade("2025-12-30", "2025-12-31", "2026-01-02", 1),  # before the index starts
        ]
        B.add_market(rows, self.dates, self.closes)
        self.assertEqual([r["market"] for r in rows], [2.0, 0.0, 2.0, None])

    def test_costs_months_and_the_two_periods(self):
        rows = [
            {**trade("2024-06-03", "2024-06-04", "2024-06-10", 3.0), "market": 1.0},
            {**trade("2024-07-03", "2024-07-04", "2024-07-10", 0.0), "market": 1.0},
            {**trade("2026-03-03", "2026-03-04", "2026-03-10", 2.0), "market": 0.5},
            {**trade("2026-12-01", "2026-12-02", "2026-12-04", -8.0), "market": 0.0},  # too recent for the periods
            {**trade("2026-12-01", "2026-12-02", "2026-12-23", 9.0, "open"), "market": 0.0},
        ]
        vs = B.summary(rows, "2026-12-23")["vs"]
        self.assertEqual((vs["trades"], vs["net"], vs["market"], vs["edge"]), (4, -1.2, 0.62, -1.82))
        self.assertEqual((vs["months"], vs["months_ahead"]), (3, 2))
        self.assertEqual((vs["older"]["trades"], vs["older"]["edge"]), (2, 0.05))
        self.assertEqual((vs["recent"]["trades"], vs["recent"]["edge"], vs["recent"]["to"]), (1, 1.05, "2026-09-04"))

    def test_without_an_index_the_totals_are_as_before(self):
        s = B.summary([trade("2026-01-01", "2026-01-01", "2026-01-02", 1)], "2026-12-23")
        self.assertNotIn("vs", s)
        self.assertEqual(s["avg_ret"], 1)


if __name__ == "__main__":
    unittest.main()
