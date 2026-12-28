#!/usr/bin/env python3
"""Stáhne vstupy sady tonzilektomie a vybere z nich řádky pro výpočet.

    python3 ingest/vypocty/tonzilektomie/vstup.py

1. OECD Health Statistics, Surgical procedures (DF_SURG_PROC 1.2), výkon CM282_284
   (tonzilektomie s adenoidektomií i bez ní), všechny země, od roku 2010.
2. Eurostat hlth_co_proc2 (táž položka, kód CM282-284) za Česko jako křížová kontrola.

Do vstup/hodnoty.csv zapíše jen sloupce potřebné pro výpočet, otisky obou stažených souborů
a vybraného souboru zapíše do vstup.json. Surové soubory se do repozitáře nedávají.
"""
import csv
import datetime
import hashlib
import io
import json
import sys
import urllib.request
from pathlib import Path

TADY = Path(__file__).resolve().parent
UA = "ZdraveCesko-HSPA/1.0"
OECD = ("https://sdmx.oecd.org/public/rest/data/OECD.ELS.HD,DSD_HEALTH_PROC@DF_SURG_PROC,1.2/"
        "...CM282_284..............?startPeriod=2010&format=csvfilewithlabels")
EUROSTAT = ("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/hlth_co_proc2"
            "?geo=CZ&icd9cm=CM282-284&icha_hc=TOT_PAT&unit=P_HTHAB&unit=NR&lang=EN")


def stahni(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def main():
    o = stahni(OECD)
    e = stahni(EUROSTAT)
    radky = []
    for r in csv.DictReader(io.StringIO(o.decode("utf-8-sig"))):
        if r["MEDICAL_PROCEDURE"] != "CM282_284" or r["OBS_VALUE"] == "":
            continue
        radky.append(["OECD", r["REF_AREA"], r["MEASURE"], r["UNIT_MEASURE"], r["MODE_PROVISION"],
                      r["TIME_PERIOD"], r["OBS_VALUE"], r["OBS_STATUS"]])
    d = json.loads(e)
    ids, size = d["id"], d["size"]
    lab = [sorted(d["dimension"][i]["category"]["index"].items(), key=lambda x: x[1]) for i in ids]
    for k, v in d["value"].items():
        k, idx = int(k), []
        for s in reversed(size):
            idx.append(k % s)
            k //= s
        idx = idx[::-1]
        x = {ids[j]: lab[j][idx[j]][0] for j in range(len(ids))}
        radky.append(["Eurostat", x["geo"], "PRC", x["unit"], x["icha_hc"], x["time"], str(v), ""])
    if not any(r[0] == "OECD" and r[1] == "CZE" for r in radky):
        sys.exit("V odpovědi OECD chybí Česko, nic nezapisuji.")
    radky.sort()
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["zdroj", "zeme", "measure", "jednotka", "forma_pece", "rok", "hodnota", "status"])
    w.writerows(radky)
    (TADY / "vstup" / "hodnoty.csv").write_text(buf.getvalue(), "utf-8")
    sha = lambda b: hashlib.sha256(b).hexdigest()
    (TADY / "vstup.json").write_text(json.dumps({
        "stazeno": datetime.date.today().isoformat(),
        "licence": "OECD: podmínky užití OECD (citace zdroje). Eurostat: volné užití s uvedením zdroje.",
        "vyber": [{"soubor": "vstup/hodnoty.csv", "sha256": sha(buf.getvalue().encode("utf-8")), "radku": len(radky)}],
        "zdroje": [
            {"nazev": "OECD Health Statistics, DF_SURG_PROC 1.2, CM282_284", "url": OECD, "sha256": sha(o), "bajtu": len(o)},
            {"nazev": "Eurostat hlth_co_proc2, CM282-284, Česko", "url": EUROSTAT, "sha256": sha(e), "bajtu": len(e)},
        ],
    }, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(f"zapsáno {len(radky)} řádků")


if __name__ == "__main__":
    main()
