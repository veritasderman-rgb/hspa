#!/usr/bin/env python3
"""Zapíše řady z data/ukazatele-leky-organy.json do data/indicators.json a do karet doplní odkaz na skript. Nepočítá."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
D = json.loads((ROOT / "data" / "ukazatele-leky-organy.json").read_text("utf-8"))["ukazatele"]
SKRIPT = "ingest/vypocty/ukazatele-leky-organy/vypocet.py"


def uloz(p, d, konec):
    p.write_text(json.dumps(d, ensure_ascii=False, indent=2) + konec, "utf-8")


def main():
    p = ROOT / "data" / "indicators.json"
    t = p.read_text("utf-8")
    d = json.loads(t)
    for i in d["indicators"]:
        if i["id"] in D:
            x = D[i["id"]]
            rada = [r for r in x["rada"] if x["zobrazit_od"] <= r["rok"] <= x["zobrazit_do"]]
            novy = [{"year": r["rok"], "value": r["hodnota"]} for r in rada]
            if (i["value"], i["year"], [(a["year"], a["value"]) for a in i["trend"]]) != (rada[-1]["hodnota"], rada[-1]["rok"], [(a["year"], a["value"]) for a in novy]):
                print("změna", i["id"], i["value"], i["year"], "→", rada[-1]["hodnota"], rada[-1]["rok"])
                i["value"], i["year"], i["trend"] = rada[-1]["hodnota"], rada[-1]["rok"], novy
            k = ROOT / "indicators" / f"{i['id']}.json"
            kt = k.read_text("utf-8")
            karta = json.loads(kt)
            karta["vypocet"] = {"skript": SKRIPT, "vzorec": x["vypocet"], "vysledky": "data/ukazatele-leky-organy.csv", "protokol": "ingest/vypocty/ukazatele-leky-organy/protokol.md"}
            uloz(k, karta, "\n" if kt.endswith("\n") else "")
    uloz(p, d, "\n" if t.endswith("\n") else "")


if __name__ == "__main__":
    main()
