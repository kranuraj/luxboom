import unittest
from datetime import date

import pandas as pd

import new_listings


def candles(n: int, last: str) -> pd.DataFrame:
    days = pd.date_range(end=last, periods=n)
    return pd.DataFrame({"Close": [100.0 + k for k in range(n)]}, index=days)


class NewListings(unittest.TestCase):
    def test_only_stocks_too_new_to_scan(self):
        hist = {"NEW": candles(10, "2027-01-01"), "OLD": candles(40, "2027-01-01"), "QUIET": candles(5, "2026-11-02"), "SEEN": candles(3, "2027-01-01")}
        young = new_listings.pick(hist, ["NEW", "OLD", "QUIET", "SEEN", "NODATA"], {"SEEN"}, date(2027, 1, 1), 35)
        self.assertEqual(list(young), ["NEW"])

    def test_listed_today_is_asked_from_yahoo(self):
        listed = {"TODAY": "2027-01-01", "HAVE": "2026-12-28", "LONG_AGO": "2026-06-01", "NEXT": "2027-01-05", "NO_DATE": None}
        self.assertEqual(new_listings.just_listed(listed, {"HAVE"}, date(2027, 1, 1)), ["TODAY"])

    def test_search_rows_carry_price_and_change(self):
        got = new_listings.rows({"B": candles(2, "2027-01-01"), "A": candles(1, "2027-01-01")}, {"B": "B Limited"})
        self.assertEqual(got, [["A", "A", 100.0, None], ["B", "B Limited", 101.0, 1.0]])


if __name__ == "__main__":
    unittest.main()
