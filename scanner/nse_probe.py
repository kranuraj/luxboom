"""Probe: can GitHub's servers fetch NSE's daily price files (bhavcopy), and in which format per date?"""
import io
import zipfile
import requests

H = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
     "Accept": "*/*", "Referer": "https://www.nseindia.com/"}
NEW = "https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_{d:%Y%m%d}_F_0000.csv.zip"
OLD = "https://nsearchives.nseindia.com/content/historical/EQUITIES/{d:%Y}/{m}/cm{d:%d}{m}{d:%Y}bhav.csv.zip"
SME = "https://nsearchives.nseindia.com/archives/sme/bhavcopy/sme{d:%d%m%y}.csv"
import datetime as dt
for day in ["2026-11-20", "2025-06-02", "2024-07-08", "2024-07-05", "2024-01-02", "2023-11-01"]:
    d = dt.date.fromisoformat(day)
    for name, url in (("new", NEW.format(d=d)), ("old", OLD.format(d=d, m=d.strftime("%b").upper())), ("sme", SME.format(d=d))):
        try:
            r = requests.get(url, headers=H, timeout=30)
            info = f"{r.status_code} {len(r.content)}B"
            if r.ok and url.endswith(".zip"):
                z = zipfile.ZipFile(io.BytesIO(r.content))
                text = z.read(z.namelist()[0]).decode(errors="replace")
                lines = text.splitlines()
                info += f" rows {len(lines)} header: {lines[0][:240]}"
                series = {}
                for ln in lines[1:]:
                    parts = ln.split(",")
                    for p in parts[:6]:
                        if p in ("EQ", "BE", "SM", "ST", "BZ", "IV"):
                            series[p] = series.get(p, 0) + 1
                info += f" series {series}"
            elif r.ok:
                info += " head: " + r.text.splitlines()[0][:200]
        except Exception as e:  # noqa: BLE001
            info = f"error {e}"
        print(f"{day} {name}: {info}")
