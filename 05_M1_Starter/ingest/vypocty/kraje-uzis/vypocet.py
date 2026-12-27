#!/usr/bin/env python3
"""Krajské ukazatele z dat ÚZIS — hlavní výpočet.

Zadání: zadani.md   Vstup: vstup/*.csv (vybral vstup.py, otisky ve vstup.json) a obyvatelé ČSÚ z ../kraje-csu/vstup
Výstup: data/kraje-uzis.json, data/kraje-uzis.csv
Druhý, nezávisle napsaný přepočet: kontrola.mjs (Node).

    python3 ingest/vypocty/kraje-uzis/vypocet.py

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
KODY = [k for k, _ in KRAJE]
# Evropská standardní populace 2013 od 15 let: 15–19 … 90–94, 95+
ESP15 = [5500, 6000, 6000, 6500, 7000, 7000, 7000, 7000, 6500, 6000, 5500, 5000, 4000, 2500, 1500, 800, 200]
VEK15 = [f"66{a:03d}{a + 4:03d}" for a in range(15, 95, 5)] + ["66095999"]


def zaokr(x, mist):
    """Půlka nahoru (jako Math.round), ne bankéřsky."""
    k = 10 ** mist
    v = math.floor(x * k + 0.5) / k
    return int(v) if mist <= 0 else v


def cti(cesta):
    with open(cesta, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


for z in json.loads((TADY / "vstup.json").read_text("utf-8"))["vyber"]:
    if hashlib.sha256((TADY / z["soubor"]).read_bytes()).hexdigest() != z["sha256"]:
        raise SystemExit(f"{z['soubor']} nesedí s otiskem ve vstup.json. Vstup se změnil: nejdřív ověř proč.")
V = TADY / "vstup"

OBYV = defaultdict(float)  # (k 31. 12., území, index pětileté skupiny od 15 let, nebo "vse")
for r in cti(TADY.parent / "kraje-csu" / "vstup" / "obyvatele.csv"):
    if r["pohlavi"] == "0":
        rok, vek, n = int(r["k_31_12"]), int(r["vek"]), float(r["obyvatel"])
        OBYV[rok, r["uzemi"], "vse"] += n
        if vek >= 15:
            OBYV[rok, r["uzemi"], min((vek - 15) // 5, 16)] += n


def patri(kod, u):
    """Česko = všechny řádky, tedy i lidé, u kterých ÚZIS kraj nezná. Proto Česko není průměr krajů."""
    return u == "CZ" or kod == u


def stred(rok, u, i):
    return (OBYV[rok - 1, u, i] + OBYV[rok, u, i]) / 2


POKRYTI = cti(V / "pokryti.csv")


def pokryti(co, rok, *vek):
    """Podíl vyšetřených v procentech: součet vyšetřených / součet cílové populace."""
    def f(u):
        a = b = 0.0
        for r in POKRYTI:
            if r["co"] == co and r["rok"] == str(rok) and r["vek"] in vek and patri(r["uzemi"], u):
                a += float(r["vysetreno"])
                b += float(r["populace"])
        return 100 * a / b
    return f


OCK = {(r["co"], r["obdobi"], r["uzemi"]): (float(r["ockovano"]), float(r["populace"])) for r in cti(V / "ockovani.csv")}
DIA = {(int(r["rok"]), r["uzemi"]): float(r["leceni_diabetici"]) for r in cti(V / "diabetes.csv")}
SESTRY = defaultdict(float)
for r in cti(V / "sestry.csv"):
    SESTRY[int(r["rok"]), r["uzemi"]] += float(r["uvazky"])
PSY = defaultdict(float)
for r in cti(V / "psychiatri.csv"):
    PSY[int(r["rok"]), r["uzemi"]] += float(r["uvazky"])
ZZS_DO20 = {(int(r["rok"]), r["uzemi"]): float(r["udalosti"]) for r in cti(V / "zzs.csv") if "do 20 minut" in r["ukazatel"]}
ZZS_VSE = {(int(r["rok"]), r["uzemi"]): float(r["udalosti"]) for r in cti(V / "zzs.csv") if "celkem" in r["ukazatel"]}
ACSC = defaultdict(float)
for r in cti(V / "odvratitelne.csv"):
    ACSC[int(r["rok"]), r["uzemi"], r["vek_kod"]] += float(r["hospitalizace"])
NAV = defaultdict(float)
for r in cti(V / "navstevy.csv"):
    # bez laboratoří a zobrazovacích metod (8xx), nelékařů (9xx) a zubařů (014, 015, 019)
    if r["odbornost"][0] not in "89" and r["odbornost"] not in ("014", "015", "019"):
        NAV[int(r["rok"]), r["uzemi_pacienta"]] += float(r["navstevy"])
CHOL = cti(V / "cholesterol.csv")


def soucet(tab, rok, u):
    return sum(n for (y, k), n in tab.items() if y == rok and patri(k, u))


def acsc(rok):
    """Přímá standardizace na ESP 2013, lidé od 15 let."""
    def f(u):
        s = 0.0
        for i, v in enumerate(VEK15):
            s += ESP15[i] * sum(n for (y, k, w), n in ACSC.items() if y == rok and w == v and patri(k, u)) / stred(rok, u, i)
        return s / sum(ESP15) * 100000
    return f


def cholesterol(u):
    rr = [r for r in CHOL if r["orp"] != "CELKEM" and patri(r["uzemi"], u)]
    return sum(float(r["prumer_mmol_l"]) * float(r["osob_s_hodnotou"]) for r in rr) / sum(float(r["osob_s_hodnotou"]) for r in rr)


V5069 = ("50–54 let", "55–59 let", "60–64 let", "65–69 let")
UKAZATELE = {
    # id: (název výpočtu, desetinná místa, funkce území → hodnota)
    "screening_mamografie_kraje": ("ženy 50–69 let s mamografem / ženy 50–69 let, 2025", 1, pokryti("mamografie", 2025, *V5069)),
    "screening_kolorektalni_kraje": ("vyšetření 50–74 let / obyvatelé 50–74 let, 2025", 1, pokryti("kolorektum", 2025, *V5069, "70–74 let")),
    "prohlidka_prakticky_lekar_kraje": ("lidé 18+ s preventivní prohlídkou / obyvatelé 18+, 2025", 1, pokryti("prohlidka", 2025, "18 let a více")),
    "zachyt_demence_65_80_kraje": ("vyšetření na demenci u praktika / obyvatelé 65–80 let, 2025", 1, None),
    "zachyt_pas_18_mesicu_kraje": ("děti vyšetřené na poruchy autistického spektra / pojištěné děti, 2025", 1, pokryti("autismus", 2025, "vse")),
    "vakcinace_mmr_deti_kraje": ("děti narozené 2023 očkované do 2 let / děti narozené 2023", 1, lambda u: 100 * OCK["mmr_do_2_let", "2023", u][0] / OCK["mmr_do_2_let", "2023", u][1]),
    "vakcinace_chripka_65_kraje": ("očkovaní 65+ v sezoně 2025–2026 / obyvatelé 65+", 1, lambda u: 100 * OCK["chripka_65", "2025", u][0] / OCK["chripka_65", "2025", u][1]),
    "prevalence_diabetu_kraje": ("léčení diabetici / obyvatelé k 31. 12. 2025", 1, lambda u: 100 * DIA[2025, u] / OBYV[2025, u, "vse"]),
    "sestry_per_1000_kraje": ("všeobecné a dětské sestry, úvazky k 31. 12. 2023, na 1 000 obyvatel", 2, lambda u: 1000 * SESTRY[2023, u] / OBYV[2023, u, "vse"]),
    "psychiatri_per_100k_kraje": ("lékaři na psychiatrických pracovištích, úvazky 2025, na 100 000 obyvatel", 1, lambda u: 100000 * soucet(PSY, 2025, u) / OBYV[2025, u, "vse"]),
    "dojezd_zzs_kraje": ("události s dojezdem do 20 minut / události s dojezdovou dobou, 2024", 1, lambda u: 100 * soucet(ZZS_DO20, 2024, u) / soucet(ZZS_VSE, 2024, u)),
    "hospitalizace_acsc_kraje": ("standardizované hospitalizace pro astma, CHOPN, srdeční selhání a diabetes, 15+, 2025", 0, acsc(2025)),
    "ambulantni_kontakty_kraje": ("návštěvy lékařů bez zubařů, laboratoří a zobrazovacích metod / obyvatelé, 2025", 1, lambda u: soucet(NAV, 2025, u) / stred(2025, u, "vse")),
    "cholesterol_prumer_kraje": ("průměr za ORP vážený počtem lidí s výsledkem, 2025", 2, cholesterol),
}
vek_dem = sorted({r["vek"] for r in POKRYTI if r["co"] == "demence"})
UKAZATELE["zachyt_demence_65_80_kraje"] = (*UKAZATELE["zachyt_demence_65_80_kraje"][:2], pokryti("demence", 2025, *vek_dem))


def main():
    ven = {id_: {"vypocet": p, "cr": zaokr(f("CZ"), m), "kraje": {k: zaokr(f(k), m) for k in KODY}} for id_, (p, m, f) in UKAZATELE.items()}
    (ROOT / "data" / "kraje-uzis.json").write_text(json.dumps({
        "version": "1.0",
        "poznamka": "Krajské ukazatele spočtené skriptem ingest/vypocty/kraje-uzis/vypocet.py. Zadání, vstupy, kontrola a protokol jsou v téže složce.",
        "kody_kraju": dict(KRAJE), "ukazatele": ven}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    with open(ROOT / "data" / "kraje-uzis.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["ukazatel", "vypocet", "uzemi", "nazev", "hodnota"])
        for id_, x in ven.items():
            for k, jm in [("CZ", "Česko"), *KRAJE]:
                w.writerow([id_, x["vypocet"], k, jm, str(x["cr"] if k == "CZ" else x["kraje"][k]).replace(".", ",")])
    print("spočteno ukazatelů:", len(ven))


if __name__ == "__main__":
    main()
