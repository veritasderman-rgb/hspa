#!/usr/bin/env python3
"""Zapíše data/kraje-ovzdusi-opioidy.json do data/regions.json. Čísla jen přebírá, nepočítá."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
D = json.loads((ROOT / "data" / "kraje-ovzdusi-opioidy.json").read_text("utf-8"))
SKRIPT = "výpočet HSPA Monitor, ingest/vypocty/kraje-ovzdusi-opioidy"
SADY = {
    "pm25_expozice": ("pm25_expozice", "Prachové částice PM2,5 v místě bydliště (průměr 2021–2025)", "µg/m³", "lower_is_better",
        "Pětiletý průměr z map ČHMÚ v síti 1 km. Každý čtverec má váhu podle počtu lidí, kteří v něm při sčítání 2021 bydleli. Celostátní ukazatel je hodnota EEA za jediný rok, proto se s mapou přímo nesrovnává. Limit EU platný od roku 2030 je 10 µg/m³, doporučení WHO 5 µg/m³.",
        (f"ČHMÚ, pětileté průměry 2021–2025, a Eurostat, sčítání 2021 v síti 1 km; {SKRIPT}", "https://opendata.chmi.cz/air_quality/products/5year_avg/")),
    "spotreba_opioidu_kraje": ("spotreba_opioidu", "Spotřeba opioidních léků proti bolesti (hrazené léky)", "DDD/1000/den", "context_dependent",
        "Léky skupiny N02A hrazené pojišťovnou podle kraje bydliště, bez přepočtu na věk. Skoro dvě třetiny dávek jsou kombinované přípravky, typicky tramadol s paracetamolem. Chybí léky, které si pacient zaplatil sám, a léky, které nemocnice hradí z paušálu. Celostátní ukazatel počítá všechny dodávky do lékáren, proto je vyšší. Vyšší číslo samo neznamená ani nadužívání, ani lepší léčbu bolesti.",
        (f"ÚZIS ČR (NZIP), hrazené léčivé přípravky podle ATC a okresu bydliště (NR-04-03); {SKRIPT}", "https://www.nzip.cz/data/1746")),
}
# Mapa dárců stála na odhadech, které odporují údajům KST. KST zveřejňuje dárce jen podle transplantačních center.
SMAZAT = {"darci_organu_per_milion_kraje"}


def main():
    cesta = ROOT / "data" / "regions.json"
    reg = json.loads(cesta.read_text("utf-8"))
    reg["datasets"] = [d for d in reg["datasets"] if d["id"] not in SMAZAT]
    for i, d in enumerate(reg["datasets"]):
        if d["id"] in SADY:
            ind, nazev, jedn, smer, pozn, (zdroj, url) = SADY[d["id"]]
            x = D["ukazatele"][d["id"]]
            reg["datasets"][i] = {"id": d["id"], "indicator_id": ind, "name": nazev, "unit": jedn, "year": 2025, "country_avg": x["cr"], "direction": smer,
                                  "regions": [{"code": k, "name": D["kody_kraju"][k], "value": v} for k, v in x["kraje"].items()], "note": pozn, "source": {"name": zdroj, "url": url}}
    cesta.write_text(json.dumps(reg, ensure_ascii=False, indent=2) + "\n", "utf-8")


if __name__ == "__main__":
    main()
