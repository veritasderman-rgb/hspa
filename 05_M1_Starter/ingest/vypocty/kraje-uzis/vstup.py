#!/usr/bin/env python3
"""Vstup sady kraje-uzis: z veřejných souborů ÚZIS vybere potřebné řádky a uloží je do vstup/*.csv.

    python3 ingest/vypocty/kraje-uzis/vstup.py [složka se staženými soubory]

Nic nestahuje. Weby nzip.cz a datanzis.uzis.gov.cz jsou z prostředí agenta i z GitHub Actions nedosažitelné,
soubory se proto stahují z počítače vydavatele (adresy jsou níže) a sem se předá složka s nimi.
Čísla se jen vybírají, u velkých sad sečtou přes členění, které nepotřebujeme (pohlaví, okres, měsíc).
Podíly a míry počítá až vypocet.py.
"""
import csv
import datetime
import gzip
import hashlib
import io
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
SLOZKA = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "ingest" / "cache" / "uzis-krajska-data"
VEN = TADY / "vstup"
Z, N = "https://datanzis.uzis.gov.cz/data", "https://www.nzip.cz/data"
ZDROJE = {
    2068: ("PPS-01-01 mamografický screening, pokrytí", f"{Z}/PPS-01-MAMO/PPS-01-01/Otevrena-data-PPS-01-01-mamografie-screening-pokryti-populace.csv"),
    2069: ("PPS-02-01 kolorektální screening, pokrytí", f"{Z}/PPS-02-KRK/PPS-02-01/Otevrena-data-PPS-02-01-kolorektum-screening-pokryti-populace.csv"),
    2579: ("PPS-08-03 preventivní prohlídky, pokrytí", f"{Z}/PPS-08-PREVENCE/PPS-08-03/Otevrena-data-PPS-08-03-preventivni-prohlidky-pokryti.csv"),
    2578: ("PPS-08-06 záchyt demence u praktického lékaře", f"{Z}/PPS-08-PREVENCE/PPS-08-06/Otevrena-data-PPS-08-06-screening-demence-prakticky-lekar.csv"),
    2649: ("PPS-09-02 včasný záchyt poruch autistického spektra", f"{Z}/PPS-09-DETI/PPS-09-02/Otevrena-data-PPS-09-02-vcasny-zachyt-poruchy-autistickeho-spektra.csv"),
    1703: ("NR-28-01 proočkovanost podle krajů a okresů", f"{N}/ceo/datove-souhrny/Datovy-souhrn-NR-28-01-proockovanost-kraje-okresy-2026-01.xlsx"),
    1702: ("NR-28-02 proočkovanost proti chřipce", f"{N}/ceo/datove-souhrny/Datovy-souhrn-NR-28-02-proockovanost-chripka-kraje-okresy-2026-02.xlsx"),
    1769: ("NR-18-02 epidemiologie diabetu", f"{N}/ndr/datove-souhrny/Datovy-souhrn-NR-18-02-diabetes-mellitus-2026-02.xlsx"),
    2275: ("NR-02-08 úvazky zdravotnických pracovníků", f"{N}/personalni-kapacity/datove-souhrny/Datovy-souhrn-NR-02-08-pracovnici-uvazky-vykazy-kraj-prepocet-2024-01.xlsx"),
    2942: ("NR-03-01 personál a produkce v psychiatrii", f"{N}/personalni-kapacity/datove-souhrny/Datovy-souhrn-NR-03-01-zdravotnicky-personal-produkce-psychiatricka-pece-2026-01.zip"),
    2633: ("SSS-07-32 roční výkazy ambulantní péče", f"{Z}/SSS-07-A-VYKAZY/SSS-07-32/Otevrena-data-SSS-07-32-rocni-vykazy-ambulantni-pece.csv"),
    1952: ("NR-04-40 akutní hospitalizace podle diagnózy", f"{Z}/NR-04-NRHZS/NR-04-40/Otevrena-data-NR-04-40-hospitalizacni-pripady-akutni-pece-dg4znaky.csv.gz"),
    2319: ("NR-04-21 návštěvy zdravotnických zařízení", f"{Z}/NR-04-NRHZS/NR-04-21/Otevrena-data-NR-04-21-navstevy-zz-mkn-odbornosti-okresy-migrace.csv.gz"),
    2780: ("OIS-15-01 laboratorní data, celkový cholesterol", f"{N}/cvlv/datove-souhrny/Datovy-souhrn-OIS-15-01-laboratorni-data-2026-01.zip"),
}
KRAJE = {"Hl. m. Praha": "CZ010", "Středočeský": "CZ020", "Jihočeský": "CZ031", "Plzeňský": "CZ032", "Karlovarský": "CZ041", "Ústecký": "CZ042", "Liberecký": "CZ051", "Královéhradecký": "CZ052",
         "Pardubický": "CZ053", "Vysočina": "CZ063", "Jihomoravský": "CZ064", "Olomoucký": "CZ071", "Zlínský": "CZ072", "Moravskoslezský": "CZ080"}
CR = {"ČR", "Česká republika", "Celkem"}


def kod(nazev):
    j = re.sub(r"\s+", " ", str(nazev)).strip().replace("Hlavní město Praha", "Hl. m. Praha")
    if j in CR:
        return "CZ"
    return KRAJE.get(re.sub(r"^Kraj | kraj$", "", j))


def soubor(i):
    return SLOZKA / f"{i}-{ZDROJE[i][1].rsplit('/', 1)[1]}"


def radky(i):
    f = soubor(i)
    with (gzip.open(f, "rt", encoding="utf-8-sig", newline="") if f.suffix == ".gz" else open(f, encoding="utf-8-sig", newline="")) as h:
        yield from csv.DictReader(h)


NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def xlsx(data, list_):
    """Řádky jednoho listu jako {sloupec: text}. Čte se průběžně, listy mívají statisíce řádků."""
    z = zipfile.ZipFile(data)
    t = []
    if "xl/sharedStrings.xml" in z.namelist():
        t = ["".join(x.text or "" for x in s.iter(NS + "t")) for s in ET.fromstring(z.read("xl/sharedStrings.xml")).findall(NS + "si")]
    rid = next(s.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id") for s in ET.fromstring(z.read("xl/workbook.xml")).iter(NS + "sheet") if s.get("name") == list_)
    cil = next(r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels")) if r.get("Id") == rid)
    with z.open("xl/" + cil.removeprefix("/xl/")) as f:
        for _, e in ET.iterparse(f):
            if e.tag != NS + "row":
                continue
            b = {}
            for c in e.findall(NS + "c"):
                v = c.find(NS + "v")
                s = "".join(x.text or "" for x in c.iter(NS + "t")) if c.get("t") == "inlineStr" else (t[int(v.text)] if c.get("t") == "s" else v.text) if v is not None else None
                if s not in (None, ""):
                    n = 0
                    for ch in re.match(r"[A-Z]+", c.get("r"))[0]:
                        n = n * 26 + ord(ch) - 64
                    b[n - 1] = s
            yield b
            e.clear()


def zapis(jm, hlava, data):
    VEN.mkdir(exist_ok=True)
    with open(VEN / jm, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(hlava)
        w.writerows(sorted(data))
    return len(data)


def cislo(x):
    x = float(x or 0)
    return int(x) if x == int(x) else x


def soucty(i, klic, *co, kdyz=lambda r: True):
    s = defaultdict(lambda: [0.0] * len(co))
    for r in radky(i):
        if kdyz(r):
            for j, c in enumerate(co):
                s[klic(r)][j] += float(r[c] or 0)
    return [(*k, *map(cislo, v)) for k, v in s.items()]


def main():
    n = {}
    od = "2023"
    pokryti = []
    for i, co in ((2068, "mamografie"), (2069, "kolorektum"), (2578, "demence"), (2579, "prohlidka")):
        pokryti += [(co, *x) for x in soucty(i, lambda r: (r["rok"], r["kraj_kod"], r["vek_nazev_2"] if "vek_nazev_2" in r else r["vek_nazev"]), "pocet_vysetrenych", "populace", kdyz=lambda r: r["rok"] >= od)]
    pokryti += [("autismus", r, k, "vse", a, b) for r, k, a, b in soucty(2649, lambda r: (r["rok"], r["kraj_kod"]), "pocet_vysetrenych", "pocet_pojistencu", kdyz=lambda r: r["rok"] >= od)]
    n["pokryti.csv"] = zapis("pokryti.csv", ["co", "rok", "uzemi", "vek", "vysetreno", "populace"], pokryti)

    ock = []
    for i, list_, co in ((1703, "MMR_2", "mmr_do_2_let"), (1702, "Chřipka_65", "chripka_65")):
        hlava = {}
        for r in xlsx(soubor(i), list_):
            if str(r.get(0, "")).strip() == "územní celek":
                hlava = {s: re.search(r"\d{4}", t)[0] for s, t in r.items() if s}
            elif hlava and (u := kod(r.get(0, ""))):
                ock += [(co, obd, u, r[s + 1], r[s], r[s + 2]) for s, obd in hlava.items() if obd >= "2021" and s in r]
    n["ockovani.csv"] = zapis("ockovani.csv", ["co", "obdobi", "uzemi", "ockovano", "populace", "podil_uvedeny_uzis"], ock)

    dia = []
    for r in xlsx(soubor(1769), "Prevalence – léčený DM"):
        if r.get(0) == "Charakteristika":
            sl = {t: s for s, t in reversed(r.items()) if t.isdigit()}  # první výskyt roku = absolutní počty
            mira = {t: s for s, t in reversed(r.items()) if t.isdigit() and s > sl["2025"]}  # druhý výskyt = na 100 000 obyvatel
        elif r.get(0) == "Celkem" or kod(r.get(1, "")) and len(dia) < 3 * 15:
            dia += [(rok, kod(r.get(1) or r[0]), r[sl[rok]], r[mira[rok]]) for rok in ("2023", "2024", "2025")]
    n["diabetes.csv"] = zapis("diabetes.csv", ["rok", "uzemi", "leceni_diabetici", "na_100k_uvedene_uzis"], dia)

    n["sestry.csv"] = zapis("sestry.csv", ["rok", "uzemi", "povolani", "uvazky", "uvazky_na_100k"], [
        (r[0], kod(r[1]), r[4].strip(), r[5], r[6]) for r in xlsx(soubor(2275), "Úvazky")
        if r.get(0) in ("2021", "2022", "2023") and r.get(2) == "Celkem za všechny kategorie ZZ" and r.get(3) == "Celkem za všechny kategorie" and r.get(4, "").strip() in ("Všeobecná sestra (§ 5)", "Dětská sestra (§5a)") and kod(r[1])])

    z = zipfile.ZipFile(soubor(2942))
    geo = {r["orp_kod"]: r["kraj_kod"] for r in csv.DictReader(io.TextIOWrapper(z.open("DIM/DIM_GEO.csv"), "utf-8-sig"))}
    psy = defaultdict(float)
    for s, pece in (("PSY_T2_BL", "ambulantní"), ("PSY_T3_BL", "lůžková")):
        for r in csv.DictReader(io.TextIOWrapper(z.open(f"PSY/{s}.csv"), "utf-8-sig")):
            # typ 1 = pracuje na psychiatrickém pracovišti; ostatní typy jsou lékaři s atestací činní jinde
            if r["rok"] >= od and r["typ_prac_kod"] == "1" and r["kat_prac_kod"] in ("L1", "L2", "L3"):
                psy[r["rok"], geo[r["orp_kod"]], pece] += float(r["uvazek"])
    n["psychiatri.csv"] = zapis("psychiatri.csv", ["rok", "uzemi", "pece", "uvazky"], [(*k, round(v, 4)) for k, v in psy.items()])

    n["zzs.csv"] = zapis("zzs.csv", ["rok", "uzemi", "ukazatel", "udalosti"], soucty(2633, lambda r: (r["rok"], r["kraj_kod"], r["nazev_indikatoru"]), "hodnota",
        kdyz=lambda r: r["nazev_indikatoru"] in ("Dojezdová doba do 20 minut: počet událostí", "Dojezdová doba v minutách celkem: počet událostí")))

    n["odvratitelne.csv"] = zapis("odvratitelne.csv", ["rok", "uzemi", "vek_kod", "skupina", "hospitalizace"], [x for x in soucty(1952, lambda r: (r["rok"], r["kraj_pacient"], r["vek_kat"], skupina(r["zdg"])), "pocet_hosp", kdyz=lambda r: r["rok"] >= od and skupina(r["zdg"]))])

    # 1,2 GB po rozbalení: sečte awk
    awk = 'BEGIN{FS=","}{gsub(/"/,"")}$1>=2023{s[$1","substr($5,1,5)","$4]+=$7}END{for(k in s)print k","s[k]}'
    p1 = subprocess.Popen(["gzip", "-dc", str(soubor(2319))], stdout=subprocess.PIPE)
    ven = subprocess.run(["awk", awk], stdin=p1.stdout, capture_output=True, text=True, check=True).stdout
    n["navstevy.csv"] = zapis("navstevy.csv", ["rok", "uzemi_pacienta", "odbornost", "navstevy"], [tuple(x.split(",")) for x in ven.split("\n") if x and not x.startswith("rok")])

    z = zipfile.ZipFile(soubor(2780))
    data = z.read(next(j for j in z.namelist() if "cholesterol-celkovy" in j))
    osob = {}
    for r in xlsx(io.BytesIO(data), "Prošetřenost"):
        if str(r.get(4)).upper() == str(r.get(5)).upper() == "CELKEM" and r.get(6) == "Celá populace ČR":
            osob[r[1], r[3]] = r.get(30)  # list má i součty za okresy a za Česko (ORP = CELKEM)
    n["cholesterol.csv"] = zapis("cholesterol.csv", ["rok", "uzemi", "orp", "okres", "prumer_mmol_l", "osob_s_hodnotou"], [
        (2025, "CZ" if r[3] == "CELKEM" else r[3][:5], r[1], r[3], r[12], osob[r[1], r[3]]) for r in xlsx(io.BytesIO(data), "Hodnoty")
        if str(r.get(4)).upper() == str(r.get(5)).upper() == "CELKEM" and r.get(6) == "Celá populace ČR" and r.get(12) and osob.get((r[1], r[3])) and (r[1] != "CELKEM" or r[3] == "CELKEM")])

    def otisk(p):
        h = hashlib.sha256()
        with open(p, "rb") as f:
            while k := f.read(1 << 20):
                h.update(k)
        return h.hexdigest()

    (TADY / "vstup.json").write_text(json.dumps({
        "stazeno": "2026-12-27", "zpracovano": datetime.date.today().isoformat(),
        "licence": "Otevřená data a datové souhrny ÚZIS ČR na portálu NZIP. Ve vstup/ jsou jen součty za kraje, u cholesterolu za ORP.",
        "puvodni_soubory": [{"id": i, "nazev": nz, "stranka": f"{N}/{i}", "url": u, "bajtu": soubor(i).stat().st_size, "sha256": otisk(soubor(i))} for i, (nz, u) in ZDROJE.items()],
        "vyber": [{"soubor": f"vstup/{j}", "radku": x, "sha256": otisk(VEN / j)} for j, x in n.items()],
        "sdileny_vstup": "../kraje-csu/vstup/obyvatele.csv",
    }, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(n)


def skupina(dg):
    """Skupiny OECD: astma a chronická plicní nemoc, srdeční selhání, diabetes."""
    if dg[:3] in ("J41", "J42", "J43", "J44", "J45", "J46", "J47"):
        return "plice"
    if dg[:3] == "I50" or dg in ("I110", "I130", "I132"):
        return "srdce"
    if dg[:3] in ("E10", "E11", "E12", "E13", "E14"):
        return "diabetes"
    return None


if __name__ == "__main__":
    main()
