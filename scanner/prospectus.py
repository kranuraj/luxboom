"""Three years of a company's figures from the text of its IPO prospectus (pdftotext -layout).

A prospectus repeats its main figures in many tables. Each table that names its years and its unit gives
one vote. Sales count when at least two tables agree and no other three years have as many votes; profit and
the rest must stand in a table beside those same sales. When in doubt there is no figure at all.
Checked against Yahoo's for 2026's IPOs (tests in test_prospectus.py).
"""

from __future__ import annotations

import re
from collections import Counter

NUMBER = re.compile(r"\(?-?\d[\d,]*\.\d+\)?(?!\d)|\(?-?\d{1,3}(?:,\d{2,3})+\)?(?![\d.])")
YEAR = re.compile(r"(?<![\d,.])20[12]\d(?![\d,.]\d)|(?<=FY)\s?'?\d\d(?!\d)", re.I)
UNIT = re.compile(r"\b(millions?|lakhs?|lacs?|crores?)\b", re.I)
CRORE = {"m": 0.1, "l": 0.01, "c": 1.0}  # million, lakh, crore
PART = re.compile(r"month|quarter|\bjun|\bsep|\bdec|\bnine\b|\bsix\b|\bthree\b", re.I)  # part of a year
LOOK_UP = 45  # lines from a row to its table's heading
SAME_TABLE = 60  # lines between two rows taken to stand in one table

PERIOD = r"( for( the)?( (period|year|fiscal|financial year)( (and )?(period|year|fiscal))?)?( ended)?)?"
ROWS = {
    "sales": re.compile(r"(total )?revenue from operations?"),
    "profit": re.compile(r"(restated )?(consolidated )?(net )?(profit|pat|profit loss|loss profit)s?( after tax(es)?| pat)*" + PERIOD + r"( pat| after tax(es)?)?"),
    "worth": re.compile(r"(restated |total )?net ?worth( as restated)?"),
    "debt": re.compile(r"(total )?(borrowings?|debt)"),
    "eps": re.compile(r"(restated )?(diluted( restated)? (eps|(earnings?|profit)( loss)? per( equity)? share)|(eps|earnings? per( equity)? share) (basic and )?diluted|(basic and )?diluted)( restated)?" + PERIOD),
}
VAGUE = {"profit", "profits", "profit loss", "net profit", "borrowings", "borrowing", "debt"}  # say too little: before tax, one part of the debt


def number(text: str) -> float:
    value = float(re.sub(r"[^\d.]", "", text))
    return -value if text.lstrip().startswith(("(", "-")) else value


def label(text: str) -> str:
    """"(i) Restated Profit/(loss) for the year (₹ in million)*" → "restated profit loss for the year"."""
    text = re.sub(r"^\s*\(?[a-z0-9]{1,4}[).]\s+", " ", text.lower())
    text = re.sub(r"\((?:in )?(?:₹|rs\.?|inr|`)?[^()]*(?:million|lakh|lac|crore|₹|rs\.?|inr)[^()]*\)|\(\w{1,3}\)|[₹`]", " ", text)
    text = re.sub(r"\b(in|rs\.?|inr|millions?|lakhs?|lacs?|crores?)\b", " ", text)
    text = " ".join(re.sub(r"[^a-z ]", " ", text).split())
    text = re.sub(r"( refer( to)?)?( restated)? note.*$", "", text)
    return re.sub(r"( [a-hj-z]| [ivx]+)+$", "", text)  # the letters of a sum: "profit for the year (V-VI)"


def years_above(lines: list[str], i: int, cells: list[tuple[float, float]]) -> tuple[list[int | None], str] | None:
    """The full year each column stands for (None: part of a year, or not known) and the words around the heading."""
    for j in range(i - 1, max(-1, i - LOOK_UP), -1):
        if len(YEAR.findall(lines[j])) < 2 or re.search(r"\d\.\d", lines[j]):
            continue
        block = [j]
        for step in (-1, 1):
            k = j + step
            while 0 <= k < i and abs(k - j) <= 5 and lines[k].strip() and not NUMBER.search(re.sub(r"\b3[01], 20\d\d", "", lines[k])):
                block.append(k)
                k += step
        words: list[list[str]] = [[] for _ in cells]
        left = cells[0][0] - 12
        for k in sorted(block):
            for w in re.finditer(r"\S+", lines[k]):
                mid = (w.start() + w.end()) / 2
                if mid < left:
                    continue
                near = min(range(len(cells)), key=lambda c: abs((cells[c][0] + cells[c][1]) / 2 - mid))
                words[near].append(w.group())
        out: list[int | None] = []
        for w in words:
            text = " ".join(w)
            found = {int(y.strip(" '")) % 100 + 2000 for y in YEAR.findall(text)}
            out.append(found.pop() if len(found) == 1 and not PART.search(text) and "%" not in text else None)
        full = [y for y in out if y]
        if not full or len(set(full)) != len(full):
            return None
        return out, " ".join(lines[max(0, j - 8) : i])
    return None


def rows_of(text: str) -> list[tuple[int, str, dict[int, float]]]:
    """Every row that names one of the figures: its line, which figure, and its value in crore for each full year."""
    lines = text.replace("\f", "\n").split("\n")
    out = []
    for i, line in enumerate(lines):
        first = NUMBER.search(line)
        if not first or first.start() < 8 or "%" in line:
            continue
        name = label(line[: first.start()])
        kind = next((k for k, r in ROWS.items() if r.fullmatch(name)), None)
        found = list(NUMBER.finditer(line))
        if not kind or name in VAGUE or not 2 <= len(found) <= 6:
            continue
        got = years_above(lines, i, [(m.start(), m.end()) for m in found])
        if not got:
            continue
        years, around = got
        scale = 1.0
        if kind != "eps":
            units = UNIT.findall(line[: first.start()]) or UNIT.findall(around)
            if not units:
                continue
            scale = CRORE[units[-1][0].lower()]
        out.append((i, kind, {y: round(number(m.group()) * scale, 2) for m, y in zip(found, years) if y}))
    return out


def figures(text: str) -> dict | None:
    """{"y": [2024, 2025, 2026], "sales": […], "profit": […] in crore, "worth", "debt", "eps" of the last year or None}."""
    rows = rows_of(text)
    last = max((y for _, k, by in rows if k == "sales" for y in by), default=0)
    years = [last - 2, last - 1, last]

    def tally(kind: str, near: list[int] | None = None) -> list[tuple[tuple[float, ...], int]]:
        want = years if kind in ("sales", "profit") else years[2:]
        count = Counter(tuple(by[y] for y in want) for i, k, by in rows if k == kind and all(y in by for y in want) and (near is None or any(abs(i - n) <= SAME_TABLE for n in near)))
        return count.most_common(2)

    def pick(top: list[tuple[tuple[float, ...], int]], least: int) -> tuple[float, ...] | None:
        return top[0][0] if top and top[0][1] >= least and (len(top) == 1 or top[1][1] < top[0][1]) else None

    sales = pick(tally("sales"), 2)
    if not sales or min(sales) <= 0:
        return None
    # The rest must stand beside those very sales: tables of a subsidiary, a peer or a merger's "as if" don't.
    near = [i for i, k, by in rows if k == "sales" and all(by.get(y) == v for y, v in zip(years, sales))]
    profit = pick(tally("profit", near), 1)
    if not profit or tally("profit")[0][1] < 2:
        return None
    # Or three tables of their own that agree.
    rest = {k: got[0] if (got := pick(tally(k, near), 1) or pick(tally(k), 3)) else None for k in ("worth", "debt", "eps")}
    return {"y": years, "sales": list(sales), "profit": list(profit), **rest}
