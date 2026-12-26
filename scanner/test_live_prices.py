"""Run: cd scanner && python -m unittest test_live_prices"""

import unittest

import live_prices as L

DAY = "2026-12-23"


def row(symbol="AAA", series="EQ", last=100, high=101, low=99, stamp=f"{DAY} 10:35:10", chg=1.234):
    return {"symbol": symbol, "series": series, "lastTradedPrice": last, "highPrice": high, "lowPrice": low, "perChange": chg, "latestTimestamp": stamp}


class LivePrices(unittest.TestCase):
    def test_only_todays_traded_stocks_are_kept(self):
        rows = [row(), row("OLD", stamp="2026-12-22 16:00:27"), row("NONE", last=0, high=0, low=0), row("BOND", series="N1"), row("BAD", last="x")]
        self.assertEqual(L.compact(rows, DAY), ({"AAA": [100.0, 1.23, 101.0, 99.0]}, f"{DAY} 10:35:10"))

    def test_the_main_series_wins(self):
        for rows in ([row(series="BE", last=99.5), row()], [row(), row(series="BE", last=99.5)]):
            self.assertEqual(L.compact(rows, DAY)[0]["AAA"][0], 100.0)

    def test_the_value_traded_is_kept_but_not_for_sme_stocks(self):
        rows = [{**row(), "value": 7.288}, {**row("SMALL", series="SM"), "value": 3.2}, {**row("NIL"), "value": 0}]
        got = L.compact(rows, DAY)[0]
        self.assertEqual([len(got[s]) for s in ("AAA", "SMALL", "NIL")], [5, 4, 4])
        self.assertEqual(got["AAA"][4], 7.3)

    def test_a_full_answer_is_split_and_a_failure_is_counted(self):
        asked = []

        class Source:
            def stocks(self, tool, prefix):
                asked.append(prefix)
                if prefix == "Z":
                    raise OSError("down")
                return [row(prefix)] * (L.CAP if prefix == "S" else 1)

        _, failed = L.fetch(Source())
        self.assertEqual(failed, 2)
        self.assertIn("SA", asked)
        self.assertNotIn("AA", asked)

    def test_soon_after_the_open_is_stored_but_a_thin_or_old_answer_is_not(self):
        self.assertEqual(L.refuse(3627, 2100, 0), "")
        for bad in ((3627, 0, 0), (900, 900, 0), (3627, 2600, 4)):
            self.assertTrue(L.refuse(*bad), bad)


if __name__ == "__main__":
    unittest.main()
