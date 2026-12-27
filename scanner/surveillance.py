"""NSE's surveillance measures per stock, from its daily indicator file (REG1_IND<ddmmyy>.csv).

In that file "100" means "not under this measure"; otherwise the number is the stage."""

import csv
import io
from datetime import date, timedelta

URL = "https://nsearchives.nseindia.com/content/cm/REG1_IND{:%d%m%y}.csv"
STAGES = {
    "esm": "ESM",
    "gsm": "GSM",
    "lt": "Long_Term_Additional_Surveillance_Measure (Long Term ASM)",
    "st": "Short_Term_Additional_Surveillance_Measure (Short Term ASM)",
}
INSOLVENCY = "Insolvency_Resolution_Process(IRP)"
T2T_SERIES = {"BE", "BZ", "ST", "SZ"}  # trade-to-trade: every buy and sell is delivered, no intraday


def parse(text: str) -> dict[str, dict]:
    """symbol -> flags, only for stocks with at least one. Raises if the file isn't the expected one."""
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    missing = [c for c in ("Symbol", "Series", INSOLVENCY, *STAGES.values()) if c not in (reader.fieldnames or [])]
    if missing:
        raise ValueError(f"columns missing: {', '.join(missing)}")
    out: dict[str, dict] = {}
    for row in reader:
        symbol = (row["Symbol"] or "").strip().upper()
        flags: dict = {}
        for key, column in STAGES.items():
            value = (row[column] or "").strip()
            if value.isdigit() and value != "100":
                flags[key] = int(value)
        if (row[INSOLVENCY] or "").strip() not in ("", "100"):
            flags["ibc"] = True
        series = (row["Series"] or "").strip().upper()
        if series in T2T_SERIES:
            flags["t2t"] = True
        if series in ("BZ", "SZ"):
            flags["bz"] = True  # moved there for not meeting listing rules
        if symbol and flags:
            out.setdefault(symbol, {}).update(flags)
    return out


def is_file(text: str) -> bool:
    """The indicator file, not an error page. NSE has sent the header both bare and quoted."""
    return text.lstrip("\ufeff").lstrip('"').startswith("ScripCode")


def latest(fetch, today: date) -> tuple[date, dict[str, dict]] | None:
    """The newest file of the last 10 days. `fetch(url)` gives its text, or None."""
    for back in range(10):
        day = today - timedelta(days=back)
        text = fetch(URL.format(day))
        if text and is_file(text):
            return day, parse(text)
    return None
