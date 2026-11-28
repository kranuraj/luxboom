"""Stock logos, collected once and stored with the website (public/logos/NSE/<SYMBOL>.webp).

For each stock: the company's official website (Wikidata by ISIN or NSE ticker, then Yahoo Finance's
company profile), then the best icon that site offers: the app icon it declares for phones
(apple-touch-icon) or the largest icon on its home page, else Google's favicon service. Shrunk to a
48x48 WebP (about 1-3 KB). Stocks with no website or only a tiny icon keep their letter mark. Nothing
goes into the database; the list of stocks with a logo is written to lib/logos.json for the site.

Usage: python logos.py <NSE equity list csv> [--limit N] [--yahoo] [--direct]
  --yahoo   also look up websites on Yahoo Finance (slower; needs open internet, e.g. GitHub Actions)
  --direct  fetch icons from the company sites themselves (needs open internet)
  --missing-only  only stocks that don't have a logo yet (a quick top-up run)
"""
import csv
import io
import json
import re
import sys
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "logos" / "NSE"
LIST = ROOT / "lib" / "logos.json"
SIZE = 48
MIN = 32  # smaller icons blown up look blurry: the letter mark is better
UA = {"User-Agent": "Mozilla/5.0 (compatible; LuxBoom logo collector; one-off, small)"}
WIKIDATA = "https://query.wikidata.org/sparql"
FAVICON = "https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url={}&size=128"


def col(row: dict, *names: str) -> str:
    for k, v in row.items():
        if k and k.strip().upper() in names:
            return (v or "").strip()
    return ""


def sparql(q: str) -> list[dict]:
    """A Wikidata query, tried three times (it is a busy free service); nothing if it stays down."""
    for attempt in range(3):
        try:
            r = requests.get(WIKIDATA, params={"query": q, "format": "json"}, headers=UA, timeout=120)
            r.raise_for_status()
            return r.json()["results"]["bindings"]
        except Exception as e:  # noqa: BLE001
            print(f"  Wikidata attempt {attempt + 1}: {e}", flush=True)
            time.sleep(15 * (attempt + 1))
    return []


def wikidata_sites(isins: list[str]) -> tuple[dict[str, str], dict[str, str]]:
    by_isin: dict[str, str] = {}
    for i in range(0, len(isins), 150):
        values = " ".join(f'"{x}"' for x in isins[i : i + 150])
        q = f"SELECT ?isin ?site WHERE {{ VALUES ?isin {{ {values} }} ?c wdt:P946 ?isin; wdt:P856 ?site. }}"
        for b in sparql(q):
            by_isin.setdefault(b["isin"]["value"], b["site"]["value"])
        time.sleep(1)
    q = "SELECT ?t ?site WHERE { ?c p:P414 ?s. ?s ps:P414 wd:Q638740; pq:P249 ?t. ?c wdt:P856 ?site. }"  # listed on NSE
    by_ticker = {b["t"]["value"].upper(): b["site"]["value"] for b in sparql(q)}
    return by_isin, by_ticker


def yahoo_site(sym: str) -> str | None:
    try:
        import yfinance as yf

        return yf.Ticker(f"{sym}.NS").info.get("website") or None
    except Exception:  # noqa: BLE001
        return None


class Icons(HTMLParser):
    """<link rel="apple-touch-icon" | "icon" href sizes> on a home page."""

    def __init__(self) -> None:
        super().__init__()
        self.found: list[tuple[int, str]] = []

    def handle_starttag(self, tag, attrs):
        if tag != "link":
            return
        a = {k: (v or "") for k, v in attrs}
        rel = a.get("rel", "").lower()
        if "icon" not in rel or not a.get("href") or a["href"].startswith("data:"):
            return
        m = re.match(r"(\d+)x\d+", a.get("sizes", ""))
        size = int(m.group(1)) if m else (180 if "apple" in rel else 32)
        if a["href"].lower().endswith(".svg"):
            size = 0  # can't rasterise SVG here; last resort
        self.found.append((size, a["href"]))


def load(url: str) -> Image.Image | None:
    try:
        r = requests.get(url, headers=UA, timeout=20)
        if r.status_code != 200 or not r.content or "html" in r.headers.get("content-type", ""):
            return None
        img = Image.open(io.BytesIO(r.content))
        if getattr(img, "n_frames", 1) > 1 or img.format == "ICO":
            # .ico files hold several sizes: take the largest.
            sizes = getattr(img, "ico", None) and img.ico.sizes()
            if sizes:
                img = img.ico.getimage(max(sizes))
        return img.convert("RGBA")
    except Exception:  # noqa: BLE001
        return None


def direct_icon(site: str) -> Image.Image | None:
    """The site's own best icon: declared icons by size, then /apple-touch-icon.png."""
    try:
        r = requests.get(site, headers=UA, timeout=20)
        base = r.url
        p = Icons()
        p.feed(r.text[:400_000])
        cands = [urljoin(base, h) for _, h in sorted(p.found, reverse=True)]
    except Exception:  # noqa: BLE001
        base, cands = site, []
    root = f"{urlparse(base).scheme or 'https'}://{urlparse(base).netloc or urlparse(site).netloc}"
    cands += [root + "/apple-touch-icon.png", root + "/apple-touch-icon-precomposed.png"]
    best: Image.Image | None = None
    for u in cands[:6]:
        img = load(u)
        if img and (best is None or min(img.size) > min(best.size)):
            best = img
            if min(best.size) >= 96:
                break
    return best


def google_icon(site: str) -> Image.Image | None:
    r = requests.get(FAVICON.format(requests.utils.quote(site, safe="")), headers=UA, timeout=30)
    if r.status_code != 200 or not r.content:
        return None
    return Image.open(io.BytesIO(r.content)).convert("RGBA")


def square(img: Image.Image) -> Image.Image | None:
    box = img.getbbox()
    if not box:
        return None
    img = img.crop(box)
    if min(img.size) < MIN // 2 or max(img.size) < MIN:
        return None
    side = max(img.size)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.paste(img, ((side - img.width) // 2, (side - img.height) // 2))
    return sq.resize((SIZE, SIZE), Image.LANCZOS)


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    use_yahoo, use_direct = "--yahoo" in sys.argv, "--direct" in sys.argv
    rows = []
    for r in csv.DictReader(open(sys.argv[1], newline="", encoding="utf-8-sig")):
        sym, isin, series = col(r, "SYMBOL"), col(r, "ISIN CODE", "ISIN NUMBER"), col(r, "SERIES")
        if sym and isin and series in ("", "EQ", "BE", "BZ", "SM", "ST"):
            rows.append((sym, isin))
    rows = rows[:limit] if limit else rows
    OUT.mkdir(parents=True, exist_ok=True)
    have = set(json.loads(LIST.read_text())) if LIST.exists() else set()
    # File names use "_" for "-" (BAJAJ-AUTO -> BAJAJ_AUTO.webp), as the website looks them up.
    fname = lambda sym: sym.replace("-", "_")  # noqa: E731
    if "--missing-only" in sys.argv:
        rows = [(s, i) for s, i in rows if fname(s) not in have]
    by_isin, by_ticker = wikidata_sites([i for _, i in rows])
    print(f"{len(rows)} stocks; Wikidata knows {sum(1 for s, i in rows if by_isin.get(i) or by_ticker.get(s))} websites", flush=True)
    stored, why = 0, {"no website": 0, "no usable icon": 0}
    for n, (sym, isin) in enumerate(rows, 1):
        site = by_isin.get(isin) or by_ticker.get(sym) or (yahoo_site(sym) if use_yahoo else None)
        if not site:
            why["no website"] += 1
            continue
        if not site.startswith("http"):
            site = "https://" + site
        img = None
        try:
            raw = direct_icon(site) if use_direct else None
            img = square(raw) if raw else None
            if img is None:
                g = google_icon(site)
                img = square(g) if g else None
        except Exception as e:  # noqa: BLE001
            print(f"  {sym}: {e}", flush=True)
        if img is None:
            why["no usable icon"] += 1
            continue
        img.save(OUT / f"{fname(sym)}.webp", "WEBP", quality=80, method=6)
        have.add(fname(sym))
        stored += 1
        if n % 100 == 0:
            print(f"  {n}/{len(rows)}: {stored} logos so far", flush=True)
    LIST.write_text(json.dumps(sorted(have), separators=(",", ":")) + "\n")
    total = sum(p.stat().st_size for p in OUT.glob("*.webp"))
    print(f"Stored {stored} logos this run ({why}); {len(have)} in all, {total / 1024:.0f} KB together.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
