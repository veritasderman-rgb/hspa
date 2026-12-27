#!/usr/bin/env python3
"""Krajské ukazatele z ČSÚ, OECD a Eurostatu — hlavní výpočet.

Zadání: zadani.md   Vstup: vstup/*.csv (vybral vstup.py, otisky ve vstup.json)
Výstup: data/kraje-csu.json, data/kraje-csu.csv
Druhý, nezávisle napsaný přepočet: kontrola.mjs (Node).

    python3 ingest/vypocty/kraje-csu/vypocet.py

Jen standardní knihovna. Nic nestahuje, vstup je v repozitáři.
"""
import csv
import hashlib
import json
import math
from collections import defaultdict
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
KRAJE = [("CZ010", "Praha"), ("CZ020", "Středočeský"), ("CZ031", "Jihočeský"), ("CZ032", "Plzeňský"),
         ("CZ041", "Karlovarský"), ("CZ042", "Ústecký"), ("CZ051", "Liberecký"), ("CZ052", "Královéhradecký"),
         ("CZ053", "Pardubický"), ("CZ063", "Vysočina"), ("CZ064", "Jihomoravský"), ("CZ071", "Olomoucký"),
         ("CZ072", "Zlínský"), ("CZ080", "Moravskoslezský")]
# Evropská standardní populace 2013: věkové skupiny 0, 1–4, 5–9 … 90–94, 95+
ESP = [1000, 4000, 5500, 5500, 5500, 6000, 6000, 6500, 7000, 7000, 7000, 7000, 6500, 6000, 5500, 5000, 4000, 2500, 1500, 800, 200]
SKUPINY = ["0", "1 - 4"] + [f"{a} - {a + 4}" for a in range(5, 95, 5)] + ["95 a více"]
DOLNI = [0, 1] + list(range(5, 100, 5))
STREDY = [0.5, 3.0] + [a + 2.5 for a in range(5, 75, 5)]  # střed věkové skupiny pro ztracené roky, jen do 75 let


def zaokr(x, mist):
    """Půlka nahoru (jako Math.round), ne bankéřsky."""
    k = 10 ** mist
    v = math.floor(x * k + 0.5) / k
    return int(v) if mist <= 0 else v


def cti(jm):
    with open(TADY / "vstup" / jm, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


for z in json.loads((TADY / "vstup.json").read_text("utf-8"))["vyber"]:
    if hashlib.sha256((TADY / z["soubor"]).read_bytes()).hexdigest() != z["sha256"]:
        raise SystemExit(f"{z['soubor']} nesedí s otiskem ve vstup.json. Vstup se změnil: nejdřív ověř proč.")

ZEMRELI = {(int(r["rok"]), r["uzemi"], r["pricina"], r["vek"].strip()): float(r["zemreli"]) for r in cti("umrti.csv")}
OBYV = defaultdict(float)      # (rok k 31. 12., území, pohlaví, index věkové skupiny)
for r in cti("obyvatele.csv"):
    v = int(r["vek"])
    OBYV[int(r["k_31_12"]), r["uzemi"], r["pohlavi"], 0 if v == 0 else 1 if v < 5 else min(v // 5 + 1, 20)] += float(r["obyvatel"])
NAROZENI = {(int(r["rok"]), r["uzemi"]): float(r["zive_narozeni"]) for r in cti("narozeni.csv")}
NADEJE = {(r["zdroj"], r["obdobi"], r["uzemi"], r["pohlavi"]): float(r["nadeje_doziti"]) for r in cti("nadeje.csv")}
UCTY = {(int(r["rok"]), r["uzemi"]): float(r["cisty_disponibilni_duchod_kc_na_obyvatele"]) for r in cti("ucty.csv")}
CHUDOBA = {(int(r["rok"]), r["region_soudrznosti"]): float(r["mira_ohrozeni_prijmovou_chudobou"]) for r in cti("chudoba.csv")}
ROC = {(r["tabulka"], r["uzemi"], r["ukazatel"]): float(r["hodnota"]) for r in cti("rocenka.csv")}


def stred(rok, u, i, pohl="0"):
    """Střední stav: průměr obyvatel na začátku a na konci roku."""
    return (OBYV[rok - 1, u, pohl, i] + OBYV[rok, u, pohl, i]) / 2


def stred_celkem(rok, u, pohl="0"):
    return sum(stred(rok, u, i, pohl) for i in range(21))


def standardizovana(roky, u, pricina, do=21):
    """Přímá standardizace na ESP 2013; do=16 znamená jen lidi do 75 let (váhy přepočtené na součet 1)."""
    s = 0.0
    for i in range(do):
        d = sum(ZEMRELI[y, u, pricina, SKUPINY[i]] for y in roky)
        s += ESP[i] * d / sum(stred(y, u, i) for y in roky)
    return s / sum(ESP[:do]) * 100000


def ztracene_roky(rok, u):
    s = sum(ESP[i] * ZEMRELI[rok, u, "0", SKUPINY[i]] * (75 - STREDY[i]) / stred(rok, u, i) for i in range(16))
    return s / sum(ESP[:16]) * 100000


def kojenci(roky, u):
    return sum(ZEMRELI[y, u, "0", "0"] for y in roky) / sum(NAROZENI[y, u] for y in roky) * 1000


def kolorekt(u):
    m, z = stred_celkem(2024, u, "1"), stred_celkem(2024, u, "2")
    return (ROC["21.115", u, "incidence_c18_c20_muzi_na_100k"] * m + ROC["21.115", u, "incidence_c18_c20_zeny_na_100k"] * z) / (m + z)


def lekari(u):
    return (ROC["27.101", u, "lekari_vcetne_zubnich_uvazky"] - ROC["27.101", u, "zubni_lekari_uvazky"]) / ROC["27.101", u, "obyvatel_31_12"] * 1000


UKAZATELE = {
    # id: (název výpočtu, desetinná místa, funkce území → hodnota, počet případů nebo None)
    "nadeje_doziti_total_kraje": ("naděje dožití při narození, obě pohlaví, 2024, OECD (převzato)", 1, lambda u: NADEJE["oecd", "2024", u, "0"], None),
    "nadeje_doziti_zeny": ("naděje dožití při narození, ženy; kraje 2024–2025, ČR 2025, ČSÚ (převzato)", 1, lambda u: NADEJE["csu", "2025" if u == "CZ" else "2024-2025", u, "2"], None),
    "mortalita_kvn_kraje": ("standardizovaná úmrtnost, I00–I99, 2024", 1, lambda u: standardizovana([2024], u, "I00TI99"), lambda u: ZEMRELI[2024, u, "I00TI99", "Celkem"]),
    "mortalita_onkologicka_kraje": ("standardizovaná úmrtnost, C00–C97, 2024", 1, lambda u: standardizovana([2024], u, "C00TC97"), lambda u: ZEMRELI[2024, u, "C00TC97", "Celkem"]),
    "sebevrazdy_per_100k_kraje": ("standardizovaná úmrtnost, X60–X84 a Y87.0, 2022–2024 dohromady", 1, lambda u: standardizovana([2022, 2023, 2024], u, "X60TX84Y870"), lambda u: sum(ZEMRELI[y, u, "X60TX84Y870", "Celkem"] for y in (2022, 2023, 2024))),
    "predcasna_umrtnost_75_kraje": ("standardizovaná úmrtnost do 75 let, všechny příčiny, 2025", 1, lambda u: standardizovana([2025], u, "0", 16), lambda u: sum(ZEMRELI[2025, u, "0", SKUPINY[i]] for i in range(16))),
    "pyll_potencialne_ztracene_roky_kraje": ("ztracené roky života do 75 let, standardizované, 2025", 0, lambda u: ztracene_roky(2025, u), lambda u: sum(ZEMRELI[2025, u, "0", SKUPINY[i]] for i in range(16))),
    "kojenecka_umrtnost_kraje": ("zemřelí do 1 roku na 1 000 živě narozených, 2023–2025 dohromady", 1, lambda u: kojenci([2023, 2024, 2025], u), lambda u: sum(ZEMRELI[y, u, "0", "0"] for y in (2023, 2024, 2025))),
    "prijem_disponibilni_kraje": ("čistý disponibilní důchod domácností na obyvatele, 2024, ČSÚ (převzato)", 0, lambda u: UCTY[2024, u], None),
    "ohrozeni_chudobou_kraje": ("míra ohrožení příjmovou chudobou regionu soudržnosti, 2025, Eurostat (převzato)", 1, lambda u: CHUDOBA[2025, u[:4]], None),
    "lekari_per_1000": ("lékaři bez zubních, přepočtené úvazky k 31. 12. 2025, na 1 000 obyvatel", 2, lekari, None),
    "stomatologove_per_1000_kraje": ("zubní lékaři, přepočtené úvazky k 31. 12. 2025, na 1 000 obyvatel", 2, lambda u: ROC["27.101", u, "zubni_lekari_uvazky"] / ROC["27.101", u, "obyvatel_31_12"] * 1000, None),
    "hospitalizace_na_100k_kraje": ("případy hospitalizace v nemocnicích akutní péče na 100 000 obyvatel, 2025", 0, lambda u: ROC["27.101", u, "hospitalizace_akutni"] / stred_celkem(2025, u) * 100000, lambda u: ROC["27.101", u, "hospitalizace_akutni"]),
    "incidence_prsu": ("hrubá incidence C50, ženy, 2024, ÚZIS přes ČSÚ (převzato)", 1, lambda u: ROC["21.115", u, "incidence_c50_zeny_na_100k"], None),
    "incidence_kolorektalni_kraje": ("hrubá incidence C18–C20, obě pohlaví, 2024: průměr mužů a žen vážený počtem obyvatel", 1, kolorekt, None),
}


def main():
    ven = {}
    for id_, (popis, mist, fce, n) in UKAZATELE.items():
        ven[id_] = {"vypocet": popis, "cr": zaokr(fce("CZ"), mist), "kraje": {k: zaokr(fce(k), mist) for k, _ in KRAJE}}
        if n:
            ven[id_]["pripadu"] = {k: int(n(k)) for k, _ in [("CZ", ""), *KRAJE]}
    (ROOT / "data" / "kraje-csu.json").write_text(json.dumps({
        "version": "1.0",
        "poznamka": "Krajské ukazatele spočtené skriptem ingest/vypocty/kraje-csu/vypocet.py. Zadání, vstupy, kontrola a protokol jsou v téže složce.",
        "kody_kraju": dict(KRAJE), "ukazatele": ven}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    with open(ROOT / "data" / "kraje-csu.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["ukazatel", "vypocet", "uzemi", "nazev", "hodnota", "pripadu"])
        for id_, x in ven.items():
            for k, jm in [("CZ", "Česko"), *KRAJE]:
                w.writerow([id_, x["vypocet"], k, jm, str(x["cr"] if k == "CZ" else x["kraje"][k]).replace(".", ","), x.get("pripadu", {}).get(k, "")])
    print("spočteno ukazatelů:", len(ven))


if __name__ == "__main__":
    main()
