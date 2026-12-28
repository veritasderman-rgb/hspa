#!/usr/bin/env python3
"""Osmnáct celostátních ukazatelů z OECD, ČSÚ, SÚKL, ÚZIS, NMS a České nefrologické společnosti.

    python3 ingest/vypocty/ukazatele-ruzne/vypocet.py

Čte jen vstup/hodnoty.csv, bez sítě. Když otisk nesedí s vstup.json, skončí.
"""
import csv
import hashlib
import json
import sys
from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
JMENO = "ukazatele-ruzne"
z = json.loads((TADY / "vstup.json").read_text("utf-8"))["vyber"][0]
if hashlib.sha256((TADY / z["soubor"]).read_bytes()).hexdigest() != z["sha256"]:
    sys.exit("Otisk vstupu nesedí. Vstup se změnil, spusťte vstup.py.")
V = defaultdict(lambda: defaultdict(dict))  # ukazatel → rok → položka → hodnota
with open(TADY / "vstup" / "hodnoty.csv", encoding="utf-8", newline="") as f:
    for r in csv.DictReader(f):
        V[r["ukazatel"]][int(r["rok"])][r["polozka"]] = Decimal(r["hodnota"])
LIDE = V["obyvatele"]
PRUMER, DETI, DOSPELI, SENIORI = "průměr roku", "0–19 let k 1. 1.", "15–64 let k 1. 1.", "65+ let k 1. 1."
LECEBNE = ("IVF", "KET", "OoR", "EmR", "FREEZ", "FREMB")


def zaokr(x, mist):
    v = Decimal(x).quantize(Decimal(1).scaleb(-mist), ROUND_HALF_UP)
    return float(v) if mist else int(v)


def soucet(x, zacatek=""):
    return sum(v for p, v in x.items() if p.startswith(zacatek))


def rada(u, citatel, jmenovatel, krat):
    out = {}
    for y, x in V[u].items():
        a, b = citatel(x), jmenovatel(x, y)
        if b:
            out[y] = (a, b, a / b * krat)
    return out


def oecd(u):
    return {y: (x["hodnota OECD"], 1, x["hodnota OECD"]) for y, x in V[u].items()}


def lide(skupina):
    return lambda x, y: LIDE.get(y, {}).get(skupina)


def predavkovani():
    """Řádek „celkem“ do roku 2022 benzodiazepiny neobsahuje (rovná se součtu ostatních látek), od roku 2023 ano."""
    out = {}
    for y, x in V["umrtnost_predavkovani_drogy"].items():
        a = x["celkem v tabulce"] if y <= 2022 else x["celkem v tabulce"] - x["Benzodiazepiny"]
        out[y] = (a, LIDE[y][DOSPELI], a / LIDE[y][DOSPELI] * 10**6)
    return out


UKAZATELE = {
    # id: (výpočet, desetinná místa, řada rok → (čitatel, jmenovatel, hodnota), od kterého roku se zobrazuje)
    "amputace_dk_diabetici": ("převzatá hodnota OECD (ADMRDMAI, věkově standardizováno)", 1, oecd("amputace_dk_diabetici"), 2014),
    "nadmerna_umrtnost_schizofrenie": ("převzatá hodnota OECD (EXCESCHI, 15–74 let)", 1, oecd("nadmerna_umrtnost_schizofrenie"), 2012),
    "nahrada_kycelniho_kloubu_100k": ("převzatá hodnota OECD (CM8151_8153)", 1, oecd("nahrada_kycelniho_kloubu_100k"), 2022),
    "nahrada_kolenniho_kloubu_100k": ("primární a revizní operace kolena / průměrný počet obyvatel × 100 000", 1, rada("nahrada_kolenniho_kloubu_100k", soucet, lide(PRUMER), 10**5), None),
    "psychiatri_per_100k": ("psychiatři (osoby, OECD) / průměrný počet obyvatel × 100 000", 1, rada("psychiatri_per_100k", soucet, lide(PRUMER), 10**5), 2019),
    "neuspokojene_zadosti_pobytove_pece_seniori": ("neuspokojené žádosti / lůžka × 100, domovy pro seniory a domovy se zvláštním režimem", 1, rada("neuspokojene_zadosti_pobytove_pece_seniori", lambda x: soucet(x, "žádosti"), lambda x, y: soucet(x, "lůžka"), 100), None),
    "pecovatelska_sluzba_klienti_per_1000_65plus": ("klienti pečovatelské služby / obyvatelé 65+ k 1. 1. × 1 000", 1, rada("pecovatelska_sluzba_klienti_per_1000_65plus", soucet, lide(SENIORI), 1000), None),
    "konopi_lecebne_vydej": ("vydané léčebné konopí, kg", 1, rada("konopi_lecebne_vydej", soucet, lambda x, y: 1000, 1), None),
    "umrti_doma_nebo_hospici_pct": ("(zemřelí doma + v lůžkovém hospici) / všichni zemřelí", 1, rada("umrti_doma_nebo_hospici_pct", lambda x: x["doma"] + x["lůžkový hospic"], lambda x, y: x["doma"] + x["jinde a nezjištěno"], 100), None),
    "centralizace_velmi_predcasnych_porodu": ("živě narození do 31. týdne v perinatologických centrech / všichni živě narození do 31. týdne", 1, rada("centralizace_velmi_predcasnych_porodu", lambda x: x["perinatologické centrum"], lambda x, y: soucet(x), 100), None),
    "asistovana_reprodukce_cykly_mil": ("léčebné cykly bez darování vajíček a jejich zamrazení / průměrný počet obyvatel × 1 000 000", 0, rada("asistovana_reprodukce_cykly_mil", lambda x: sum(x.get(c, 0) for c in LECEBNE), lide(PRUMER), 10**6), None),
    "nevyuzite_osetrovaci_dny_ip": ("nasmlouvaná lůžka × 365 − intenzivní ošetřovací dny", 0, {y: (v := x["nasmlouvaná lůžka"] * 365 - x["intenzivní ošetřovací dny"], 1, v) for y, x in V["nevyuzite_osetrovaci_dny_ip"].items()}, None),
    "pacienti_domaci_pece_per_1000": ("přepočet na 1 000 obyvatel převzatý z ÚZIS (výkaz A089)", 2, {y: (x["pacienti"], LIDE[y][PRUMER], x["na 1 000 obyvatel podle ÚZIS"]) for y, x in V["pacienti_domaci_pece_per_1000"].items()}, None),
    "pet_skenery_per_milion": ("přístroje PET / průměrný počet obyvatel × 1 000 000", 1, rada("pet_skenery_per_milion", soucet, lide(PRUMER), 10**6), None),
    "pedopsychiatri_per_100k_deti": ("úvazky dětských psychiatrů ve třech druzích péče / děti 0–19 let k 1. 1. × 100 000", 1, rada("pedopsychiatri_per_100k_deti", soucet, lide(DETI), 10**5), None),
    "podil_peritonealni_dialyzy": ("pacienti s peritoneální dialýzou / všichni pravidelně dialyzovaní", 1, rada("podil_peritonealni_dialyzy", lambda x: x["peritoneální dialýza"], lambda x, y: x["pravidelná dialýza celkem"], 100), None),
    "umrtnost_predavkovani_drogy": ("smrtelná předávkování bez benzodiazepinů / obyvatelé 15–64 let k 1. 1. × 1 000 000", 1, predavkovani(), None),
    "lpod_share_critical": ("přípravky s příznakem omezené dostupnosti / přípravky dodané za 12 měsíců", 1, rada("lpod_share_critical", lambda x: soucet(x, "přípravky"), lambda x, y: soucet(x, "dodané"), 100), None),
    "porodni_asistentka_navstevy_porody": ("ženy s návštěvou porodní asistentky / porody × 100, rok 2026 jen 1. čtvrtletí", 1, rada("porodni_asistentka_navstevy_porody", lambda x: sum(v for p, v in x.items() if p.startswith("ženy") and "2026Q2" not in p), lambda x, y: sum(v for p, v in x.items() if p.startswith("porody") and "2026Q2" not in p), 100), None),
}


def main():
    ven = {i: {"vypocet": p, "zobrazit_od": od or min(r), "zobrazit_do": max(r), "rada": [{"rok": y, "citatel": zaokr(a, 1), "jmenovatel": zaokr(b, 0), "hodnota": zaokr(v, m)} for y, (a, b, v) in sorted(r.items())]} for i, (p, m, r, od) in UKAZATELE.items()}
    (ROOT / "data" / f"{JMENO}.json").write_text(json.dumps({"version": "1.0", "poznamka": f"Spočteno skriptem ingest/vypocty/{JMENO}/vypocet.py. Zadání, vstupy, kontrola a protokol jsou v téže složce.", "ukazatele": ven}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    with open(ROOT / "data" / f"{JMENO}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["ukazatel", "vypocet", "rok", "citatel", "jmenovatel", "hodnota"])
        for i, x in ven.items():
            for r in x["rada"]:
                w.writerow([i, x["vypocet"], r["rok"], str(r["citatel"]).replace(".", ","), r["jmenovatel"], str(r["hodnota"]).replace(".", ",")])


if __name__ == "__main__":
    main()
