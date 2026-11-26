"""Stock logos, collected once and stored with the website (public/logos/NSE/<SYMBOL>.webp).

For each stock: its company's official website from Wikidata (matched by ISIN), then that site's icon
through Google's favicon service, shrunk to a 48x48 WebP (about 1-3 KB). Icons that are missing, the
generic globe, or too small to be a logo are skipped; those stocks keep their letter mark. Nothing goes
into the database. The list of stocks with a logo is written to lib/logos.json for the site.

Usage: python logos.py <csv with Symbol and ISIN Code columns> [--limit N]
"""
import csv
import io
import json
import sys
import time
from pathlib import Path

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "logos" / "NSE"
LIST = ROOT / "lib" / "logos.json"
SIZE = 48
UA = {"User-Agent": "LuxBoom logo collector (one-off, small)"}
WIKIDATA = "https://query.wikidata.org/sparql"
FAVICON = "https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url={}&size=128"


def by_ticker() -> dict[str, str]:
    """NSE ticker -> official website, from Wikidata (listed on NSE, Q638740, with a ticker qualifier)."""
    q = "SELECT ?t ?site WHERE { ?c p:P414 ?s. ?s ps:P414 wd:Q638740; pq:P249 ?t. ?c wdt:P856 ?site. }"
    r = requests.get(WIKIDATA, params={"query": q, "format": "json"}, headers=UA, timeout=120)
    r.raise_for_status()
    return {b["t"]["value"].upper(): b["site"]["value"] for b in r.json()["results"]["bindings"]}


def websites(isins: list[str]) -> dict[str, str]:
    """ISIN -> official website, from Wikidata (P946 ISIN, P856 official website)."""
    out: dict[str, str] = {}
    for i in range(0, len(isins), 150):
        values = " ".join(f'"{x}"' for x in isins[i : i + 150])
        q = f"SELECT ?isin ?site WHERE {{ VALUES ?isin {{ {values} }} ?c wdt:P946 ?isin; wdt:P856 ?site. }}"
        r = requests.get(WIKIDATA, params={"query": q, "format": "json"}, headers=UA, timeout=60)
        r.raise_for_status()
        for b in r.json()["results"]["bindings"]:
            out.setdefault(b["isin"]["value"], b["site"]["value"])
        time.sleep(1)
    return out


def icon(site: str) -> Image.Image | str:
    r = requests.get(FAVICON.format(requests.utils.quote(site, safe="")), headers=UA, timeout=30)
    # 404 means no icon (the service would otherwise send its generic globe).
    if r.status_code != 200 or not r.content:
        return f"no icon ({r.status_code})"
    img = Image.open(io.BytesIO(r.content)).convert("RGBA")
    if min(img.size) < 32:  # a tiny favicon blown up looks blurry: the letter mark is better
        return f"too small ({min(img.size)}px)"
    # Trim blank margins, then centre on a square.
    box = img.getbbox()
    if box:
        img = img.crop(box)
    side = max(img.size)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.paste(img, ((side - img.width) // 2, (side - img.height) // 2))
    return sq.resize((SIZE, SIZE), Image.LANCZOS)


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    rows = [(r["Symbol"].strip(), r["ISIN Code"].strip()) for r in csv.DictReader(open(sys.argv[1], newline="", encoding="utf-8-sig"))]
    rows = rows[:limit] if limit else rows
    OUT.mkdir(parents=True, exist_ok=True)
    have = set(json.loads(LIST.read_text())) if LIST.exists() else set()
    sites = websites([isin for _, isin in rows])
    tick = by_ticker()
    found = {sym: sites.get(isin) or tick.get(sym) for sym, isin in rows}
    print(f"{len(rows)} stocks, {sum(1 for v in found.values() if v)} with a website on Wikidata", flush=True)
    stored = 0
    why: dict[str, int] = {}
    for sym, isin in rows:
        site = found[sym]
        if not site:
            continue
        try:
            img = icon(site)
        except Exception as e:  # noqa: BLE001
            print(f"  {sym}: {e}")
            continue
        if isinstance(img, str):
            why[img] = why.get(img, 0) + 1
            continue
        img.save(OUT / f"{sym}.webp", "WEBP", quality=80, method=6)
        have.add(sym)
        stored += 1
        time.sleep(0.2)
    LIST.write_text(json.dumps(sorted(have), separators=(",", ":")) + "\n")
    total = sum(p.stat().st_size for p in OUT.glob("*.webp"))
    print("Skipped:", why)
    print(f"Stored {stored} logos; {len(have)} in all, {total / 1024:.0f} KB together.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
