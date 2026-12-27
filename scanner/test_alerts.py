"""Alert checks against a pretend database. Run: cd scanner && python -m unittest test_alerts"""

import os
import unittest
from unittest import mock

os.environ.setdefault("SUPABASE_URL", "http://test")
os.environ.setdefault("SUPABASE_SERVICE_KEY", "test")

import requests  # noqa: E402

import alerts as A  # noqa: E402

BASE = {"user_id": "u", "exchange": None, "symbol": None, "expires_at": None, "message": None, "active": True, "last_fired": None, "last_price": None}


def stock(**kw):
    return {**BASE, "id": "s", "scope": "stock", "exchange": "NSE", "symbol": "AAA", "condition": "crossing", "target": {"type": "value", "value": 105}, "trigger": "once", **kw}


class Alerts(unittest.TestCase):
    def setUp(self):
        self.log = []

    profiles: list[dict] = []

    def scan(self, alerts, prices, broken=()):
        """One scan; returns the stocks that fired. `broken`: alert ids whose log entry can't be saved."""
        fired = []

        def get(path):
            if path.startswith("alerts?"):
                return [dict(a) for a in alerts if a["active"]]
            if path.startswith("profiles"):
                return self.profiles
            if path.startswith("watchlist_items"):
                return [{"exchange": "NSE", "symbol": s} for s in prices]
            return list(self.log) if path.startswith("alert_log") else []

        def send(method, path, body=None, upsert=False):
            if path == "alert_log":
                if any(r["alert_id"] in broken for r in body):
                    raise requests.HTTPError("503")
                self.log.extend(body)
                fired.extend(r["symbol"] for r in body)
            for a in alerts:
                if path == f"alerts?id=eq.{a['id']}":
                    a.update(body)

        def candles(_ex, sym, _long):
            return {"t": [0, A.DAY_MS], "high": prices[sym], "low": prices[sym], "close": prices[sym]}

        with mock.patch.multiple(A, get=get, send=send, candles=candles, log=lambda _m: None), mock.patch.multiple(A.push, keys=lambda _k: (None, ""), publish=lambda *_a: None):
            A.main()
        return fired

    def test_no_alerts_after_access_ends(self):
        for who, fires in (({"status": "approved", "expires_at": "2000-01-01"}, False), ({"status": "removed", "expires_at": None}, False),
                           ({"status": "approved", "expires_at": "2999-01-01"}, True), ({"status": "approved", "expires_at": None}, True)):
            self.log, self.profiles = [], [{"id": "u", **who}]
            self.assertEqual(bool(self.scan([stock(condition="greater")], {"AAA": [100, 110]})), fires, who)

    def test_a_crossing_before_the_alert_was_made_does_not_fire(self):
        for made_at in (110, None):  # the price saved with it, or missing
            a = [stock(last_price=made_at)]
            self.assertEqual(self.scan(a, {"AAA": [100, 110]}), [])
            self.assertEqual(a[0]["last_price"], 110)
            self.assertEqual(self.scan(a, {"AAA": [100, 104]}), ["AAA"])

    def test_an_overnight_gap_after_the_alert_was_made_fires(self):
        self.assertEqual(self.scan([stock(last_price=100)], {"AAA": [100, 110]}), ["AAA"])

    def test_above_fires_even_without_a_saved_price(self):
        self.assertEqual(self.scan([stock(condition="greater")], {"AAA": [100, 110]}), ["AAA"])

    def test_a_daily_watch_list_alert_fires_once_per_stock(self):
        w = [{**BASE, "id": "w", "scope": "watchlist", "condition": "moving_up_pct", "target": {"type": "move", "amount": 5, "bars": 1}, "trigger": "daily"}]
        self.assertEqual(self.scan(w, {"AAA": [100, 106], "BBB": [100, 101]}), ["AAA"])
        self.assertEqual(self.scan(w, {"AAA": [100, 106], "BBB": [100, 108]}), ["BBB"])
        self.assertEqual(self.scan(w, {"AAA": [100, 106], "BBB": [100, 108]}), [])

    def test_an_alert_whose_log_was_not_saved_fires_next_time_and_does_not_stop_others(self):
        a = [stock(last_price=100), stock(id="t", symbol="BBB", last_price=100)]
        prices = {"AAA": [100, 110], "BBB": [100, 110]}
        self.assertEqual(self.scan(a, prices, broken={"s"}), ["BBB"])
        self.assertTrue(a[0]["active"])
        self.assertEqual(self.scan(a, prices), ["AAA"])
        self.assertFalse(a[0]["active"])


if __name__ == "__main__":
    unittest.main()
