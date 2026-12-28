#!/usr/bin/env python3
"""Ukazatele převzaté z publikací: z ověřených citátů spočítá hodnoty a řady. Bez sítě.

    python3 ingest/vypocty/ukazatele-opsane/vypocet.py

Výraz smí použít jen čísla, která jsou v citátu, čísla 2, 100, 1 000 a vyšší násobky deseti pro přepočet a OBYVATELE
(průměrný počet obyvatel roku z Eurostatu). Jinak skript skončí chybou.
"""
import ast
import csv
import hashlib
import json
import operator
import re
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
JMENO = "ukazatele-opsane"
z = json.loads((TADY / "vstup.json").read_text("utf-8"))["vyber"][0]
if hashlib.sha256((TADY / z["soubor"]).read_bytes()).hexdigest() != z["sha256"]:
    sys.exit("Otisk opisů nesedí. Opisy se změnily, spusťte vstup.py.")
D = json.loads((TADY / "vstup" / "opisy.json").read_text("utf-8"))
MIST = {"centra_dusevniho_zdravi_per_100k": 2, "kazivost_chrupu_12let": 2, "prevalence_dusevni_poruchy_dospeli": 2, "invalidni_duchody_dusevni": 0, "uhrada_zp_per_pojistenec": 0, "podfinancovani_oblastni_interna_cm": 0, "doplatky_leky_na_obyvatele": 0, "darcovstvi_krve_plazma_per_1000": 0, "kyberneticke_incidenty_zdravotnictvi": 0, "osetrovaci_dny_na_uvazek_sestry": 0, "cekaci_doba_kycel": 1}
# ECDC u Česka za rok 2024 upozorňuje na změnu sběru dat, web proto drží rok 2023 (viz clanek-spotreba-antibiotik.html)
ZOBRAZIT = {"spotreba_antibiotik": (2023, 2023)}
SLOVY = {"3": " tři"}
OP = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}


def v_citatu(cislo, citat):
    if SLOVY.get(cislo, "\0") in citat:
        return True
    cela, _, des = cislo.partition(".")
    s_mezerou = f"{int(cela):,}".replace(",", r"[ \u00a0,]?")
    vzor = rf"(?<!\d)(?<!\d[,.]){s_mezerou}" + (rf"[.,]{des}" if des else "") + r"(?!\d|[.,]\d)"
    return re.search(vzor, citat) or (not des and re.search(rf"(?<!\d){s_mezerou}(?!\d)", citat))


def spocti(r):
    def uzel(n):
        if isinstance(n, ast.BinOp):
            return OP[type(n.op)](uzel(n.left), uzel(n.right))
        if isinstance(n, ast.Name) and n.id == "OBYVATELE":
            return Decimal(D["obyvatele"][str(r["rok"])])
        zapis = ast.get_source_segment(r["vzorec"], n)
        if not v_citatu(zapis, r["citat"]) and zapis not in ("2", "100", "1000", "100000", "1000000"):
            sys.exit(f"{r['ukazatel']} {r['rok']}: číslo {zapis} v citátu není")
        return Decimal(zapis)

    return uzel(ast.parse(r["vzorec"], mode="eval").body)


def main():
    ven = {}
    for r in sorted(D["opisy"], key=lambda r: (r["ukazatel"], r["rok"])):
        m, zd = MIST.get(r["ukazatel"], 1), D["zdroje"][r["zdroj"]]
        h = spocti(r).quantize(Decimal(1).scaleb(-m), ROUND_HALF_UP)
        x = ven.setdefault(r["ukazatel"], {"vypocet": "převzato z publikace, citát ověřen", "zobrazit_od": 0, "zobrazit_do": 0, "rada": []})
        if any(c in r["vzorec"] for c in "+-*/"):
            x["vypocet"] = "dopočet z čísel v citátu"
        x["rada"].append({"rok": r["rok"], "vzorec": r["vzorec"], "hodnota": float(h) if m else int(h), "zdroj": zd["nazev"], "url": zd["url"], "overeni": zd["zpusob"]} | ({"poznamka": r["poznamka"]} if "poznamka" in r else {}))
    for i, x in ven.items():
        x["zobrazit_od"], x["zobrazit_do"] = ZOBRAZIT.get(i, (x["rada"][0]["rok"], x["rada"][-1]["rok"]))
    (ROOT / "data" / f"{JMENO}.json").write_text(json.dumps({"version": "1.0", "poznamka": f"Hodnoty převzaté z publikací. Citáty, zdroje a kontrola: ingest/vypocty/{JMENO}/.", "ukazatele": ven, "cekaji_na_overeni": D["cekaji"]}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    with open(ROOT / "data" / f"{JMENO}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["ukazatel", "rok", "hodnota", "vzorec", "zdroj", "url", "overeni"])
        for i, x in ven.items():
            for r in x["rada"]:
                w.writerow([i, r["rok"], str(r["hodnota"]).replace(".", ","), r["vzorec"], r["zdroj"], r["url"], r["overeni"]])


if __name__ == "__main__":
    main()
