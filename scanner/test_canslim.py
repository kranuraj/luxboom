"""Run: python test_canslim.py"""

from __future__ import annotations

import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

import numpy as np
import pandas as pd

import canslim as C

DAYS = pd.bdate_range("2025-01-01", periods=400)


def stock(step: float) -> pd.DataFrame:
    """Rises `step` a day with a small dip every 4th day; more shares trade on the up days."""
    move = np.where(np.arange(len(DAYS)) % 4 == 0, -0.002, step)
    c = 100 * np.cumprod(1 + move)
    return pd.DataFrame({"Open": c, "High": c * 1.001, "Low": c * 0.999, "Close": c, "Volume": np.where(move > 0, 2e6, 1e6)}, index=DAYS)


def market(up: float = 0.001) -> dict[str, pd.DataFrame]:
    return {"LEAD": stock(0.006), **{f"S{i}": stock(up) for i in range(6)}}


class CanSlim(unittest.TestCase):
    def test_price_side_keeps_the_leader(self):
        self.assertEqual([s for s, _ in C.price_side(market(), DAYS[-1])], ["LEAD"])

    def test_no_names_in_a_falling_market(self):
        self.assertEqual(C.price_side(market(-0.004), DAYS[-1]), [])

    def test_market_is_up_when_the_average_rises_though_most_days_most_stocks_slip(self):
        day = np.arange(len(DAYS))
        def jumpy(k: int) -> pd.DataFrame:
            c = 100 * np.cumprod(np.where(day % 7 == k, 0.03, -0.001))
            return pd.DataFrame({"Open": c, "High": c, "Low": c, "Close": c, "Volume": np.full(len(DAYS), 1e6)}, index=DAYS)
        data = {"LEAD": stock(0.006), **{f"S{k}": jumpy(k) for k in range(7)}}
        self.assertEqual([s for s, _ in C.price_side(data, DAYS[-1])], ["LEAD"])

    def test_thin_or_old_stocks_are_left_out(self):
        self.assertIsNone(C.reading(stock(0.003).iloc[-100:], DAYS[-1]))
        self.assertIsNone(C.reading(stock(0.003), DAYS[-1] + pd.Timedelta(days=30)))

    def test_growth(self):
        q = {"2026-09-30": 150.0, "2025-09-30": 100.0}
        y = {"2023-03-31": 100.0, "2024-03-31": 120.0, "2025-03-31": 160.0, "2026-03-31": 216.0}
        self.assertEqual(C.growth(q, y, date(2026, 12, 30)), {"q": 50, "y": 29})

    def test_growth_is_missing_rather_than_guessed(self):
        today = date(2026, 12, 30)
        self.assertEqual(C.growth({"2026-09-30": 150.0, "2026-06-30": 100.0}, {}, today), {})
        self.assertEqual(C.growth({"2025-12-31": 150.0, "2024-12-31": 100.0}, {}, today), {})  # out of date
        self.assertEqual(C.growth({"2026-09-30": 150.0, "2025-09-30": -5.0}, {"2026-03-31": 1.0}, today), {})

    def test_hits_need_both_profit_tests_and_keep_what_was_read(self):
        q = {"2026-09-30": 150.0, "2025-09-30": 100.0}
        y = {"2023-03-31": 100.0, "2024-03-31": 120.0, "2025-03-31": 160.0, "2026-03-31": 216.0}
        with tempfile.TemporaryDirectory() as d, mock.patch.object(C.price_cache, "DIR", Path(d)), mock.patch.object(C, "date") as day, mock.patch.object(C, "fetch", return_value=(q, y)) as f, mock.patch.object(C.time, "sleep"):
            day.today.return_value = date(2026, 12, 30)
            day.fromisoformat = date.fromisoformat
            got = C.hits(market(), DAYS[-1])
            self.assertEqual([(s, i["qg"], i["yg"]) for s, i in got], [("LEAD", 50, 29)])
            C.hits(market(), DAYS[-1])
            self.assertEqual(f.call_count, 1)


if __name__ == "__main__":
    unittest.main()
