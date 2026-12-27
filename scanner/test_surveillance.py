"""Surveillance file reading. Run: cd scanner && python -m unittest test_surveillance"""

import unittest
from datetime import date

import surveillance as S

HEAD = ["ScripCode", "Symbol", "Series", S.STAGES["gsm"], S.STAGES["lt"], S.INSOLVENCY, S.STAGES["st"], S.STAGES["esm"]]


def csv_of(*rows):
    return "\ufeff" + "\n".join(",".join(f'"{v}"' for v in r) for r in (HEAD, *rows))


class Surveillance(unittest.TestCase):
    def test_stages_and_series(self):
        got = S.parse(csv_of(
            ["NA", "PLAIN", "EQ", "100", "100", "100", "100", "100"],
            ["NA", "SMALL", "BE", "100", "100", "100", "100", "1"],
            ["NA", "WATCH", "EQ", "0", "100", "100", "1", "100"],
            ["NA", "BROKE", "BZ", "100", "4", "0", "100", "100"],
        ))
        self.assertEqual(got, {
            "SMALL": {"esm": 1, "t2t": True},
            "WATCH": {"gsm": 0, "st": 1},
            "BROKE": {"lt": 4, "ibc": True, "t2t": True, "bz": True},
        })

    def test_the_header_may_be_bare_and_an_error_page_is_skipped(self):
        bare = ",".join(HEAD) + "\nNA,X,BE,100,100,100,100,1"
        self.assertEqual(S.latest(lambda url: bare if "241226" in url else "<html>Not found</html>", date(2026, 12, 27))[1], {"X": {"esm": 1, "t2t": True}})

    def test_a_changed_file_is_refused(self):
        with self.assertRaises(ValueError):
            S.parse("Symbol,Series\nA,EQ")

    def test_latest_goes_back_over_holidays(self):
        day, rows = S.latest(lambda url: csv_of(["NA", "X", "BE", "100", "100", "100", "100", "2"]) if "241226" in url else None, date(2026, 12, 27))
        self.assertEqual((day, rows["X"]["esm"]), (date(2026, 12, 24), 2))
        self.assertIsNone(S.latest(lambda _url: None, date(2026, 12, 27)))


if __name__ == "__main__":
    unittest.main()
