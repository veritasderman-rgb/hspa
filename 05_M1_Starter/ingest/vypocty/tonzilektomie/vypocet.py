#!/usr/bin/env python3
"""Tonzilektomie na 100 000 obyvatel: česká řada, sousedé a průměry OECD a EU.

    python3 ingest/vypocty/tonzilektomie/vypocet.py

Čte jen vstup/hodnoty.csv, bez sítě. Když otisk nesedí s vstup.json, skončí.
Hodnoty na 100 000 obyvatel se přebírají z OECD, nic se nepřepočítává na obyvatele.
Počítají se jen průměry zemí, pořadí, změny v čase a podíly jednodenní péče.
"""
import csv
import hashlib
import json
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
JMENO = "tonzilektomie"
ROK = 2024
OECD_CLENOVE = set("AUS AUT BEL CAN CHL COL CRI CZE DNK EST FIN FRA DEU GRC HUN ISL IRL ISR ITA JPN KOR LVA LTU LUX MEX NLD NZL NOR POL PRT SVK SVN ESP SWE CHE TUR GBR USA".split())
EU_CLENOVE = set("AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE".split())
SOUSEDE = ["DEU", "AUT", "POL", "SVK"]
JEDNODENNI = ["CZE", "DEU", "AUT", "POL", "DNK"]

z = json.loads((TADY / "vstup.json").read_text("utf-8"))["vyber"][0]
if hashlib.sha256((TADY / z["soubor"]).read_bytes()).hexdigest() != z["sha256"]:
    sys.exit("Otisk vstupu nesedí. Vstup se změnil, spusťte vstup.py.")

OECD, EURO = {}, {}
with open(TADY / "vstup" / "hodnoty.csv", encoding="utf-8", newline="") as f:
    for r in csv.DictReader(f):
        klic = (r["zeme"], r["measure"], r["jednotka"], r["forma_pece"], int(r["rok"]))
        (OECD if r["zdroj"] == "OECD" else EURO)[klic] = (Decimal(r["hodnota"]), r["status"])


def zaokr(x, mist=1):
    return float(Decimal(x).quantize(Decimal(1).scaleb(-mist), ROUND_HALF_UP))


def sazba(zeme, rok):
    return OECD.get((zeme, "PRC", "PRC_10P5PS", "_T", rok), (None,))[0]


def pocet(zeme, rok):
    return OECD.get((zeme, "PRC", "PRC", "_T", rok), (None,))[0]


def prumer(clenove, rok):
    h = {c: sazba(c, rok) for c in sorted(clenove) if sazba(c, rok) is not None}
    serazeno = sorted(h, key=lambda c: -h[c])
    return {
        "rok": rok,
        "zemi": len(h),
        "prumer": zaokr(sum(h.values()) / len(h)),
        "median": zaokr(sorted(h.values())[len(h) // 2] if len(h) % 2 else (sorted(h.values())[len(h) // 2 - 1] + sorted(h.values())[len(h) // 2]) / 2),
        "poradi_cr_od_nejvyssi": serazeno.index("CZE") + 1 if "CZE" in h else None,
        "nejvyssi": {"zeme": serazeno[0], "hodnota": zaokr(h[serazeno[0]])},
        "nejnizsi": {"zeme": serazeno[-1], "hodnota": zaokr(h[serazeno[-1]])},
        "zeme_hodnoty": {c: zaokr(h[c]) for c in serazeno},
    }


def posledni(zeme, do=ROK):
    for rok in range(do, 2009, -1):
        if sazba(zeme, rok) is not None:
            return rok, sazba(zeme, rok)
    return None, None


def main():
    roky = sorted({k[4] for k in OECD if k[0] == "CZE" and k[2] == "PRC_10P5PS" and k[3] == "_T"})
    rada = [{"rok": y, "pocet": int(pocet("CZE", y)), "na_100k": zaokr(sazba("CZE", y)), "status": OECD[("CZE", "PRC", "PRC_10P5PS", "_T", y)][1]} for y in roky]
    zmena = lambda a, b: zaokr((sazba("CZE", b) - sazba("CZE", a)) / sazba("CZE", a) * 100)
    sousede = {}
    for c in SOUSEDE:
        rok, h = posledni(c)
        sousede[c] = {"rok": rok, "na_100k": zaokr(h), "pocet": int(pocet(c, rok)), "cr_jako_procento": zaokr(sazba("CZE", ROK) / h * 100) if rok == ROK else None}
    jednodenni = {}
    for c in JEDNODENNI:
        x = {m: OECD.get((c, "PRC", "PT_PRC", m, ROK), (None,))[0] for m in ("DAY", "HBEDT", "HBOUT")}
        jednodenni[c] = {m: (zaokr(v) if v is not None else None) for m, v in x.items()}
    rady_sousedu = {c: {y: zaokr(sazba(c, y)) for y in (2015, 2019, 2021, 2024) if sazba(c, y) is not None} for c in SOUSEDE}
    den = {}
    for c in sorted(OECD_CLENOVE | EU_CLENOVE):
        v = OECD.get((c, "PRC", "PT_PRC", "DAY", ROK), (None,))[0]
        if v is not None and sazba(c, ROK) is not None:
            den[c] = zaokr(v)
    ven = {
        "version": "1.0",
        "poznamka": f"Spočteno skriptem ingest/vypocty/{JMENO}/vypocet.py z OECD DF_SURG_PROC 1.2 (CM282_284). Zadání, vstupy, kontrola a protokol jsou v téže složce.",
        "vypocet": "hodnota na 100 000 obyvatel převzatá z OECD (PRC_10P5PS, MODE_PROVISION _T); průměry OECD a EU = nevážený průměr členských zemí s údajem za rok",
        "cr_rada": rada,
        "cr_zmena_pct": {"2015_2024": zmena(2015, 2024), "2019_2024": zmena(2019, 2024), "2021_2024": zmena(2021, 2024)},
        "oecd": prumer(OECD_CLENOVE, ROK),
        "eu": prumer(EU_CLENOVE, ROK),
        "oecd_2019": prumer(OECD_CLENOVE, 2019),
        "eu_2019": prumer(EU_CLENOVE, 2019),
        "sousede": sousede,
        "sousede_rady": rady_sousedu,
        "jednodenni_podil_vsech_zemi": {"rok": ROK, "zemi_s_udajem": len(den), "zemi_nad_10_pct": sorted(c for c, v in den.items() if v >= 10), "zemi_s_nulou": sorted(c for c, v in den.items() if v == 0), "hodnoty": den},
        "podil_formy_pece_pct": {"rok": ROK, "zeme": jednodenni, "poznamka": "PT_PRC = podíl výkonů podle formy péče: DAY jednodenní, HBEDT hospitalizace, HBOUT ambulantně v nemocnici"},
    }
    (ROOT / "data" / f"{JMENO}.json").write_text(json.dumps(ven, ensure_ascii=False, indent=1) + "\n", "utf-8")
    with open(ROOT / "data" / f"{JMENO}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["zeme", "rok", "tonzilektomie_pocet", "na_100k_obyvatel"])
        for r in rada:
            w.writerow(["CZE", r["rok"], r["pocet"], str(r["na_100k"]).replace(".", ",")])
        for c, x in sousede.items():
            w.writerow([c, x["rok"], x["pocet"], str(x["na_100k"]).replace(".", ",")])
        w.writerow([f"prumer OECD ({ven['oecd']['zemi']} zemi)", ROK, "", str(ven["oecd"]["prumer"]).replace(".", ",")])
        w.writerow([f"prumer EU ({ven['eu']['zemi']} zemi)", ROK, "", str(ven["eu"]["prumer"]).replace(".", ",")])
    print(json.dumps({k: ven[k] for k in ("cr_zmena_pct", "sousede", "sousede_rady", "jednodenni_podil_vsech_zemi", "podil_formy_pece_pct")}, ensure_ascii=False))
    for k in ("oecd", "eu", "oecd_2019", "eu_2019"):
        print(k, {a: b for a, b in ven[k].items() if a != "zeme_hodnoty"})
    print([(r["rok"], r["pocet"], r["na_100k"], r["status"]) for r in rada])


if __name__ == "__main__":
    main()
