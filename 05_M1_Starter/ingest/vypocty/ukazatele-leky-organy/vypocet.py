#!/usr/bin/env python3
"""Spočítá osm celostátních ukazatelů (léky, recepty, tuberkulóza, transplantace) a složení dvou lékových skupin.

    python3 ingest/vypocty/ukazatele-leky-organy/vypocet.py

Čte jen vstup/ v této složce, bez sítě. Když otisk vstupu nesedí s vstup.json, skončí.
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
JMENO = "ukazatele-leky-organy"
for z in json.loads((TADY / "vstup.json").read_text("utf-8"))["vyber"]:
    if hashlib.sha256((TADY / z["soubor"]).read_bytes()).hexdigest() != z["sha256"]:
        sys.exit(f"Otisk nesedí: {z['soubor']}. Vstup se změnil, spusťte vstup.py.")


def cti(jm):
    with open(TADY / "vstup" / jm, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def zaokr(x, mist):
    v = Decimal(x).quantize(Decimal(1).scaleb(-mist), ROUND_HALF_UP)
    return float(v) if mist else int(v)


LIDE = {(r["stav"], int(r["rok"])): Decimal(r["obyvatel"]) for r in cti("obyvatele.csv")}
LEKY = cti("leky.csv")
# U části kódů v některých letech počet denních dávek na balení chybí. Jen u nich se bere z jiného hlášení stejného kódu SÚKL.
DDD = {r["kod_sukl"]: Decimal(r["ddd_na_baleni"]) for r in LEKY if r["ddd_na_baleni"]}
BEZ_DDD = sorted({r["kod_sukl"] for r in LEKY} - set(DDD))


def dny(rok):
    return 366 if rok % 4 == 0 else 365


def objem(predpona):
    """Denní dávky dodané do lékáren. Vratky (pohyb V) mají ve zdroji záporné znaménko, proto se jen sčítá."""
    s = defaultdict(Decimal)
    for r in LEKY:
        if r["atc7"].startswith(predpona):
            assert (r["pohyb"] == "V") == (r["znamenko"] == "zaporne"), r
            s[int(r["rok"])] += Decimal(r["baleni"]) * (Decimal(r["ddd_na_baleni"]) if r["ddd_na_baleni"] else DDD.get(r["kod_sukl"], 0))
    return s


def spotreba(predpona):
    return {y: (v, LIDE["prumer", y], v / LIDE["prumer", y] / dny(y) * 1000) for y, v in objem(predpona).items()}


def recepty():
    s = defaultdict(Decimal)
    for r in cti("recepty.csv"):
        s[r["druh"], int(r["rok"])] += Decimal(r["baleni"])
    return {y: (s["predpis", y] - s["vydej", y], v, (1 - s["vydej", y] / v) * 100) for (d, y), v in s.items() if d == "predpis"}


def organy(radek):
    return {int(r["rok"]): (Decimal(r["pocet"]), LIDE["1_1", int(r["rok"])], Decimal(r["pocet"]) / LIDE["1_1", int(r["rok"])] * 10**6) for r in cti("organy.csv") if r["radek"] == radek}


TB = {int(r["year"]): (Decimal(r["newrel_succ"]), Decimal(r["newrel_coh"]), Decimal(r["newrel_succ"]) / Decimal(r["newrel_coh"]) * 100) for r in cti("tuberkuloza.csv")}
LEK = "denní dávky dodané do lékáren po odečtení vratek / průměrný počet obyvatel / dny roku × 1 000, skupina "
UKAZATELE = {
    # id: (výpočet, desetinná místa, řada rok → (čitatel, jmenovatel, hodnota), od kterého roku se zobrazuje)
    "spotreba_antidiabetik": (LEK + "A10", 1, spotreba("A10"), None),
    "pouzivani_antidepresiv": (LEK + "N06A", 1, spotreba("N06A"), None),
    "spotreba_opioidu": (LEK + "N02A", 1, spotreba("N02A"), None),
    "nevydana_baleni_leku_pct": ("(předepsaná − vydaná balení) / předepsaná balení", 1, recepty(), None),
    "tbc_uspesnost_lecby": ("úspěšně léčení / noví a recidivující pacienti kohorty", 1, TB, 2016),
    "transplantace_per_milion": ("transplantované orgány / obyvatelé k 1. 1. × 1 000 000", 0, organy("Transplantace orgánů"), None),
    "zemreli_darci_organu_pmp": ("zemřelí dárci orgánů / obyvatelé k 1. 1. × 1 000 000", 1, organy("Zemřelí dárci orgánů - celkem"), None),
    "zijici_darci_ledvin_pmp": ("transplantace ledvin od žijících dárců / obyvatelé k 1. 1. × 1 000 000", 1, organy("transplantace ledvin od žijících dárců"), None),
}
SLOZENI = {
    "A10": {"metformin": ["A10BA"], "sulfonylurea": ["A10BB"], "glifloziny": ["A10BK"], "glp1": ["A10BJ"], "glifloziny_a_glp1": ["A10BK", "A10BJ"], "metformin_a_sulfonylurea": ["A10BA", "A10BB"], "gliptiny": ["A10BH"], "fixni_kombinace": ["A10BD"], "inzuliny": ["A10A"], "glitazony": ["A10BG"], "semaglutid": ["A10BJ06"]},
    "C10": {"statiny": ["C10AA"], "rosuvastatin": ["C10AA07"], "atorvastatin": ["C10AA05"], "simvastatin": ["C10AA01"], "fixni_kombinace": ["C10B"], "fenofibrat": ["C10AB05"], "ezetimib": ["C10AX09"], "pcsk9_a_inklisiran": ["C10AX13", "C10AX14", "C10AX16"]},
}


def slozeni():
    out = {}
    for sk, casti in SLOZENI.items():
        c = objem(sk)
        out[sk] = {"ddd": {y: zaokr(v, 0) for y, v in c.items()}, "ddd_na_1000_obyvatel_a_den": {y: zaokr(x[2], 1) for y, x in spotreba(sk).items()},
                   "podil_pct": {n: {y: zaokr(sum(objem(a)[y] for a in kody) / c[y] * 100, 1) for y in c} for n, kody in casti.items()}}
    leceni = defaultdict(int)
    for r in cti("leceni-diabetici.csv"):
        leceni[int(r["rok"])] += int(r["leceni"])
    a = objem("A10")
    out["A10"]["leceni_pacienti"] = {y: leceni[y] for y in a}
    out["A10"]["ddd_na_leceneho_a_den"] = {y: zaokr(a[y] / leceni[y] / dny(y), 2) for y in a}
    p, k = min(a), max(a)
    out["A10"]["rust_pct"] = {"objem": zaokr((a[k] / a[p] - 1) * 100, 1), "leceni": zaokr((Decimal(leceni[k]) / leceni[p] - 1) * 100, 1), "na_leceneho": zaokr((a[k] / a[p] * leceni[p] / leceni[k] * dny(p) / dny(k) - 1) * 100, 1), "na_obyvatele": zaokr((spotreba("A10")[k][2] / spotreba("A10")[p][2] - 1) * 100, 1)}
    return out


def main():
    ven = {i: {"vypocet": p, "zobrazit_od": od or min(rada), "zobrazit_do": max(rada), "rada": [{"rok": y, "citatel": zaokr(a, 0), "jmenovatel": zaokr(b, 0), "hodnota": zaokr(v, m)} for y, (a, b, v) in sorted(rada.items())]} for i, (p, m, rada, od) in UKAZATELE.items()}
    (ROOT / "data" / f"{JMENO}.json").write_text(json.dumps({"version": "1.0", "poznamka": f"Spočteno skriptem ingest/vypocty/{JMENO}/vypocet.py. Zadání, vstupy, kontrola a protokol jsou v téže složce.", "ukazatele": ven, "slozeni": slozeni(), "kody_bez_denni_davky": BEZ_DDD}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    with open(ROOT / "data" / f"{JMENO}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["ukazatel", "vypocet", "rok", "citatel", "jmenovatel", "hodnota"])
        for i, x in ven.items():
            for r in x["rada"]:
                w.writerow([i, x["vypocet"], r["rok"], r["citatel"], r["jmenovatel"], str(r["hodnota"]).replace(".", ",")])


if __name__ == "__main__":
    main()
