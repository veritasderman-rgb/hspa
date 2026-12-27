#!/usr/bin/env python3
"""Vstup sady ukazatele-uzis. Malé soubory ÚZIS ukládá beze změny, velké jen sečte na roky a kraje.

    python3 ingest/vypocty/ukazatele-uzis/vstup.py [složka]

Weby ÚZIS jsou z prostředí agenta nedostupné, složku se soubory připraví počítač vydavatele (adresy v ZDROJE).
Počty obyvatel stahuje z Eurostatu.
"""
import csv
import datetime
import gzip
import hashlib
import json
import shutil
import sys
import urllib.request
from collections import Counter
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
SLOZKA = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "ingest" / "cache" / "ukazatele-uzis"
VEN = TADY / "vstup"
sys.path.insert(0, str(TADY.parent / "kraje-uzis"))
Z = "https://datanzis.uzis.gov.cz/data/"
CELE = {  # uloží se beze změny
    "cdz.csv": "OIS-04-NISDZ/OIS-04-19/Otevrena-data-OIS-04-19-pacienti-centra-dusevniho-zdravi.csv",
    "toks.csv": "PPS-02-KRK/PPS-02-07/Otevrena-data-PPS-02-07-kolorektum-cekaci-doba.csv",
    "pokusy.csv": "OIS-04-NISDZ/OIS-04-18/Otevrena-data-OIS-04-18-hospitalizace-pacientu-pokus-o-sebevrazdu.csv",
    "nezadouci.csv": "SSS-06-SHNU/SSS-06-01/Otevrena-data-SSS-06-01-nezadouci-udalosti-luzkova-pece.csv",
    "nefrolog.csv": "PPS-08-PREVENCE/PPS-08-08/Otevrena-data-PPS-08-08-chronicka-dialyzacni-lecba-podil-osob-nefrolog.csv",
    "kycle.csv": "PPS-09-DETI/PPS-09-03/Otevrena-data-PPS-09-03-screening-kycle.csv",
    "sluch5.csv": "PPS-06-SLUCH/PPS-06-02/Otevrena-data-PPS-06-02-sluch-screening-pokryti-populace.csv",
    "sluch-novorozenci.csv": "PPS-06-SLUCH/PPS-06-01/Otevrena-data-PPS-06-01-screening-sluchu-novorozenci.csv",
    "zachyt-demence.csv": "PPS-08-PREVENCE/PPS-08-06/Otevrena-data-PPS-08-06-screening-demence-prakticky-lekar.csv",
    "zachyt-autismus.csv": "PPS-09-DETI/PPS-09-02/Otevrena-data-PPS-09-02-vcasny-zachyt-poruchy-autistickeho-spektra.csv",
}
VELKE = {
    "kapavka.csv": "NR-29-RPN/NR-29-01/Otevrena-data-NR-29-01-pohlavni-nemoci.csv",
    "porody.csv": "NR-12-NRRZ-ROD/NR-12-16/Otevrena-data-NR-12-16-rodicky-cesko.csv.gz",
    "kolorektum.csv": "NR-07-NOR/NR-07-01/Otevrena-data-NR-07-01-novotvary-incidence-prevalence-regiony.csv.gz",
    "demence.csv": "OIS-04-NISDZ/OIS-04-02/Otevrena-data-OIS-04-02-alzheimerova-nemoc-neurcene-demence.csv",
}
CHRIPKA = "https://www.nzip.cz/data/ceo/datove-souhrny/Datovy-souhrn-NR-28-02-proockovanost-chripka-kraje-okresy-2026-02.xlsx"
EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"


def najdi(url):
    jm = url.rsplit("/", 1)[1]
    return next(p for p in SLOZKA.iterdir() if p.name.endswith(jm))


def radky(url):
    p = najdi(url)
    with (gzip.open(p, "rt", encoding="utf-8-sig", newline="") if p.suffix == ".gz" else open(p, encoding="utf-8-sig", newline="")) as f:
        yield from csv.DictReader(f)


def zapis(jm, hlava, data):
    with open(VEN / jm, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(hlava)
        w.writerows(sorted(data, key=lambda r: tuple(map(str, r))))


def soucet(jm, klic, hodnota=lambda r: 1, kdyz=lambda r: True):
    c = Counter()
    for r in radky(VELKE[jm]):
        if kdyz(r):
            c[klic(r)] += hodnota(r)
    return [(*k, v) for k, v in c.items()]


def eurostat(sada, dotaz):
    with urllib.request.urlopen(f"{EUROSTAT}{sada}?geo=CZ&sinceTimePeriod=2009&format=JSON&{dotaz}", timeout=60) as f:
        d = json.load(f)
    roky = d["dimension"]["time"]["category"]["index"]
    return {int(y): int(d["value"][str(k)]) for y, k in roky.items() if str(k) in d["value"]}


def main():
    from vstup import xlsx  # čtečka .xlsx ze sady kraje-uzis
    VEN.mkdir(exist_ok=True)
    for jm, u in CELE.items():
        shutil.copyfile(najdi(Z + u), VEN / jm)
    VELKE.update({k: Z + u for k, u in VELKE.items()})
    zapis("kapavka.csv", ["rok", "okres", "pohlavi", "pripadu"], soucet("kapavka.csv", lambda r: (r["rok"], r["okres_kod"], r["pohlavi"]), lambda r: int(r["pocet_pripadu"]), lambda r: r["diagnoza_kod"] == "A54" and r["rok"] >= "2010"))
    zapis("porody.csv", ["rok", "kraj", "zpusob_porodu", "epiziotomie", "hraz_III_IV", "porodu"], soucet("porody.csv", lambda r: (r["rok_porodu"], r["kraj_bydliste"], r["zpusob_porodu"], r["poraneni_epiziotomie"], r["poraneni_hraze_III_IV"]), kdyz=lambda r: r["rok_porodu"] >= "2015"))
    zapis("kolorektum.csv", ["rok", "kraj", "pohlavi", "diagnoza", "pripadu"], soucet("kolorektum.csv", lambda r: (r["rok_dg"], r["kraj_kod"], r["pohlavi"], r["diagnoza_kod"][:3]), kdyz=lambda r: r["diagnoza_kod"][:3] in ("C18", "C19", "C20") and r["rok_dg"] >= "2015"))
    zapis("demence.csv", ["rok", "kraj", "vek_kod", "leceno"], soucet("demence.csv", lambda r: (r["rok"], r["kraj_bydliste"], r["vek_kod"]), lambda r: int(r["demence_lecba"])))  # sloupec už Alzheimerovu nemoc obsahuje
    hlava, chr_ = {}, []
    for r in xlsx(najdi(CHRIPKA), "Chřipka_65"):
        if str(r.get(0, "")).strip() == "územní celek":
            hlava = {s: t for s, t in r.items() if s}
        elif hlava and str(r.get(0, "")).strip() in ("ČR", "Česká republika", "Celkem"):
            chr_ = [(t.strip(), r[s + 1], r[s]) for s, t in hlava.items() if s in r and s + 1 in r]
            break
    zapis("chripka.csv", ["sezona", "ockovano", "populace_65"], chr_)
    ob = [("1_1", y, v) for y, v in eurostat("demo_gind", "indic_de=JAN").items()] + [("prumer", y, v) for y, v in eurostat("demo_gind", "indic_de=AVG").items()] + [("1_1_65plus", y, v) for y, v in eurostat("demo_pjanbroad", "sex=T&age=Y_GE65&unit=NR").items()]
    zapis("obyvatele.csv", ["stav", "rok", "obyvatel"], ob)
    otisk = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
    (TADY / "vstup.json").write_text(json.dumps({
        "stazeno": "2026-12-27", "zpracovano": datetime.date.today().isoformat(),
        "puvodni_soubory": [{"soubor": j, "url": u if u.startswith("http") else Z + u, "ulozeno": "beze změny" if j in CELE else "součet", "sha256": otisk(najdi(u))} for j, u in {**CELE, **VELKE, "chripka.csv": CHRIPKA}.items()]
        + [{"soubor": "obyvatele.csv", "url": EUROSTAT + "demo_gind a demo_pjanbroad (geo=CZ)", "ulozeno": "výběr"}],
        "vyber": [{"soubor": f"vstup/{p.name}", "sha256": otisk(p)} for p in sorted(VEN.glob("*.csv"))],
    }, ensure_ascii=False, indent=1) + "\n", "utf-8")


if __name__ == "__main__":
    main()
