#!/usr/bin/env python3
"""Znečištění PM2,5 vážené obyvateli a spotřeba opioidů za kraje — hlavní výpočet.

Zadání: zadani.md   Vstup: vstup/*.csv (otisky ve vstup.json) a obyvatelé ČSÚ z ../kraje-csu/vstup
Výstup: data/kraje-ovzdusi-opioidy.json, .csv   Druhý přepočet: kontrola.mjs (Node).
Jen standardní knihovna. Nic nestahuje.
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


def zaokr(x):
    return math.floor(x * 10 + 0.5) / 10


def cti(p):
    with open(p, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


for z in json.loads((TADY / "vstup.json").read_text("utf-8"))["vyber"]:
    if hashlib.sha256((TADY / z["soubor"]).read_bytes()).hexdigest() != z["sha256"]:
        raise SystemExit(f"{z['soubor']} nesedí s otiskem ve vstup.json. Vstup se změnil: nejdřív ověř proč.")

LIDE = defaultdict(float)
for r in cti(TADY.parent / "kraje-csu" / "vstup" / "obyvatele.csv"):
    if r["pohlavi"] == "0":
        LIDE[int(r["k_31_12"]), r["uzemi"]] += float(r["obyvatel"])
PM, OPI = cti(TADY / "vstup" / "pm25.csv"), cti(TADY / "vstup" / "opioidy.csv")


def pm25(u):
    rr = [(float(r["pm25_2021_2025"]), float(r["obyvatel_2021"])) for r in PM if u in ("CZ", r["uzemi"])]
    return sum(a * b for a, b in rr) / sum(b for _, b in rr)


def opioidy(u, rok=2025):
    """Definované denní dávky na 1 000 obyvatel a den; Česko včetně lidí bez uvedeného kraje (CZ099)."""
    ddd = sum(float(r["ddd"]) for r in OPI if int(r["rok"]) == rok and u in ("CZ", r["uzemi"]))
    return ddd / 365 / ((LIDE[rok - 1, u] + LIDE[rok, u]) / 2) * 1000


UKAZATELE = {
    "pm25_expozice": ("průměr PM2,5 za roky 2021–2025 ve čtvercích 1 km vážený počtem obyvatel ze sčítání 2021", pm25),
    "spotreba_opioidu_kraje": ("hrazené léky ATC N02A, definované denní dávky na 1 000 obyvatel a den, 2025", opioidy),
}


def main():
    ven = {i: {"vypocet": p, "cr": zaokr(f("CZ")), "kraje": {k: zaokr(f(k)) for k, _ in KRAJE}} for i, (p, f) in UKAZATELE.items()}
    (ROOT / "data" / "kraje-ovzdusi-opioidy.json").write_text(json.dumps({
        "version": "1.0", "poznamka": "Spočteno skriptem ingest/vypocty/kraje-ovzdusi-opioidy/vypocet.py. Zadání, vstupy, kontrola a protokol jsou v téže složce.",
        "kody_kraju": dict(KRAJE), "ukazatele": ven}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    with open(ROOT / "data" / "kraje-ovzdusi-opioidy.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["ukazatel", "vypocet", "uzemi", "nazev", "hodnota"])
        for i, x in ven.items():
            for k, jm in [("CZ", "Česko"), *KRAJE]:
                w.writerow([i, x["vypocet"], k, jm, str(x["cr"] if k == "CZ" else x["kraje"][k]).replace(".", ",")])
    for i, x in ven.items():
        print(i, x["cr"], x["kraje"])


if __name__ == "__main__":
    main()
