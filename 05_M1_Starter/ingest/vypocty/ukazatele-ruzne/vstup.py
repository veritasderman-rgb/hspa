#!/usr/bin/env python3
"""Vstup sady ukazatele-ruzne: z veřejných souborů vybere jen řádky, které výpočet potřebuje. Nepřepočítává.

    python3 ingest/vypocty/ukazatele-ruzne/vstup.py [složka se staženými soubory]

Soubory ÚZIS a NZIP jsou z prostředí agenta nedostupné, stahuje je počítač vydavatele (adresy v ZDROJE).
Čtení XLSX potřebuje openpyxl, čtení PDF program pdftotext.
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
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

import openpyxl

TADY = Path(__file__).resolve().parent
C = Path(sys.argv[1]) if len(sys.argv) > 1 else TADY.parents[2] / "ingest" / "cache" / "ukazatele-3"
O = "https://sdmx.oecd.org/public/rest/data/OECD.ELS.HD,"
CSU = "https://csu.gov.cz/docs/107508/"
DZ, NZ, UZ = "https://datanzis.uzis.gov.cz/data/", "https://www.nzip.cz/data/", "https://www.uzis.cz/res/f/"
EU = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
ZDROJE = {
    "amp.csv": O + "DSD_HCQO@DF_PC,2.1/CZE.A.ADMRDMAI..._T.OBS..?startPeriod=2010&format=csvfilewithlabels",
    "schizo.csv": O + "DSD_HCQO@DF_MH,1.0/CZE.A.EXCESCHI.FCTR_POP_MORT.Y15T74._T.OBS.?format=csvfilewithlabels",
    "kycel.csv": O + "DSD_HEALTH_PROC@DF_SURG_PROC,1.2/CZE.PRC.PRC_10P5PS.CM8151_8153..............?startPeriod=2010&format=csvfilewithlabels",
    "psych.csv": O + "DSD_HEALTH_EMP_REAC@DF_PHYS_CAT,/CZE........?startPeriod=2010&format=csvfilewithlabels",
    "soc2025.xlsx": CSU + "af5f9c78-4d21-d4f4-a2a9-9f758504aae4/19002925tabulky.xlsx?version=1.0",
    "soc2024.xlsx": CSU + "b439a1ea-b0e0-0368-0ccb-6fb7d10429cd/19002924_tabulky.xlsx",
    "soc2023.xlsx": CSU + "11669b12-a4d7-f6d5-407e-7f2435bb9dc7/19002923_tabulky.xlsx",
    "soc2022.xlsx": CSU + "4cbdfba3-e475-e1ba-eb24-2cc18fa20517/19002922t.xlsx?version=1.0",
    "klp2025.xlsx": "https://sukl.gov.cz/wp-content/uploads/2026/01/KLP_2025-12.xlsx",
    "klp2024.pdf": "https://sukl.gov.cz/wp-content/uploads/2025/02/KLP_2024.pdf",
    "pd1779.pdf": "https://www.nefrol.cz/force-download/1779",
    "drogy.pdf": "https://www.drogy-info.cz/data/obj_files/35828/1409/Zpr%C3%A1va%20o%20neleg%C3%A1ln%C3%ADch%20drog%C3%A1ch%20v%20%C4%8CR%202025_web.pdf",
    "klouby.csv": DZ + "NR-19-NRKN/NR-19-05/Otevrena-data-NR-19-05-totalni-endoprotezy-pocet.csv",
    "zemreli-mista.csv": DZ + "NR-06-LPZ/NR-06-38/Otevrena-data-NR-06-38-zemreli-vek-pohlavi-kraje-diagnozy-mista.csv",
    "hospic.xlsx": NZ + "lpz/datove-souhrny/Datovy-souhrn-NR-06-31-zemreli-luzkovy-hospic-2026-01.xlsx",
    "novorozenci.csv.gz": DZ + "NR-10-NRRZ-NAR/NR-10-13/Otevrena-data-NR-10-13-novorozenci-cesko.csv.gz",
    "ar.csv.gz": DZ + "NR-09-NRRZ-AR/NR-09-02/Otevrena-data-NR-09-02-asistovana-reprodukce-prubeh-efektivita.csv.gz",
    "intenzivni.xlsx": NZ + "dohodovaci-rizeni/datove-souhrny/Datovy-souhrn-OIS-11-48-intenzivni-pece-hodnoceni-2026-01.xlsx",
    "domaci-pece.xlsx": NZ + "vykazy/datove-souhrny/Datovy-souhrn-SSS-07-22-vykaz-a089-domaci-zdravotni-pece-2026-01.xlsx",
    "pristroje.xlsx": NZ + "zdravotnicka-technika/datove-souhrny/Datovy-souhrn-SSS-04-02-pristrojove-vybaveni-2025-01.xlsx",
    "psych2022.pdf": UZ + "008442/psych2022.pdf",
    "pop-prumer.json": EU + "demo_gind?geo=CZ&indic_de=AVG&sinceTimePeriod=2006",
    "pop-vek.json": EU + "demo_pjangroup?geo=CZ&sex=T&sinceTimePeriod=2010",
}
ZDROJE["lpod.json"] = "https://prehledy.sukl.cz/hsz/v1/nedostupne-lp?platOd=2020-01-01&platDo=2030-12-31"
ZDROJE |= {f"dis{r}.zip": f"https://opendata.sukl.gov.cz/soubory/DIS13/DIS13_rok_{r}.zip" for r in (2024, 2025)}
ZDROJE |= {f"dis2026{m:02d}.csv": f"https://opendata.sukl.gov.cz/soubory/DIS13/DIS13_2026{m:02d}v01.csv" for m in range(1, 12)}
KLP = {2018: "2024/10/cely-rok-2018", 2019: "2024/10/rok-2019-prosinec-word", 2020: "2024/10/rok-2020-word-prosinec-2020-oprava", 2021: "2024/10/rok-2021-word-prosinec-2021", 2022: "2024/10/pdf-prosinec-2022", 2023: "2024/10/pdf-prosinec-2023"}
ZDROJE |= {f"klp{r}.pdf": f"https://sukl.gov.cz/wp-content/uploads/{u}.pdf" for r, u in KLP.items()}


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
    return list(openpyxl.load_workbook(soubor(jm), data_only=True)[list_].iter_rows(values_only=True))


def pdf(jm):
    return subprocess.run(["pdftotext", "-layout", str(soubor(jm)), "-"], capture_output=True, text=True, check=True).stdout


VEN = []  # ukazatel, rok, polozka, hodnota


def dej(ukazatel, rok, polozka, hodnota):
    VEN.append([ukazatel, int(rok), polozka, hodnota])


def dodane(b):
    try:
        t = b.decode("utf-8-sig")
    except UnicodeDecodeError:
        t = b.decode("cp1250")
    out = set()
    for r in csv.DictReader(io.StringIO(t), delimiter=";"):
        if r["Typ pohybu"] == "D" and float(next(v for k, v in r.items() if k and k.startswith("Počet balení")).replace(",", ".").replace("\xa0", "").replace(" ", "")) > 0:
            out.add(r["Kód SÚKL"].zfill(7))
    return out


def main():
    for u, jm in (("amputace_dk_diabetici", "amp.csv"), ("nadmerna_umrtnost_schizofrenie", "schizo.csv"), ("nahrada_kycelniho_kloubu_100k", "kycel.csv")):
        for r in tab(jm):
            dej(u, r["TIME_PERIOD"], "hodnota OECD", r["OBS_VALUE"])
    for r in tab("psych.csv"):
        if r["HEALTH_PROF"] == "EMPLPSYS" and r["UNIT_MEASURE"] == "PS":
            dej("psychiatri_per_100k", r["TIME_PERIOD"], "psychiatři (osoby)", r["OBS_VALUE"])
    for vydani in (2022, 2023, 2024, 2025):
        rok = vydani - 1
        zad = next(r for r in xl(f"soc{vydani}.xlsx", "5.16") if str(r[0]).strip() in ("Celkem ČR", "Česká republika"))
        dej("neuspokojene_zadosti_pobytove_pece_seniori", rok, "žádosti domovy pro seniory", zad[1])
        dej("neuspokojene_zadosti_pobytove_pece_seniori", rok, "žádosti domovy se zvláštním režimem", zad[2])
        for r in xl(f"soc{vydani}.xlsx", "5.10"):
            if str(r[0]).strip().lower() in ("domovy pro seniory", "domovy se zvláštním režimem"):
                dej("neuspokojene_zadosti_pobytove_pece_seniori", rok, "lůžka " + str(r[0]).strip().lower(), r[2])
    for r in xl("soc2025.xlsx", "5.08"):
        if str(r[0]).isdigit() and int(r[0]) >= 2015:
            dej("pecovatelska_sluzba_klienti_per_1000_65plus", r[0], "klienti", r[2])
    dej("konopi_lecebne_vydej", 2025, "vydáno g", next(r for r in xl("klp2025.xlsx", "vydej") if "Total" in map(str, r[:2]))[2])
    t = pdf("klp2024.pdf")
    dej("konopi_lecebne_vydej", 2024, "vydáno g", re.search(r"Celkem vydáno.*?Celkem\s+([\d ]+,\d+)", t, re.S).group(1).replace(" ", "").replace(",", "."))
    k = Counter()
    for r in tab("klouby.csv"):
        if r["kloub"] == "2":
            k[r["rok"], {"P": "primární", "R": "revizní"}[r["typ_operace"]]] += int(r["pocet_operaci"])
    for (y, p), v in sorted(k.items()):
        dej("nahrada_kolenniho_kloubu_100k", y, p, v)
    k = Counter()
    for r in tab("zemreli-mista.csv"):
        if r["kraj"] == "CZ0":
            k[r["rok"], "doma" if r["misto"] == "1" else "jinde a nezjištěno"] += int(r["pocet"])
    for (y, p), v in sorted(k.items()):
        dej("umrti_doma_nebo_hospici_pct", y, p, v)
    h = xl("hospic.xlsx", "Data")
    hl, cr = next(r for r in h if r[0] == "Kraj" or r[1] == "Kraj"), next(r for r in h if "Česká republika" in r)
    for y, v in zip(hl, cr):
        if str(y).isdigit() and int(y) >= 2013:
            dej("umrti_doma_nebo_hospici_pct", y, "lůžkový hospic", v)
    k = Counter()
    for r in tab("novorozenci.csv.gz"):
        if r["gestacni_stari"] == "1" and int(r["rok_narozeni"]) >= 2014:
            k[r["rok_narozeni"], "perinatologické centrum" if r["typ_PZS"] == "3" else "jinde"] += 1
    for (y, p), v in sorted(k.items()):
        dej("centralizace_velmi_predcasnych_porodu", y, p, v)
    k = Counter((r["rok_zahajeni"], r["cil_cyklu"]) for r in tab("ar.csv.gz"))
    for (y, p), v in sorted(k.items()):
        dej("asistovana_reprodukce_cykly_mil", y, p, v)
    s = Counter()
    for r in xl("intenzivni.xlsx", "hodnocení")[19:]:
        if r[0]:
            for y, a in ((2023, 5), (2024, 20)):
                s[y, "nasmlouvaná lůžka"] += r[a] or 0
                s[y, "intenzivní ošetřovací dny"] += sum(x or 0 for x in r[a + 1 : a + 7])
    for (y, p), v in sorted(s.items()):
        dej("nevyuzite_osetrovaci_dny_ip", y, p, v)
    a = xl("domaci-pece.xlsx", "tabulky absolutni")
    hl = next(r for r in a if "2007" in map(str, r))
    pac = next(r for r in a if any(str(x).strip().startswith("Počet pacientů") for x in r[:3]))
    for y, v in zip(hl, pac):
        m = re.match(r"(20\d\d)", str(y))
        if m and int(m[1]) >= 2016:
            dej("pacienti_domaci_pece_per_1000", m[1], "pacienti", round(float(v)))
    a = xl("domaci-pece.xlsx", "tabulky standardizace")
    hl = next(r for r in a if "2007" in map(str, r))
    pac = next(r for r in a if any(str(x).strip().startswith("Počet pacientů") for x in r[:3]))
    for y, v in zip(hl, pac):
        m = re.match(r"(20\d\d)", str(y))
        if m and int(m[1]) >= 2016:
            dej("pacienti_domaci_pece_per_1000", m[1], "na 1 000 obyvatel podle ÚZIS", v)
    a = xl("pristroje.xlsx", "Vývoj_v_ČR")
    pet = next(r for r in a if str(r[0]).strip() == "50-51")
    for y, v in zip(a[1], pet):
        m = re.match(r"(20\d\d)", str(y))
        if m:
            dej("pet_skenery_per_milion", m[1], "přístroje PET", v)
    t = pdf("psych2022.pdf")
    for cast, nadpis in (("ambulance", "Počet lékařů dle hlavní nasmlouvané"), ("dlouhodobá lůžka", "Počet lékařů v dlouhodobé lůžkové"), ("akutní lůžka", "Počet lékařů v akutní lůžkové")):
        blok = t[t.rindex(nadpis) :][:3500]
        for m in list(re.finditer(r"^\s*(20[12]\d)\s+\d+\s+([\d.]+)", blok, re.M))[:13]:
            dej("pedopsychiatri_per_100k_deti", m[1], cast, m[2])
    cisla = [re.findall(r"\d+", l) for l in pdf("pd1779.pdf").splitlines()]
    for i, r in enumerate(cisla):
        if len(r) in (1, 7) and all(re.fullmatch(r"20[12]\d", x) for x in r) and int(r[0]) >= 2010:
            # tabulka je v PDF rozlomená: rok 2016 má počet na konci jedné strany a přepočet na začátku druhé
            druha = r[0] == "2016"
            rad = [x for x in cisla[i + 1 : i + 60] if len(x) in (2, 13) and len(x) == (2 if len(r) == 1 else 13)][:9]
            for radek, nazev in ((4, "peritoneální dialýza"), (8, "pravidelná dialýza celkem")):
                for y, v in zip(r[1:] if druha else r, rad[radek][1 if druha else 0 :: 2]):
                    dej("podil_peritonealni_dialyzy", y, nazev, v)
    t = pdf("drogy.pdf")
    blok = t[t.index("Blíže neurčeno") :][:2600]
    for l in blok.splitlines():
        m = re.match(r"\s*(\D+?)\s{3,}((?:\d+\s+){9}\d+)\s*$", l)
        if m and m[1].strip():
            for y, v in zip(range(2015, 2025), m[2].split()):
                if y >= 2021:
                    dej("umrtnost_predavkovani_drogy", y, m[1].strip(), v)
        elif re.match(r"\s*(?:\d+\s+){9}\d+\s*$", l):
            for y, v in zip(range(2015, 2025), l.split()):
                if y >= 2021:
                    dej("umrtnost_predavkovani_drogy", y, "celkem v tabulce", v)

    for rok in KLP:
        cast = pdf(f"klp{rok}.pdf").split("na diagnózu")[0]
        mes = re.findall(rf"^\s*(?:Leden|Únor|Březen|Duben|Květen|Červen|Červenec|Srpen|Září|Říjen|Listopad|Prosinec)(?: {rok})?[ ]{{3,}}\d+[ ]{{3,}}(\d+(?: \d{{3}})*(?:[.,]\d+)?)[ ]{{3,}}", cast, re.M)
        assert len(mes) == 12, (rok, mes)
        for m, v in enumerate(mes, 1):
            dej("konopi_lecebne_vydej", rok, f"vydáno g, měsíc {m:02d}", v.replace(" ", "").replace(",", "."))
    d = json.loads(soubor("pop-prumer.json").read_text())
    for y, i in d["dimension"]["time"]["category"]["index"].items():
        if str(i) in d["value"]:
            dej("obyvatele", y, "průměr roku", d["value"][str(i)])
    d = json.loads(soubor("pop-vek.json").read_text())
    vek, cas = d["dimension"]["age"]["category"]["index"], d["dimension"]["time"]["category"]["index"]
    f = lambda a, i: d["value"].get(str(vek[a] * len(cas) + i))
    for y, i in cas.items():
        skup = {"0–19 let k 1. 1.": ["Y_LT5", "Y5-9", "Y10-14", "Y15-19"], "15–64 let k 1. 1.": [f"Y{x}-{x + 4}" for x in range(15, 65, 5)], "65+ let k 1. 1.": ["Y_GE65"] if "Y_GE65" in vek else ["Y65-69", "Y70-74", "Y75-79", "Y80-84", "Y_GE85"]}
        for n, v in skup.items():
            if all(f(a, i) is not None for a in v):
                dej("obyvatele", y, n, sum(f(a, i) for a in v))
    baleni = {}  # měsíc → kódy SÚKL s dodávkou
    for rok in (2024, 2025):
        with zipfile.ZipFile(soubor(f"dis{rok}.zip")) as z:
            for n in z.namelist():
                baleni[re.search(r"20\d{4}", n)[0]] = dodane(z.read(n))
    for m in range(1, 12):
        baleni[f"2026{m:02d}"] = dodane(soubor(f"dis2026{m:02d}.csv").read_bytes())
    poz = json.loads(soubor("lpod.json").read_text("utf-8"))
    for den, posl in (("2024-12-31", "202412"), ("2025-12-31", "202512"), ("2026-11-30", "202611")):
        mes = [m for m in sorted(baleni) if m <= posl][-12:]
        assert len(mes) == 12
        dej("lpod_share_critical", den[:4], f"přípravky s omezenou dostupností k {den}", len({x["kodSUKL"] for x in poz if x["typ"] == 2 and x["platOd"] <= den and (x.get("platDo") or "9999") >= den}))
        dej("lpod_share_critical", den[:4], f"dodané přípravky za 12 měsíců do {den}", len(set().union(*(baleni[m] for m in mes))))
    d = json.loads((TADY.parents[1] / "manual" / "uzis-06211" / "uzis-06211-2025q1-2026q2.json").read_text("utf-8"))
    b = next(c for c in d["cells"] if (c["zp"], c["kraj"]) == ("ALL", "CZ"))
    for q in d["period"]:
        zeny, porody = b["zeny"][q], b["porody"][q]
        dej("porodni_asistentka_navstevy_porody", q[:4], f"ženy s návštěvou {q}", zeny)
        dej("porodni_asistentka_navstevy_porody", q[:4], f"porody {q}", porody)
    (TADY / "vstup").mkdir(exist_ok=True)
    with open(TADY / "vstup" / "hodnoty.csv", "w", encoding="utf-8", newline="") as g:
        w = csv.writer(g, lineterminator="\n")
        w.writerow(["ukazatel", "rok", "polozka", "hodnota"])
        w.writerows(sorted(VEN, key=lambda r: (r[0], r[1], r[2])))
    (TADY / "vstup.json").write_text(json.dumps({"stazeno": datetime.date.today().isoformat(), "vyber": [{"soubor": "vstup/hodnoty.csv", "sha256": hashlib.sha256((TADY / "vstup" / "hodnoty.csv").read_bytes()).hexdigest()}], "zdroje": [{"soubor": j, "url": u, "sha256": hashlib.sha256(soubor(j).read_bytes()).hexdigest()} for j, u in ZDROJE.items()]}, ensure_ascii=False, indent=1) + "\n", "utf-8")


if __name__ == "__main__":
    main()
