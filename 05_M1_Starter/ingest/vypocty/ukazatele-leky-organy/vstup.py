#!/usr/bin/env python3
"""Vstup sady ukazatele-leky-organy: stáhne veřejné soubory a uloží z nich jen to, co výpočet potřebuje.

    python3 ingest/vypocty/ukazatele-leky-organy/vstup.py

SÚKL DIS-13 a eRecept (asi 700 MB), WHO tuberkulóza, KST transplantace (PDF, potřebuje pdftotext), Eurostat obyvatelé.
Nic nepřepočítává: dodávky zůstávají v baleních po kódech SÚKL, recepty v součtech za měsíc.
"""
import csv
import datetime
import hashlib
import io
import json
import re
import subprocess
import urllib.request
import zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path

TADY = Path(__file__).resolve().parent
CACHE = TADY.parents[2] / "ingest" / "cache" / "ukazatele-dalsi"
SUKL = "https://opendata.sukl.gov.cz/soubory/"
KST = "https://kst.cz/wp-content/uploads/"
WHO = "https://extranet.who.int/tme/generateCSV.asp?ds=outcomes"
EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/demo_gind?geo=CZ&indic_de=AVG&indic_de=JAN&sinceTimePeriod=2006"
ROKY_DIS, ROKY_RECEPT = range(2021, 2026), range(2022, 2026)
ATC = ("A10", "N06A", "N02A", "C10")


def stahni(url, jmeno):
    p = CACHE / jmeno
    if not p.exists():
        r = urllib.request.Request(url, headers={"User-Agent": "ZdraveCesko-HSPA/1.0"})
        p.write_bytes(urllib.request.urlopen(r, timeout=300).read())
    return p


def text(b):
    try:
        return b.decode("utf-8-sig")
    except UnicodeDecodeError:
        return b.decode("cp1250")


def uloz(jmeno, hlavicka, radky):
    with open(TADY / "vstup" / jmeno, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(hlavicka)
        w.writerows(radky)


def leky():
    s, mesice = defaultdict(Decimal), set()
    for rok in ROKY_DIS:
        with zipfile.ZipFile(stahni(f"{SUKL}DIS13/DIS13_rok_{rok}.zip", f"dis{rok}.zip")) as z:
            for n in sorted(x for x in z.namelist() if x.lower().endswith(".csv")):
                for r in csv.DictReader(io.StringIO(text(z.read(n))), delimiter=";"):
                    r = {k.strip(): v for k, v in r.items() if k}
                    mesice.add(r["Období"])
                    if r["Typ odběratele"] != "LEKARNA" or not r["ATC7"].startswith(ATC):
                        continue
                    baleni = Decimal(next(v for k, v in r.items() if k.startswith("Počet balení")).replace(",", ".").replace("\xa0", "").replace(" ", ""))
                    ddd = r["Počet definovaných denních dávek/balení"].replace(",", ".").strip()
                    s[rok, r["ATC7"], r["Kód SÚKL"], ddd, r["Typ pohybu"], "zaporne" if baleni < 0 else "kladne"] += baleni
    assert len(mesice) == 12 * len(ROKY_DIS), sorted(mesice)
    uloz("leky.csv", ["rok", "atc7", "kod_sukl", "ddd_na_baleni", "pohyb", "znamenko", "baleni"], [[*k, v] for k, v in sorted(s.items())])


def recept(x):
    druh, rok, m = x
    jm = f"erecept_{druh}_{rok}{m:02d}.zip"
    p = stahni(f"{SUKL}ERECEPT/{jm}", jm)
    s, n = Decimal(0), 0
    with zipfile.ZipFile(p) as z:
        for jmeno in z.namelist():
            with z.open(jmeno) as f:
                for r in csv.DictReader(io.TextIOWrapper(f, "utf-8-sig")):
                    assert (int(r["ROK"]), int(r["MESIC"])) == (rok, m), (jm, r)
                    s, n = s + Decimal(r["MNOZSTVI"].replace(",", ".")), n + 1
    return [rok, m, druh, s, n, hashlib.sha256(p.read_bytes()).hexdigest()]


def organy():
    t = subprocess.run(["pdftotext", "-layout", stahni(f"{KST}2026/02/tx-aktivita.pdf", "tx.pdf"), "-"], capture_output=True, text=True, check=True).stdout
    roky, out = None, []
    for l in t.splitlines():
        c = re.findall(r"(?<!\S)(?:\d+|_)(?!\S)", l)
        if roky is None and len(c) == 20 and c[0] == "2006":
            roky = c
        elif roky and len(c) == 20 and c != roky:
            nazev = re.sub(r"\s+", " ", l[: re.search(r"\s{2,}(?:\d+|_)(?!\S)", l).start()]).strip(" *")
            out += [[y, nazev, v] for y, v in zip(roky, c) if v != "_"]
    uloz("organy.csv", ["rok", "radek", "pocet"], out)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    (TADY / "vstup").mkdir(exist_ok=True)
    leky()
    organy()
    with ThreadPoolExecutor(2) as ex:
        uloz("recepty.csv", ["rok", "mesic", "druh", "baleni", "radku_ve_zdroji", "sha256_archivu"], ex.map(recept, [(d, y, m) for y in ROKY_RECEPT for m in range(1, 13) for d in ("predpis", "vydej")]))
    tb = [r for r in csv.DictReader(io.StringIO(stahni(WHO, "tb.csv").read_text("utf-8-sig"))) if r["iso3"] == "CZE" and r["newrel_coh"]]
    sl = ["year", "used_2021_defs_flg", "newrel_coh", "newrel_succ", "newrel_fail", "newrel_died", "newrel_lost", "c_new_tsr"]
    uloz("tuberkuloza.csv", sl, [[r[k] for k in sl] for r in tb])
    e = json.loads(stahni(EUROSTAT, "eurostat.json").read_text())
    x, t = e["dimension"]["indic_de"]["category"]["index"], e["dimension"]["time"]["category"]["index"]
    uloz("obyvatele.csv", ["stav", "rok", "obyvatel"], [[jm, y, e["value"][str(x[k] * len(t) + i)]] for jm, k in (("prumer", "AVG"), ("1_1", "JAN")) for y, i in t.items() if str(x[k] * len(t) + i) in e["value"]])
    odkud = {"leky.csv": SUKL + "DIS13/DIS13_rok_{2021–2025}.zip", "recepty.csv": SUKL + "ERECEPT/erecept_{predpis|vydej}_{RRRRMM}.zip", "organy.csv": KST + "2026/02/tx-aktivita.pdf", "tuberkuloza.csv": WHO, "obyvatele.csv": EUROSTAT, "leceni-diabetici.csv": "https://datanzis.uzis.gov.cz/ (NR-18-01), malý ručně vedený soubor, původ je u každého řádku"}
    vyber = [{"soubor": f"vstup/{s}", "url": u, "sha256": hashlib.sha256((TADY / "vstup" / s).read_bytes()).hexdigest()} for s, u in odkud.items()]
    (TADY / "vstup.json").write_text(json.dumps({"stazeno": datetime.date.today().isoformat(), "vyber": vyber}, ensure_ascii=False, indent=1) + "\n", "utf-8")


if __name__ == "__main__":
    main()
