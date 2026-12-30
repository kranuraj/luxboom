"""Run: python test_big_movers.py"""

from __future__ import annotations

import unittest
from unittest import mock

import numpy as np
import pandas as pd

import big_movers as B

DAYS = pd.bdate_range("2024-01-01", periods=400)


def stock(after: float) -> pd.DataFrame:
    """Flat for 300 days, a push above the range on day 300, then `after` a day."""
    c = np.full(len(DAYS), 100.0)
    c[300:] = 103 * np.cumprod(np.r_[1, np.full(len(DAYS) - 301, 1 + after)])
    return pd.DataFrame({"Open": c, "High": c * 1.005, "Low": c * 0.995, "Close": c, "Volume": np.full(len(DAYS), 1e6)}, index=DAYS)


class BigMovers(unittest.TestCase):
    def test_a_winner_and_a_failure_are_told_apart(self):
        got = {x["symbol"]: x for x in B.find({"UP": stock(0.01), "DOWN": stock(-0.002), "SO": stock(0.003)})}
        self.assertTrue(got["UP"]["won"])
        self.assertFalse(got["DOWN"]["won"])
        self.assertNotIn("SO", got)  # in between: neither

    def test_unfinished_stories_are_left_out(self):
        self.assertEqual(B.find({"UP": stock(0.01).iloc[:330]}), [])

    def test_the_shelf_keeps_both_kinds_with_their_picture_and_words(self):
        shelf = B.rows({"UP": stock(0.01), "DOWN": stock(-0.002)})
        self.assertEqual(sorted((x["symbol"], x["won"]) for x in shelf), [("DOWN", False), ("UP", True)])
        up = next(x for x in shelf if x["won"])
        self.assertEqual((up["pic"]["at"], len(up["pic"]["b"])), (59, 360))
        self.assertIn("Above the 10, 20, 50, 200 EMA", up["note"])
        self.assertIn("Top after 60 sessions", up["after"])
        self.assertEqual(next(x for x in shelf if not x["won"])["after"], "")

    def test_publish_does_nothing_without_the_table(self):
        with mock.patch.object(B.requests, "get", return_value=mock.Mock(status_code=404)), mock.patch.object(B.requests, "post") as post:
            B.publish({"UP": stock(0.01)}, "NSE", "u", {}, log=lambda _: None)
            post.assert_not_called()


if __name__ == "__main__":
    unittest.main()
