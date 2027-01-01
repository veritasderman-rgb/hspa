#!/usr/bin/env python3
"""Odvozená čísla v článcích: procentní změny, násobky, podíly, součiny a počty dní.

    python3 ingest/vypocty/clanky/vypocet.py

Čte vstup/*.json a data/indicators.json, bez sítě. Hodnotu s `indikator` + `rok` ověří
proti trendu indikátoru; při nesouladu skončí. Zapíše vysledky.json.
"""
import json
import sys
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]

INDIKATORY = {i["id"]: i for i in json.loads((ROOT / "data" / "indicators.json").read_text("utf-8"))["indicators"]}
chyby = []


def hodnota(vstup, popis):
    h = Decimal(str(vstup["hodnota"]))
    if "indikator" in vstup:
        ind = INDIKATORY.get(vstup["indikator"])
        if ind is None:
            chyby.append(f"{popis}: indikátor {vstup['indikator']} v data/indicators.json není")
            return h
        body = {t["year"]: t["value"] for t in ind.get("trend", [])}
        if ind.get("year") is not None:
            body.setdefault(ind["year"], ind.get("value"))
        if body.get(vstup["rok"]) is None or Decimal(str(body[vstup["rok"]])) != h:
            chyby.append(f"{popis}: {vstup['indikator']} {vstup['rok']} = {body.get(vstup['rok'])}, vstup říká {h}")
    return h


def zaokr(x, mist):
    return Decimal(x).quantize(Decimal(1).scaleb(-mist), ROUND_HALF_UP)


def spocitej(v, popis):
    t = v["typ"]
    if t == "zmena_pct":
        a, b = hodnota(v["a"], popis), hodnota(v["b"], popis)
        return (b - a) / a * 100
    if t == "nasobek":
        a, b = hodnota(v["a"], popis), hodnota(v["b"], popis)
        return b / a
    if t == "podil_pct":
        return hodnota(v["cast"], popis) / hodnota(v["celek"], popis) * 100
    if t == "soucet":
        return sum((hodnota(c, popis) for c in v["scitance"]), Decimal(0))
    if t == "soucin":
        x = Decimal(1)
        for c in v["cinitele"]:
            x *= hodnota(c, popis)
        return x
    if t == "dny":
        return Decimal((date.fromisoformat(v["do"]["datum"]) - date.fromisoformat(v["od"]["datum"])).days)
    raise ValueError(f"{popis}: neznámý typ {t}")


def main():
    vysledky = {}
    for soubor in sorted((TADY / "vstup").glob("*.json")):
        d = json.loads(soubor.read_text("utf-8"))
        clanek = {}
        for v in d["vypocty"]:
            popis = f"{soubor.stem}/{v['id']}"
            x = zaokr(spocitej(v, popis), v["mist"])
            clanek[v["id"]] = {"hodnota": float(x), "text": str(x).replace(".", ","), "v_textu": v.get("v_textu")}
        vysledky[soubor.stem] = {"html": d["html"], "vysledky": clanek}
    if chyby:
        sys.exit("Vstup nesedí:\n" + "\n".join(chyby))
    (TADY / "vysledky.json").write_text(json.dumps(vysledky, ensure_ascii=False, indent=2) + "\n", "utf-8")
    for slug, c in vysledky.items():
        for k, r in c["vysledky"].items():
            print(f"{slug} · {k}: {r['text']}  (v textu: {r['v_textu']})")


if __name__ == "__main__":
    main()
