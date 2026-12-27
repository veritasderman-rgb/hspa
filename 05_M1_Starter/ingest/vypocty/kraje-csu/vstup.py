#!/usr/bin/env python3
"""Vstup sady kraje-csu: stáhne veřejné zdroje, vybere z nich potřebné řádky a uloží je do vstup/*.csv.

    python3 ingest/vypocty/kraje-csu/vstup.py            použije soubory v ingest/cache/kraje-csu, chybějící stáhne
    python3 ingest/vypocty/kraje-csu/vstup.py --znovu    stáhne vše znovu (sada OBY04C má 1,4 GB)

Tady se nic nepočítá. Hodnoty se jen vybírají a zapisují tak, jak je zdroj uvádí.
Výpočet (vypocet.py) i kontrola (kontrola.mjs) pak čtou jen vstup/*.csv, takže je zopakuje kdokoli bez stahování.
Tabulky ročenky se čtou jako XML uvnitř XLSX, aby stačila standardní knihovna.
"""
import csv
import datetime
import hashlib
import io
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

TADY = Path(__file__).resolve().parent
CACHE = TADY.parents[2] / "ingest" / "cache" / "kraje-csu"
VEN = TADY / "vstup"
CSU = "https://data.csu.gov.cz/opendata/sady/{}/distribuce/csv"
KODY = ["CZ010", "CZ020", "CZ031", "CZ032", "CZ041", "CZ042", "CZ051", "CZ052", "CZ053", "CZ063", "CZ064", "CZ071", "CZ072", "CZ080"]
UZEMI = {"CZ", *KODY}
ZDROJE = {
    "OBY04C.csv": ("ČSÚ, Zemřelí podle zkráceného seznamu příčin smrti (OBY04C)", CSU.format("OBY04C")),
    "OBY02BHVD.csv": ("ČSÚ, Počet obyvatel podle pohlaví a jednotek věku k 31. 12. (OBY02BHVD)", CSU.format("OBY02BHVD")),
    "OBY03.csv": ("ČSÚ, Narození (OBY03)", CSU.format("OBY03")),
    "OBY04BK.csv": ("ČSÚ, Úmrtnostní tabulky za kraje (OBY04BK)", CSU.format("OBY04BK")),
    "OBY04BCR.csv": ("ČSÚ, Úmrtnostní tabulky za ČR (OBY04BCR)", CSU.format("OBY04BCR")),
    "WNUC04.csv": ("ČSÚ, Regionální účty (WNUC04)", CSU.format("WNUC04")),
    "oecd-status.csv": ("OECD, Regional health status (DSD_REG_HEALTH@DF_STATUS)", "https://sdmx.oecd.org/public/rest/data/OECD.CFE.EDS,DSD_REG_HEALTH@DF_STATUS,2.5/all?startPeriod=2015&format=csvfilewithlabels"),
    "eurostat-ilc_li41.json": ("Eurostat, At-risk-of-poverty rate by NUTS 2 region (ilc_li41)", "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/ilc_li41?sinceTimePeriod=2022&" + "&".join(f"geo=CZ{x}" for x in ["", "01", "02", "03", "04", "05", "06", "07", "08"])),
    "eurostat-hlth_cd_asdr2.json": ("Eurostat, Causes of death, standardised death rate by NUTS 2 region of residence (hlth_cd_asdr2), jen pro kontrolu", "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/hlth_cd_asdr2?sex=T&age=TOTAL&icd10=I&icd10=C&icd10=X60-X84_Y870&icd10=A-R_V-Y&sinceTimePeriod=2022&" + "&".join(f"geo=CZ{x}" for x in ["", "01", "02", "03", "04", "05", "06", "07", "08"])),
    "eurostat-hlth_cd_ypyll.json": ("Eurostat, Potential years of life lost by NUTS 2 region of residence (hlth_cd_ypyll), jen pro kontrolu", "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/hlth_cd_ypyll?sex=T&age=Y_LT75&icd10=TOTAL&time=2023&" + "&".join(f"geo=CZ{x}" for x in ["", "01", "02", "03", "04", "05", "06", "07", "08"])),
    "rocenka-CZ053.zip": ("ČSÚ, Statistická ročenka Pardubického kraje 2026, mezikrajské srovnání (tabulky 21.103, 21.115 a 27.101; údaje o zdravotnictví z ÚZIS)", "https://csu.gov.cz/docs/107508/bcbd6fe7-1995-fa58-f52f-f8e2863edcf7/33009226_data.zip?version=1.0"),
}


def stahni(jmeno, url):
    cil = CACHE / jmeno
    if cil.exists() and "--znovu" not in sys.argv:
        return cil
    CACHE.mkdir(parents=True, exist_ok=True)
    print("stahuji", url)
    req = urllib.request.Request(url, headers={"User-Agent": "ZdraveCesko-HSPA/1.0"})
    with urllib.request.urlopen(req, timeout=600) as r, open(cil, "wb") as f:
        ocekavano = int(r.headers.get("Content-Length") or 0)
        while kus := r.read(1 << 20):
            f.write(kus)
    if ocekavano and cil.stat().st_size != ocekavano:
        cil.unlink()
        raise SystemExit(f"{jmeno}: nedotaženo, spusť znovu")
    return cil


def zapis(jmeno, hlava, radky):
    VEN.mkdir(exist_ok=True)
    with open(VEN / jmeno, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(hlava)
        w.writerows(sorted(radky))
    return len(radky)


def radky_csv(jmeno):
    with open(CACHE / jmeno, encoding="utf-8-sig", newline="") as f:
        yield from csv.DictReader(f)


NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def xlsx(zipf, konec):
    """První list tabulky jako seznam řádků {sloupec: hodnota}."""
    jm = [n for n in zipf.namelist() if n.endswith("/" + konec) or n == konec]
    assert len(jm) == 1, (konec, jm)
    z = zipfile.ZipFile(io.BytesIO(zipf.read(jm[0])))
    texty = ["".join(t.text or "" for t in s.iter("{%s}t" % NS["m"])) for s in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS)]
    ven = []
    for r in ET.fromstring(z.read("xl/worksheets/sheet1.xml")).iter("{%s}row" % NS["m"]):
        b = {}
        for c in r.findall("m:c", NS):
            v = c.find("m:v", NS)
            if v is not None and v.text is not None:
                b[re.match(r"[A-Z]+", c.get("r"))[0]] = texty[int(v.text)] if c.get("t") == "s" else v.text
        ven.append(b)
    return ven


def poradi(sl):
    n = 0
    for ch in sl:
        n = n * 26 + ord(ch) - 64
    return n


def cisla(radek):
    """Číselné buňky řádku zleva doprava."""
    return [v for _, v in sorted(((poradi(k), v) for k, v in radek.items())) if re.fullmatch(r"-?\d+(\.\d+)?(E-?\d+)?", v)]


def main():
    for j, (_, u) in ZDROJE.items():
        stahni(j, u)
    pocty = {}

    # 1. zemřelí: věk × příčina, obě pohlaví, 2022–2025.
    priciny = {"0", "C00TC97", "I00TI99", "X60TX84Y870"}
    um = []
    with open(CACHE / "OBY04C.csv", encoding="utf-8-sig", newline="") as f:
        ctec = csv.reader(f)  # názvy příčin obsahují i zalomení řádku, proto celý soubor čte csv, ne po řádcích
        assert next(ctec) == ["Ukazatel", "IndicatorType", "Pohlaví", "POHL2", "Věkové skupiny (pětileté)", "VEK5C", "Příčina smrti", "PRICSMRTVYB1", "Roky", "CasR", "Všechna území", "UZ01234B", "Hodnota", "MJ_TEXT", "MJ_SYMBOL"]
        for r in ctec:
            if r[1] == "5393" and r[3] == "0" and r[7] in priciny and r[9] >= "2022" and r[11] in UZEMI:
                um.append((r[9], r[11], r[7], r[5], r[4], r[12]))
    pocty["umrti.csv"] = zapis("umrti.csv", ["rok", "uzemi", "pricina", "vek_kod", "vek", "zemreli"], um)

    pocty["obyvatele.csv"] = zapis("obyvatele.csv", ["k_31_12", "uzemi", "pohlavi", "vek", "obyvatel"], [
        (r["CasRB"], r["Uz012"], r["POHL2"], r["Věk (roky)"].split()[0], r["Hodnota"])
        for r in radky_csv("OBY02BHVD.csv") if r["CasRB"] >= "2021" and r["Uz012"] in UZEMI and r["VEK1C"] != "VEKC"])
    pocty["narozeni.csv"] = zapis("narozeni.csv", ["rok", "uzemi", "zive_narozeni"], [
        (r["CasR"], r["UZ01234B"], r["Hodnota"]) for r in radky_csv("OBY03.csv")
        if r["Ukazatel"] == "Živě narození" and r["CasR"] >= "2022" and r["UZ01234B"] in UZEMI])
    pocty["nadeje.csv"] = zapis("nadeje.csv", ["zdroj", "obdobi", "uzemi", "pohlavi", "nadeje_doziti"], [
        ("csu", r["CAS2R"], r["Uz2"], r["POHZM"], r["Hodnota"]) for r in radky_csv("OBY04BK.csv")
        if r["Ukazatel"] == "Naděje dožití (ex)" and r["Věk (roky)"] == "0" and r["CAS2R"] >= "2022"
    ] + [("csu", r["CasRC"], r["Uz0A"], r["POHZM"], r["Hodnota"]) for r in radky_csv("OBY04BCR.csv")
         if r["Ukazatel"] == "Naděje dožití (ex)" and r["Věk (roky)"] == "0" and r["CasRC"] >= "2022"
    ] + [("oecd", r["TIME_PERIOD"], r["REF_AREA"].replace("CZE", "CZ"), {"_T": "0", "M": "1", "F": "2"}[r["SEX"]], r["OBS_VALUE"])
         for r in radky_csv("oecd-status.csv")
         if r["MEASURE"] == "LFEXP" and r["TIME_PERIOD"] >= "2022" and r["REF_AREA"].replace("CZE", "CZ") in UZEMI])
    pocty["ucty.csv"] = zapis("ucty.csv", ["rok", "uzemi", "cisty_disponibilni_duchod_kc_na_obyvatele"], [
        (r["CasR"], r["Uz012"], r["Hodnota"]) for r in radky_csv("WNUC04.csv")
        if r["Ukazatel"] == "Čistý disponibilní důchod domácností na 1 obyvatele (Kč, běžné ceny)" and r["CasR"] >= "2020" and r["Uz012"] in UZEMI])

    e = json.loads((CACHE / "eurostat-ilc_li41.json").read_text("utf-8"))
    g, t = (e["dimension"][k]["category"]["index"] for k in ("geo", "time"))
    pocty["chudoba.csv"] = zapis("chudoba.csv", ["rok", "region_soudrznosti", "mira_ohrozeni_prijmovou_chudobou"], [
        (rok, geo, e["value"][str(gi * len(t) + ti)]) for geo, gi in g.items() for rok, ti in t.items() if str(gi * len(t) + ti) in e["value"]])

    e = json.loads((CACHE / "eurostat-hlth_cd_asdr2.json").read_text("utf-8"))
    d, g, t = (e["dimension"][k]["category"]["index"] for k in ("icd10", "geo", "time"))
    kody = {"I": "I00TI99", "C": "C00TC97", "X60-X84_Y870": "X60TX84Y870", "A-R_V-Y": "0"}
    pocty["eurostat-umrtnost.csv"] = zapis("eurostat-umrtnost.csv", ["rok", "region_soudrznosti", "pricina", "standardizovana_umrtnost"], [
        (rok, geo, kody[x], e["value"][i]) for x, di in d.items() for geo, gi in g.items() for rok, ti in t.items()
        if (i := str((di * len(g) + gi) * len(t) + ti)) in e["value"]])

    e = json.loads((CACHE / "eurostat-hlth_cd_ypyll.json").read_text("utf-8"))
    pocty["eurostat-ztracene-roky.csv"] = zapis("eurostat-ztracene-roky.csv", ["rok", "region_soudrznosti", "ztracene_roky_do_75_na_100k"], [
        (2023, geo, e["value"][str(i)]) for geo, i in e["dimension"]["geo"]["category"]["index"].items()])

    # Ročenka: pořadí sloupců v tabulce 27.101 je ČR + 14 krajů v pořadí KODY, v kapitole 21 jsou kraje v řádcích ve stejném pořadí.
    z = zipfile.ZipFile(CACHE / "rocenka-CZ053.zip")
    roc, uz = [], ["CZ", *KODY]
    t27 = xlsx(z, "2627101.xlsx")
    for nazev, klic in (("Lékaři celkem", "lekari_vcetne_zubnich_uvazky"), ("z toho zubní lékaři", "zubni_lekari_uvazky"), ("Počet obyvatel (k 31. 12.)", "obyvatel_31_12"), ("případy hospitalizace", "hospitalizace_akutni")):
        r = [x for x in t27 if (x.get("A") or "").strip().startswith(nazev)]
        assert len(r) == 1, (nazev, len(r))
        h = cisla(r[0])
        assert len(h) == 15, (nazev, h)
        roc += [("27.101", 2025, u, klic, v) for u, v in zip(uz, h)]
    jmena = ["Česko", "Hl. m. Praha", "Středočeský", "Jihočeský", "Plzeňský", "Karlovarský", "Ústecký", "Liberecký", "Královéhradecký", "Pardubický", "Vysočina", "Jihomoravský", "Olomoucký", "Zlínský", "Moravskoslezský"]
    for tab, soubor, sloupce in (("21.103", "2621103.xlsx", {4: ("hospitalizace_akutni", 2025)}),
                                 ("21.115", "2621115.xlsx", {7: ("incidence_c18_c20_muzi_na_100k", 2024), 8: ("incidence_c18_c20_zeny_na_100k", 2024), 12: ("incidence_c50_zeny_na_100k", 2024)})):
        t21 = xlsx(z, soubor)
        for u, j in zip(uz, jmena):
            r = [x for x in t21 if (x.get("A") or "").strip().startswith(j)]
            r = [x for x in r if len(cisla(x)) >= 10]
            assert len(r) == 1, (tab, j, len(r))
            h = cisla(r[0])
            roc += [(tab, rok, u, klic, h[i]) for i, (klic, rok) in sloupce.items()]
    pocty["rocenka.csv"] = zapis("rocenka.csv", ["tabulka", "rok", "uzemi", "ukazatel", "hodnota"], [tuple(map(str, x)) for x in roc])

    def otisk(p):
        h = hashlib.sha256()
        with open(p, "rb") as f:
            while k := f.read(1 << 20):
                h.update(k)
        return h.hexdigest()

    (TADY / "vstup.json").write_text(json.dumps({
        "stazeno": datetime.date.today().isoformat(),
        "licence": "ČSÚ: volné užití s uvedením zdroje (CC BY 4.0). Eurostat a OECD: volné užití s uvedením zdroje. Ve vstup/ jsou jen vybrané řádky, hodnoty beze změny.",
        "puvodni_soubory": [{"soubor": j, "nazev": n, "url": u, "bajtu": (CACHE / j).stat().st_size, "sha256": otisk(CACHE / j)} for j, (n, u) in ZDROJE.items()],
        "vyber": [{"soubor": f"vstup/{j}", "radku": n, "sha256": otisk(VEN / j)} for j, n in pocty.items()],
    }, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(pocty)


if __name__ == "__main__":
    main()
