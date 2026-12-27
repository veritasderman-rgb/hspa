#!/usr/bin/env python3
"""Šestnáct celostátních ukazatelů z dat ÚZIS, každý za všechny dostupné roky — hlavní výpočet.

Zadání: zadani.md   Vstup: vstup/*.csv (otisky ve vstup.json)   Výstup: data/ukazatele-uzis.json, .csv
Druhý, nezávisle napsaný přepočet: kontrola.mjs (Node). Jen standardní knihovna, nic nestahuje.
"""
import csv
import hashlib
import json
import math
from collections import defaultdict
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]


def zaokr(x, mist):
    k = 10 ** mist
    v = math.floor(x * k + 0.5 + 1e-9) / k
    return int(v) if mist == 0 else v


def cti(jm):
    with open(TADY / "vstup" / jm, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


for z in json.loads((TADY / "vstup.json").read_text("utf-8"))["vyber"]:
    if hashlib.sha256((TADY / z["soubor"]).read_bytes()).hexdigest() != z["sha256"]:
        raise SystemExit(f"{z['soubor']} nesedí s otiskem ve vstup.json. Vstup se změnil: nejdřív ověř proč.")
LIDE = {(r["stav"], int(r["rok"])): int(r["obyvatel"]) for r in cti("obyvatele.csv")}
with open(TADY.parent / "kraje-csu" / "vstup" / "obyvatele.csv", encoding="utf-8", newline="") as f:
    # Eurostat ještě nemá věkové složení k 1. 1. 2026, ČSÚ ho dává jako stav k 31. 12. 2025
    LIDE["1_1_65plus", 2026] = sum(int(r["obyvatel"]) for r in csv.DictReader(f) if (r["k_31_12"], r["uzemi"], r["pohlavi"]) == ("2025", "CZ", "0") and int(r["vek"]) >= 65)


def po_letech(jm, sloupec, kdyz=lambda r: True, rok="rok"):
    c = defaultdict(float)
    for r in cti(jm):
        if kdyz(r):
            c[int(r[rok])] += float(r[sloupec] or 0)
    return dict(c)


def podil(a, b, krat):
    return {y: (a.get(y, 0), b[y], krat * a.get(y, 0) / b[y]) for y in sorted(b) if b[y]}


def na_obyvatele(a, stav, krat):
    return podil(a, {y: LIDE[stav, y] for y in a if (stav, y) in LIDE}, krat)


def cekani():
    """Prostý průměr čtyř celostátních čtvrtletních průměrů. Součet a počet čtvrtletí místo čitatele a jmenovatele."""
    q = {(int(r["rok"]), r["kvartal"]): float(r["dny_prumer_cr"]) for r in cti("toks.csv")}
    roky = {y for y, _ in q}
    return {y: (sum(v for (a, _), v in q.items() if a == y), 4, sum(v for (a, _), v in q.items() if a == y) / 4) for y in sorted(roky) if sum(a == y for a, _ in q) == 4}


def nezadouci():
    """Počet pacientů je u každé kategorie zařízení u všech druhů událostí stejný, proto se bere jen z řádku medikace."""
    rr = [r for r in cti("nezadouci.csv") if r["NU_kod"] == "R33S01"]
    a, b = defaultdict(float), defaultdict(float)
    for r in rr:
        a[int(r["rok"])] += float(r["NU_absolutni_pocet"] or 0)
        b[int(r["rok"])] += float(r["NU_pocet_pacientu"] or 0)
    return podil(a, b, 1000)


def demence():
    """Jmenovatel: lidé 65+ na konci roku, tedy k 1. 1. roku následujícího."""
    a = po_letech("demence.csv", "leceno")
    return podil(a, {y: LIDE["1_1_65plus", y + 1] for y in a if ("1_1_65plus", y + 1) in LIDE}, 1000)


VAG = lambda r: r["zpusob_porodu"] == "1"
vag = po_letech("porody.csv", "porodu", VAG)
UKAZATELE = {
    # id: (výpočet, desetinná místa, řada rok → (čitatel, jmenovatel, hodnota), poslední rok, který se zobrazuje, nebo None)
    "cdz_pacienti_osetreni": ("součet pacientů všech center", 0, {y: (v, 1, v) for y, v in po_letech("cdz.csv", "pocet_pacientu").items()}, None),
    "cekaci_doba_toks_kolonoskopie": ("průměr čtyř čtvrtletních průměrů, dny", 1, cekani(), None),
    "hospitalizace_pokus_o_sebevrazdu": ("hospitalizace / obyvatelé k 1. 1. × 100 000", 1, na_obyvatele(po_letech("pokusy.csv", "pocet_hospitalizaci"), "1_1", 1e5), None),
    "kapavka_incidence": ("případy A54 / průměrný počet obyvatel × 100 000", 1, na_obyvatele(po_letech("kapavka.csv", "pripadu"), "prumer", 1e5), None),
    "medikacni_pochybeni_hlasena": ("hlášené události R33S01 / hospitalizovaní pacienti zapojených zařízení × 1 000", 2, nezadouci(), None),
    "nefrologicka_pece_pred_dialyzou": ("osoby 50+ s nefrologem v roce před dialýzou / osoby 50+ zahajující dialýzu", 1, podil(po_letech("nefrolog.csv", "pocet_nefro"), po_letech("nefrolog.csv", "pocet_dialyzovanych"), 100), None),
    "poraneni_hraze_3_4_stupen": ("vaginální porody s poraněním III.–IV. stupně / vaginální porody", 2, {y: v for y, v in podil(po_letech("porody.csv", "porodu", lambda r: VAG(r) and r["hraz_III_IV"] == "1"), vag, 100).items() if y >= 2016}, None),
    "epiziotomie_pct": ("vaginální porody s nástřihem hráze / vaginální porody", 2, podil(po_letech("porody.csv", "porodu", lambda r: VAG(r) and r["epiziotomie"] == "1"), vag, 100), 2024),
    "screening_kycli_troji_sito": ("děti se třemi vyšetřeními kyčlí / děti narozené v roce", 1, podil(po_letech("kycle.csv", "pocet_tri_screeningy", rok="rok_narozeni"), po_letech("kycle.csv", "populace", rok="rok_narozeni"), 100), 2024),
    "screening_sluchu_5let": ("vyšetřené děti / děti cílové populace", 1, podil(po_letech("sluch5.csv", "pocet_vysetrenych"), po_letech("sluch5.csv", "populace"), 100), None),
    "screening_sluchu_novorozenci": ("vyšetření novorozenci / živě narození", 1, podil(po_letech("sluch-novorozenci.csv", "pocet_vysetrenych"), po_letech("sluch-novorozenci.csv", "populace"), 100), None),
    "demence_prevalence_lecena": ("léčení s demencí včetně Alzheimerovy nemoci / obyvatelé 65+ na konci roku × 1 000", 1, demence(), None),
    "incidence_kolorektalni": ("nová onemocnění C18–C20 / průměrný počet obyvatel × 100 000", 1, na_obyvatele(po_letech("kolorektum.csv", "pripadu"), "prumer", 1e5), None),
    "vakcinace_chripka_65": ("očkovaní 65+ / obyvatelé 65+, rok = konec sezony", 1, podil({int(r["sezona"][-4:]): float(r["ockovano"]) for r in cti("chripka.csv")}, {int(r["sezona"][-4:]): float(r["populace_65"]) for r in cti("chripka.csv")}, 100), None),
    "zachyt_demence_65_80": ("vyšetření na demenci / obyvatelé 65–80 let", 1, podil(po_letech("zachyt-demence.csv", "pocet_vysetrenych"), po_letech("zachyt-demence.csv", "populace"), 100), None),
    "zachyt_pas_18_mesicu": ("vyšetřené děti / dvouletí pojištěnci", 1, podil(po_letech("zachyt-autismus.csv", "pocet_vysetrenych"), po_letech("zachyt-autismus.csv", "pocet_pojistencu"), 100), None),
}


def main():
    # Čekací doba vychází přesně na půlku desetiny (84,25). Web i články ji uvádějí jako 84,2, proto se u ní půlka zaokrouhluje na sudou číslici.
    ven = {}
    for i, (popis, mist, rada, strop) in UKAZATELE.items():
        ven[i] = {"vypocet": popis, "zobrazit_do": strop or max(rada), "rada": [{"rok": y, "citatel": zaokr(a, 0), "jmenovatel": zaokr(b, 0), "hodnota": round(v, mist) if i == "cekaci_doba_toks_kolonoskopie" else zaokr(v, mist)} for y, (a, b, v) in sorted(rada.items())]}
    (ROOT / "data" / "ukazatele-uzis.json").write_text(json.dumps({"version": "1.0", "poznamka": "Spočteno skriptem ingest/vypocty/ukazatele-uzis/vypocet.py. Zadání, vstupy, kontrola a protokol jsou v téže složce.", "ukazatele": ven}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    with open(ROOT / "data" / "ukazatele-uzis.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["ukazatel", "vypocet", "rok", "citatel", "jmenovatel", "hodnota"])
        for i, x in ven.items():
            for r in x["rada"]:
                w.writerow([i, x["vypocet"], r["rok"], r["citatel"], r["jmenovatel"], str(r["hodnota"]).replace(".", ",")])


if __name__ == "__main__":
    main()
