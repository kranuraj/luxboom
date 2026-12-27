"""Run: cd scanner && python -m unittest test_ipo_details"""

import unittest
from unittest import mock

import ipo_details as D
import prospectus as P

TABLE = """
                                                                                   (₹ in million)
   Particulars                              Six months      Fiscal 2026     Fiscal 2025     Fiscal 2024
                                             ended
                                           September 30,
                                              2026
Revenue from operations                      5,496.46        8,708.79        8,906.50        7,942.49
Restated profit for the year (V-VI)            306.39          534.51         (437.94)         321.03
Net worth                                    2,458.70        2,149.31        2,261.40        1,823.45
Diluted EPS (in ₹)                               5.32            6.75            5.44            3.91
"""


class IpoDetails(unittest.TestCase):
    def test_figures_need_two_tables_that_agree(self):
        self.assertIsNone(P.figures(TABLE))
        got = P.figures(TABLE + "\n" * 80 + TABLE)
        self.assertEqual(got["y"], [2024, 2025, 2026])  # the half year is left out
        self.assertEqual((got["sales"], got["profit"]), ([794.25, 890.65, 870.88], [32.1, -43.79, 53.45]))  # crore
        self.assertEqual((got["worth"], got["eps"], got["debt"]), (214.93, 6.75, None))

    def test_a_subsidiary_s_table_is_not_the_company_s(self):
        other = TABLE
        for old, new in (("8,708.79", "12.00"), ("8,906.50", "11.00"), ("7,942.49", "10.00"), ("534.51", "0.10"), ("(437.94)", "0.20"), ("321.03", "0.30")):
            other = other.replace(old, new.rjust(len(old)))
        got = P.figures(("\n" * 80).join([TABLE, other, TABLE, other, TABLE]))
        self.assertEqual(got["profit"][2], 53.45)
        self.assertIsNone(P.figures(("\n" * 80).join([TABLE, other, TABLE, other])))  # no way to tell

    def test_units(self):
        lakhs = TABLE.replace("million", "lakhs")
        self.assertEqual(P.figures(lakhs + "\n" * 80 + lakhs)["sales"][2], 87.09)
        self.assertIsNone(P.figures((TABLE + "\n" * 80 + TABLE).replace("(₹ in million)", "")))  # no unit, no figures

    def test_what_is_new_money_and_what_is_sold(self):
        both = "Fresh + Offer for sale"
        self.assertEqual(D.split_of('"Initial Public Offer of Fresh Issue up to Rs. 12,000 million and Offer for Sale up to Rs. 19,000 million (including Employee portion up to Rs.300 million)"', both, 1053), [1200, 1900])
        self.assertEqual(D.split_of("Fresh Issue upto 86,40,000 Equity Shares and Offer of Offer for sale of up to 9,59,548 Equity Shares", both, 121), [104.5, 11.6])
        self.assertEqual(D.split_of("Initial Public Offer of up to 2,34,00,000 Equity shares", "Fresh Issue", 99), [231.7, 0])
        self.assertEqual(D.split_of("Offer for Sale of up to 1,00,00,000 Equity Shares", "", 100), [0, 100])
        self.assertIsNone(D.split_of("Initial Public Offer of 64,68,000 Equity Shares", both, 90))
        self.assertIsNone(D.split_of("Offer for Sale of up to 1,29,01,000 Equity Shares", "Fresh Issue", 90))

    def test_bids(self):
        def row(n, name, bid, times):
            return {"srNo": n, "category": name, "noOfSharesBid": bid, "noOfTotalMeant": times}

        rows = [row("1", "Qualified Institutional Buyers(QIBs)", "3000", "177.999"), row("1(a)", "Foreign Institutional Investors(FIIs)", "900", ""), row("2", "Non Institutional Investors", "600", "46.5"), row("2.1", "Non Institutional Investors(Bid amount of more than Ten Lakh Rupees)", "400", "50"), row("3", "Retail Individual Investors(RIIs)", "200", "7.8"), row(None, "Total", "3800", "64.7")]
        self.assertEqual(D.bids_from(rows, None), {"q": 178.0, "n": 46.5, "r": 7.8, "t": 64.7})
        self.assertEqual(D.bids_from(rows, 100), {"q": 30, "n": 6, "r": 2, "t": 38})
        self.assertIsNone(D.bids_from([], None))
        self.assertEqual(D.offered("Fresh Issue of up to 36,94,000 equity shares including Market Maker portion of 1,86,000 equity shares"), 3694000)

    def test_a_prospectus_is_read_once_and_a_failure_loses_nothing(self):
        ipo = {"s": "AAA", "sme": False, "price": [95, 100], "type": "Fresh Issue"}
        had = {"kind": "Tea", "lot": 10, "size": [1, 0], "bids": {"t": 2}, "fin": {"y": [1]}, "doc": True, "read": D.READER}
        with mock.patch.object(D, "text_of", side_effect=AssertionError):
            one = dict(ipo)
            D.add(mock.Mock(side_effect=OSError), one, had)
            self.assertEqual({k: one[k] for k in had}, had)
            self.assertNotIn("type", one)
        with mock.patch.object(D, "text_of", side_effect=OSError):
            two = dict(ipo)
            D.add(lambda path: {}, two, None)
            self.assertNotIn("read", two)  # tried again next time


if __name__ == "__main__":
    unittest.main()
