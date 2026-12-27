"""What each IPO's page shows: its terms, the bids by investor type, and three years of figures from its
prospectus. All from NSE's own site. Anything missing or unclear is left out, never guessed.
"""

from __future__ import annotations

import io
import json
import re
import subprocess
import tempfile
import urllib.parse
import urllib.request
import zipfile

import prospectus

FILES = "https://nsearchives.nseindia.com/content/ipo"
READER = 1  # raise it to have every prospectus read again with a better reader
MOST_BYTES = 90_000_000
CRORE = {"m": 0.1, "l": 0.01, "c": 1.0}  # million, lakh, crore
AMOUNT = re.compile(r"([\d,]+(?:\.\d+)?)\s*(million|mn|lakh|lac|crore|cr)", re.I)
SHARES = re.compile(r"\d[\d,]{4,}")
FRESH = re.compile(r"fresh (?:issue|offer)", re.I)
SALE = re.compile(r"offer for sale|\bofs\b", re.I)
WHO = ((re.compile(r"qualified inst", re.I), "q"), (re.compile(r"non.?institutional investors$", re.I), "n"), (re.compile(r"retail|individual investor", re.I), "r"), (re.compile(r"total$", re.I), "t"))


def num(text) -> float | None:
    try:
        return float(str(text).replace(",", ""))
    except ValueError:
        return None


def crore(text: str, price: float | None) -> float | None:
    """The first amount in the text, or its shares at the top of the price band."""
    if m := AMOUNT.search(text):
        return round(num(m[1]) * CRORE[m[2][0].lower()], 1)
    m = SHARES.search(text)
    return round(num(m[0]) * price / 1e7, 1) if m and price else None


def split_of(text: str, kind: str, price: float | None) -> list[float] | None:
    """[new shares, sold by holders] in crore, from NSE's sentence on the issue; None when it isn't clear."""
    text = re.split(r"\(|\bincluding\b", text.replace('"', ""), maxsplit=1, flags=re.I)[0]
    text = re.sub(r"offer of offer for sale", "offer for sale", text, flags=re.I)
    fresh, sale = FRESH.search(text), SALE.search(text)
    wants = (bool(re.search("fresh", kind, re.I)), bool(re.search("sale", kind, re.I)))
    if not any(wants):
        wants = (bool(fresh), bool(sale))  # not listed yet: only the sentence says
    if not any(wants) or (fresh and sale and sale.start() < fresh.start()):
        return None
    if not fresh and not sale:
        whole = crore(text, price)
        return None if all(wants) or not whole else [whole, 0] if wants[0] else [0, whole]
    if (bool(fresh), bool(sale)) != wants:
        return None  # the sentence and the kind disagree
    a = crore(text[fresh.end() : sale.start() if sale else None], price) if fresh else 0
    b = crore(text[sale.end() :], price) if sale else 0
    return [a, b] if (a or not wants[0]) and (b or not wants[1]) else None


def offered(text: str) -> float | None:
    """All the shares on offer, when NSE gives them (the largest number followed by "shares")."""
    found = [num(m) for m in re.findall(r"(\d[\d,]{4,})\s*(?:equity )?shares", text or "", re.I)]
    return max(found) if found else None


def bids_from(rows: list[dict], shares: float | None) -> dict | None:
    """Times subscribed, both exchanges together: q institutions, n large investors, r small ones, t the whole issue.
    NSE doesn't say what was set aside for each on SME issues: `shares` (all on offer) divides them then."""
    out = {}
    for r in rows:
        name = str(r.get("category") or "").strip()
        key = next((k for p, k in WHO if p.search(name)), None) if "(" not in str(r.get("srNo")) and "." not in str(r.get("srNo")) else None
        if key and key not in out:
            times = num(r.get("noOfSharesBid")) or 0
            times = times / shares if shares else num(r.get("noOfTotalMeant"))
            if times is not None:
                out[key] = round(times, 2)
    return out if out.get("t") else None


def text_of(symbol: str) -> str:
    with urllib.request.urlopen(urllib.request.Request(f"{FILES}/RHP_{urllib.parse.quote(symbol)}.zip", headers={"User-Agent": "Mozilla/5.0"}), timeout=90) as r:
        body = r.read(MOST_BYTES + 1)
    pdfs = [f for f in zipfile.ZipFile(io.BytesIO(body)).infolist() if f.filename.lower().endswith(".pdf")]
    biggest = max(pdfs, key=lambda f: f.file_size)
    if len(body) > MOST_BYTES or biggest.file_size > MOST_BYTES:
        raise ValueError("too large")
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(zipfile.ZipFile(io.BytesIO(body)).read(biggest))
        f.flush()
        return subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, timeout=120, check=True).stdout.decode("utf8", "ignore")


def add(get, ipo: dict, before: dict | None) -> None:
    """Puts what is known into `ipo` (keys: kind, lot, size, bids, fin, doc, read). `get` reads a path of NSE's site;
    `before` is the same IPO as stored last time."""
    s, series = urllib.parse.quote(ipo["s"]), "SME" if ipo["sme"] else "EQ"
    before = before or {}
    try:
        d = get(f"ipo-detail?symbol={s}&series={series}")
        info = {str(i.get("title")).strip(): str(i.get("value") or "").strip().strip('"') for i in (d.get("issueInfo") or {}).get("dataList") or []}
        size = info.get("Issue Size", "")
        lot = re.search(r"\d[\d,]*", info.get("Bid Lot") or info.get("Lot Size") or info.get("Minimum Order Quantity") or "")
        price = ipo["price"][-1] if ipo["price"] else None
        ipo["kind"] = (d.get("metaInfo") or {}).get("industry") or before.get("kind")
        ipo["lot"] = int(num(lot[0])) if lot else before.get("lot")
        ipo["size"] = split_of(size, str(ipo.pop("type", "") or ""), price) or before.get("size")
        rows = get(f"ipo-active-category?symbol={s}&series={series}").get("dataList") or []
        ipo["bids"] = (bids_from(rows, offered(size) if ipo["sme"] else None) if not ipo["sme"] or offered(size) else None) or before.get("bids")
    except Exception as e:  # noqa: BLE001
        print(f"{ipo['s']}: no details ({type(e).__name__})")
        ipo.update({k: before.get(k) for k in ("kind", "lot", "size", "bids")})
    ipo.pop("type", None)
    if before.get("read") == READER:
        ipo.update({k: before.get(k) for k in ("fin", "doc", "read")})
        return
    try:
        ipo["fin"] = prospectus.figures(text_of(ipo["s"]))
        ipo["doc"], ipo["read"] = True, READER
    except Exception as e:  # noqa: BLE001
        print(f"{ipo['s']}: prospectus not read ({type(e).__name__} {str(e)[:60]})")  # tried again next time


def stored(rest) -> dict[str, dict]:
    """The IPOs as last stored, by symbol; empty when they can't be had (everything is then read again)."""
    try:
        rows = rest("GET", "market_calendar?select=ipos&id=eq.1")
        return {i["s"]: i for i in rows[0]["ipos"]} if rows else {}
    except Exception as e:  # noqa: BLE001
        print(f"Nothing kept from last time: {type(e).__name__}")
        return {}
