#!/usr/bin/env python3
"""Vstup sady ukazatele-dalsi: z veřejných souborů vybere jen řádky, které výpočet potřebuje. Nepřepočítává.

    python3 ingest/vypocty/ukazatele-dalsi/vstup.py [složka se staženými soubory]

Soubory ÚZIS a NZIP jsou z prostředí agenta nedostupné, stahuje je počítač vydavatele (adresy v ZDROJE).
"""
import csv
import datetime
import gzip
import hashlib
import json
import sys
import urllib.request
from collections import Counter
from pathlib import Path

import openpyxl

TADY = Path(__file__).resolve().parent
C = Path(sys.argv[1]) if len(sys.argv) > 1 else TADY.parents[2] / "ingest" / "cache" / "ukazatele-3"
O = "https://sdmx.oecd.org/public/rest/data/OECD.ELS.HD,"
CSU = "https://csu.gov.cz/docs/107508/"
DZ, NZ = "https://datanzis.uzis.gov.cz/data/", "https://www.nzip.cz/data/"
ZDROJE = {
    "plice.csv": DZ + "PPS-04-PLICE/PPS-04-01/Otevrena-data-PPS-04-01-oslovene-osoby-casny-zachyt-karcinom-plic.csv",
    "rodicky.csv.gz": DZ + "NR-12-NRRZ-ROD/NR-12-16/Otevrena-data-NR-12-16-rodicky-cesko.csv.gz",
    "a038.xlsx": NZ + "vykazy/datove-souhrny/Datovy-souhrn-SSS-07-12-vykaz-a038-zdravotnicka-zachranna-sluzba-2026-01.xlsx",
    "luzka.xlsx": NZ + "luzkovy-fond/datove-souhrny/Datovy-souhrn-SSS-05-02-luzkovy-fond-kapacity-2026-01.xlsx",
    "segmenty.xlsx": NZ + "dohodovaci-rizeni/datove-souhrny/Datovy-souhrn-OIS-11-24-naklady-zdravotni-pojistovny-segmenty-2026-01.xlsx",
    "palp.xlsx": NZ + "dohodovaci-rizeni/datove-souhrny/Datovy-souhrn-OIS-11-50-palp-komplexni-vystup-2026-02.xlsx",
    "soc2025.xlsx": CSU + "af5f9c78-4d21-d4f4-a2a9-9f758504aae4/19002925tabulky.xlsx?version=1.0",
    "zu1.xlsx": CSU + "f4b6c0ed-db29-8a12-0288-764701217df3/26000526t1.xlsx?version=1.0",
    "zu3.xlsx": CSU + "740cb77f-ef3b-4f8a-d583-22d790136c2c/26000526t3.xlsx?version=1.0",
    "sha.csv": O + "DSD_SHA@DF_SHA,/CZE.A.EXP_HEALTH.PT_EXP_HLTH._T..HC6._T._T...?startPeriod=2015&format=csvfilewithlabels",
    "plicnioecd.csv": O + "DSD_HCQO@DF_CC,/all?format=csvfilewithlabels",
    "wuenic.json": "https://api.worldbank.org/v2/country/CZE/indicator/SH.IMM.IDPT?format=json&per_page=100",
    "desi.csv": "https://digital-decade-desi.digital-strategy.ec.europa.eu/api/v1/chart-groups/desi/facts/",
}


def soubor(jm):
    p = C / jm
    if not p.exists():
        p.write_bytes(urllib.request.urlopen(urllib.request.Request(ZDROJE[jm], headers={"User-Agent": "ZdraveCesko-HSPA/1.0"}), timeout=200).read())
    return p


def tab(jm):
    p = soubor(jm)
    with (gzip.open(p, "rt", encoding="utf-8-sig", newline="") if jm.endswith(".gz") else open(p, encoding="utf-8-sig", newline="")) as f:
        yield from csv.DictReader(f)


def xl(jm, list_):
    w = openpyxl.load_workbook(soubor(jm), data_only=True)
    return list((w.worksheets[list_] if isinstance(list_, int) else w[list_]).iter_rows(values_only=True))


VEN = []  # ukazatel, rok, polozka, hodnota


def dej(ukazatel, rok, polozka, hodnota):
    VEN.append([ukazatel, int(rok), polozka, hodnota])


def main():
    # nežádoucí události jsou už vybrané v sadě ukazatele-uzis, čtou se odtud
    for r in csv.DictReader(open(TADY.parent / "ukazatele-uzis" / "vstup" / "nezadouci.csv", encoding="utf-8")):
        for u, kod in (("bezpecnost_padu_nemocnice", "R11S01"), ("dekubity_hospitalizace", "R19S01")):
            if r["NU_kod"] == kod and (kod == "R19S01" or r["kategorie_PZS"] in "AB"):
                dej(u, r["rok"], "události " + r["kategorie_PZS"], r["NU_absolutni_pocet"])
                dej(u, r["rok"], "pacienti " + r["kategorie_PZS"], r["NU_pocet_pacientu"])
    k = Counter()
    for r in tab("plice.csv"):
        if r["radiolog"] == "1":
            k[r["rok"]] += int(r["pocet_osob"])
    for y, v in sorted(k.items()):
        dej("screening_plicni", y, "vstupní LDCT", v)
    k = Counter((r["rok_porodu"], r["gestacni_stari"]) for r in tab("rodicky.csv.gz"))
    nazvy = {"1": "do 31. týdne", "2": "32.–36. týden", "3": "37.–38. týden", "4": "39. týden a více", "": "nezjištěno"}
    for (y, g), v in sorted(k.items()):
        if int(y) >= 2015:
            dej("predcasne_porody_pct", y, nazvy.get(g, g), v)
    a = xl("a038.xlsx", "tabulky absolutni")
    hl = next(r for r in a if "2007" in map(str, r))
    for zac, p in (("Zahájené KPCR: počet celkem", "zahájené resuscitace"), ("Zahájené KPCR: sekundárně úspěšné KPCR: počet celkem", "sekundárně úspěšné"), ("Dojezdová doba v minutách celkem: počet událostí", "všechny události"), ("Dojezdová doba do 20 minut: počet událostí", "do 20 minut")):
        for y, v in zip(hl, next(r for r in a if str(r[0]).strip() == zac)):
            if str(y).isdigit() and v is not None:
                dej("dojezd_zzs" if "ojezd" in zac else "preziti_ohca_30d", y, p, round(v))
    a = xl("luzka.xlsx", "Data")
    h = next(r for r in a if r[0] == "HOSP" and r[1] == "Celkem")
    roky = [(j, int(y)) for j, y in enumerate(a[1]) if str(y).isdigit()]
    for n, (j, y) in enumerate(roky):
        dej("hospicova_pece_luzka", y, "lůžka" if n < len(roky) // 2 else "na 100 000 obyvatel podle ÚZIS", h[j])
    for r in xl("segmenty.xlsx", 0)[10:]:
        if r[0] and r[3] is not None:
            for u in ("podil_vydaje_ambulantni_pece", "podil_vydaje_leky", "podil_vydaje_luzkova_pece"):
                dej(u, str(r[1])[:4], f"segment {r[2]} ZP {r[0]}", r[3])
    for r in xl("palp.xlsx", 0)[22:]:
        if str(r[0]).isdigit():
            for u, lu, vy in (("obloznost_intenzivni_pece_pct", 184, 218), ("obloznost_interna_standard_pct", 108, 150)):
                if r[lu] and r[vy] is not None:
                    dej(u, r[0], f"lůžka {r[2]}", r[lu])
                    dej(u, r[0], f"využití {r[2]}", r[vy])
    for r in xl("soc2025.xlsx", "4.02"):
        if str(r[0]).isdigit() and int(r[0]) >= 2015:
            dej("prispevek_na_peci_prijemci", r[0], "příjemci v tisících, měsíční průměr", r[5])
    a = xl("zu3.xlsx", "T3.2.")
    for y, v in zip(a[2], next(r for r in a if r[0] == "V.")):
        if str(y).isdigit():
            dej("vydaje_dusevni_zdravi_pct", y, "kapitola V MKN-10, mld. Kč", v)
    a = xl("zu1.xlsx", "T1.2")
    for y, v in zip(a[2], next(r for r in a if r[0] == "Zdravotní pojišťovny")):
        if str(y).isdigit() and int(y) >= 2017:
            dej("vydaje_dusevni_zdravi_pct", y, "zdravotní pojišťovny celkem, mld. Kč", v)
    for r in tab("sha.csv"):
        dej("vydaje_prevence_pct", r["TIME_PERIOD"], "hodnota OECD", r["OBS_VALUE"])
    for r in tab("plicnioecd.csv"):
        if (r["REF_AREA"], r["MEASURE"], r["SEX"], r["STATISTICAL_OPERATION"]) == ("CZE", "CCLUNTSR", "_T", "OBS"):
            dej("prezit_karcinom_plic_5let", r["TIME_PERIOD"], "hodnota OECD", r["OBS_VALUE"])
    for r in json.loads(soubor("wuenic.json").read_text())[1]:
        if r["value"] is not None and int(r["date"]) >= 2015:
            dej("vakcinace_hexa_deti", r["date"], "odhad WHO/UNICEF", r["value"])
    for r in tab("desi.csv"):
        if (r["country"], r["indicator"], r["breakdown"]) == ("CZ", "desi_aehr", "total"):
            dej("ehealth_adoption", r["reference_period"], "skóre Evropské komise", r["value"])
    d = json.loads((TADY.parents[1] / "manual" / "uzis-06211" / "uzis-06211-2025q1-2026q2.json").read_text("utf-8"))
    b = next(c for c in d["cells"] if (c["zp"], c["kraj"]) == ("ALL", "CZ"))
    for q in d["period"]:
        dej("porodni_asistentky_vykazujici_icz_921", q[:4], q, b["icz_921"][q])
    (TADY / "vstup").mkdir(exist_ok=True)
    with open(TADY / "vstup" / "hodnoty.csv", "w", encoding="utf-8", newline="") as g:
        w = csv.writer(g, lineterminator="\n")
        w.writerow(["ukazatel", "rok", "polozka", "hodnota"])
        w.writerows(sorted(VEN, key=lambda r: (r[0], r[1], r[2])))
    (TADY / "vstup.json").write_text(json.dumps({"stazeno": datetime.date.today().isoformat(), "vyber": [{"soubor": "vstup/hodnoty.csv", "sha256": hashlib.sha256((TADY / "vstup" / "hodnoty.csv").read_bytes()).hexdigest()}], "zdroje": [{"soubor": j, "url": u, "sha256": hashlib.sha256(soubor(j).read_bytes()).hexdigest()} for j, u in ZDROJE.items()]}, ensure_ascii=False, indent=1) + "\n", "utf-8")


if __name__ == "__main__":
    main()
