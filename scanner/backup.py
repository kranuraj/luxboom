"""Weekly backup of the member and terms tables to one JSON file. Standard library only.

Usage: python backup.py OUT.json
Needs SUPABASE_URL and SUPABASE_SERVICE_KEY. The workflow encrypts the file before it leaves the
runner; the plain file is never uploaded.
"""

import json
import os
import sys
import urllib.request
from datetime import datetime, timezone

TABLES = ["profiles", "settings", "terms_documents", "terms_acceptances", "feed_meta"]
PAGE = 1000


def fetch(table: str) -> list:
    base = os.environ["SUPABASE_URL"].rstrip("/").removesuffix("/rest/v1")
    key = os.environ["SUPABASE_SERVICE_KEY"]
    rows: list = []
    while True:
        req = urllib.request.Request(
            f"{base}/rest/v1/{table}?select=*",
            headers={"apikey": key, "Authorization": f"Bearer {key}", "Range": f"{len(rows)}-{len(rows) + PAGE - 1}"},
        )
        with urllib.request.urlopen(req, timeout=60) as r:
            page = json.load(r)
        rows.extend(page)
        if len(page) < PAGE:
            return rows


def main() -> int:
    out = sys.argv[1] if len(sys.argv) > 1 else "backup.json"
    backup = {"taken_at": datetime.now(timezone.utc).isoformat(), "tables": {}}
    for table in TABLES:
        try:
            backup["tables"][table] = fetch(table)
        except Exception as e:  # noqa: BLE001
            print(f"::error::Couldn't read {table}: {e}")
            return 1
        print(f"{table}: {len(backup['tables'][table])} rows")
    with open(out, "w") as f:
        json.dump(backup, f, ensure_ascii=False, default=str)
    return 0


if __name__ == "__main__":
    sys.exit(main())
