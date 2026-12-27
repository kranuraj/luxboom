"""Run: cd scanner && python -m unittest test_market_calendar"""

import unittest
import urllib.error
from datetime import date
from unittest import mock

import market_calendar as M

TODAY = date(2026, 12, 26)
CLOSED = {date(2026, 12, 25)}


def past(symbol="AAA", close="22-DEC-2026", listed="-", kind="Equity", issue="Fresh Issue"):
    return {"symbol": symbol, "company": f"{symbol} Limited", "ipoStartDate": "18-DEC-2026", "ipoEndDate": close, "listingDate": listed, "priceRange": "Rs. 1,512 to Rs. 1,539.50", "securityType": kind, "issueType": issue}


class MarketCalendar(unittest.TestCase):
    def test_a_stock_lists_on_the_third_trading_day(self):
        self.assertEqual(M.listing_day(date(2026, 12, 21), CLOSED), date(2026, 12, 24))
        self.assertEqual(M.listing_day(date(2026, 12, 22), CLOSED), date(2026, 12, 28))  # over Christmas and a weekend

    def test_prices(self):
        self.assertEqual([M.prices(t) for t in ("Rs.100 to Rs.106", "Rs 12 to Rs.13", "Rs.81", "-", None)], [[100, 106], [12, 13], [81], [], []])

    def test_only_ipos_still_to_list_are_kept(self):
        rows = [past(), past("DONE", listed="24-DEC-2026"), past("DEBT1", kind="DEBT"), past("GONE", issue="Issue Withdrawn"), past("LATE", close="18-DEC-2026"), past("OLD", close="01-DEC-2026"), past("NOW", listed="26-DEC-2026", kind="SME")]
        ahead = [{"symbol": "NEXT", "companyName": "Next Limited", "issueStartDate": "28-Dec-2026", "issueEndDate": "30-Dec-2026", "issuePrice": "Rs.77 to Rs.81", "series": "SME", "status": "Forthcoming"}]
        got = M.ipos_from(ahead, rows, TODAY, CLOSED)
        self.assertEqual([(i["s"], i["lists"], i["sure"], i["sme"]) for i in got], [("NOW", "2026-12-26", True, True), ("AAA", "2026-12-28", False, False), ("NEXT", "2027-01-04", False, True), ("LATE", None, False, False)])
        self.assertEqual((got[1]["price"], got[2]["open"]), ([1512, 1539.5], "2026-12-28"))

    def test_results_only_soonest_and_most_traded_first(self):
        def meet(s, d, why="Financial Results/Dividend"):
            return {"symbol": s, "company": s, "purpose": why, "date": d}

        rows = [meet("SMALL", "28-Dec-2026"), meet("BIG", "05-Jan-2027"), meet("BIG", "04-Jan-2027"), meet("FUND", "28-Dec-2026", "Fund Raising"), meet("FAR", "12-Feb-2027"), meet("GONE", "24-Dec-2026")]
        self.assertEqual(M.results_from(rows, TODAY, {"BIG": 900.0}), [["BIG", "BIG", "2027-01-04", 900.0], ["SMALL", "SMALL", "2026-12-28", None]])

    def test_it_waits_quietly_for_its_table_but_other_failures_show(self):
        got = {"results": [], "upcoming": [], "open": [], "past": [past()] * 500, "holidays": {"CM": [{"tradingDate": "25-Dec-2026"}]}}
        for code, ends in ((404, 0), (500, None)):
            err = urllib.error.HTTPError("", code, "", None, None)
            with mock.patch.object(M, "fetch", return_value=got), mock.patch.object(M, "visitor", side_effect=OSError), mock.patch.object(M, "traded", return_value={}), mock.patch.object(M.L, "rest", side_effect=err), mock.patch.object(M.sys, "argv", ["x"]):
                if ends is None:
                    self.assertRaises(urllib.error.HTTPError, M.main)
                else:
                    self.assertEqual(M.main(), ends)

    def test_a_broken_answer_is_refused(self):
        good = {"results": [], "upcoming": [], "open": [], "past": [past()] * 500, "holidays": {"CM": [{"tradingDate": "25-Dec-2026"}]}}
        self.assertEqual(M.refuse(good), "")
        for broken in ({}, {**good, "past": []}, {**good, "holidays": {}}, {**good, "open": {"error": 1}}):
            self.assertTrue(M.refuse(broken))


if __name__ == "__main__":
    unittest.main()
