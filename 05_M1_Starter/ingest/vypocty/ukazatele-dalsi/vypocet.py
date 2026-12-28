#!/usr/bin/env python3
"""Devatenáct celostátních ukazatelů z otevřených dat ÚZIS, ČSÚ, OECD, Evropské komise a WHO/UNICEF.

    python3 ingest/vypocty/ukazatele-dalsi/vypocet.py

Čte jen vstup/hodnoty.csv, bez sítě. Když otisk nesedí s vstup.json, skončí.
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
JMENO = "ukazatele-dalsi"
CILOVA_POPULACE_PLICE = 500_000  # odhad vysoce rizikové populace podle Metodiky MZ 2022
z = json.loads((TADY / "vstup.json").read_text("utf-8"))["vyber"][0]
if hashlib.sha256((TADY / z["soubor"]).read_bytes()).hexdigest() != z["sha256"]:
    sys.exit("Otisk vstupu nesedí. Vstup se změnil, spusťte vstup.py.")
V = defaultdict(lambda: defaultdict(dict))  # ukazatel → rok → položka → hodnota
with open(TADY / "vstup" / "hodnoty.csv", encoding="utf-8", newline="") as f:
    for r in csv.DictReader(f):
        V[r["ukazatel"]][int(r["rok"])][r["polozka"]] = Decimal(r["hodnota"])


def zaokr(x, mist):
    v = Decimal(x).quantize(Decimal(1).scaleb(-mist), ROUND_HALF_UP)
    return float(v) if mist else int(v)


def soucet(x, zacatek=""):
    return sum(v for p, v in x.items() if p.startswith(zacatek))


def podil(u, citatel, jmenovatel, krat=100):
    return {y: (a := citatel(x), b := jmenovatel(x), a / b * krat) for y, x in V[u].items() if citatel(x)}


def opis(u, polozka):
    return {y: (x[polozka], 1, x[polozka]) for y, x in V[u].items()}


def segment(x, cislo):
    """Součet úhrad segmentu. Podsegment 1.7.1 je v datech „z toho“ uvnitř 1.7, nesčítá se podruhé."""
    return sum(v for p, v in x.items() if p.split()[1] != "1.7.1" and (not cislo or p.split()[1].split(".")[0] == cislo))


def segmenty(u, cislo):
    return podil(u, lambda x: segment(x, cislo), lambda x: segment(x, ""))


def vyuziti(u):
    """Průměr využití lůžek nemocnic vážený počtem lůžek."""
    out = {}
    for y, x in V[u].items():
        luzka = {p[6:]: v for p, v in x.items() if p.startswith("lůžka")}
        a = sum(v * x["využití " + n] for n, v in luzka.items())
        out[y] = (a, sum(luzka.values()), a / sum(luzka.values()) * 100)
    return out


def plice():
    out, kum = {}, 0
    for y in sorted(V["screening_plicni"]):
        kum += V["screening_plicni"][y]["vstupní LDCT"]
        out[y] = (kum, CILOVA_POPULACE_PLICE, Decimal(kum) / CILOVA_POPULACE_PLICE * 100)
    return out


def predcasne(x):
    return x["do 31. týdne"] + x["32.–36. týden"]


def posledni_ctvrtleti(u):
    return {y: (x[max(x)], 1, x[max(x)]) for y, x in V[u].items()}


UKAZATELE = {
    # id: (výpočet, desetinná místa, řada rok → (čitatel, jmenovatel, hodnota), od kterého roku se zobrazuje)
    "bezpecnost_padu_nemocnice": ("pády / hospitalizovaní pacienti × 1 000, nemocnice akutní péče (kategorie A a B)", 2, podil("bezpecnost_padu_nemocnice", lambda x: soucet(x, "události"), lambda x: soucet(x, "pacienti"), 1000), None),
    "dekubity_hospitalizace": ("pacienti s dekubitem / hospitalizovaní pacienti, všech sedm kategorií zařízení", 2, podil("dekubity_hospitalizace", lambda x: soucet(x, "události"), lambda x: soucet(x, "pacienti")), None),
    "screening_plicni": ("osoby se vstupním LDCT od roku 2022 dohromady / 500 000 osob cílové populace", 1, plice(), None),
    "predcasne_porody_pct": ("porody před dokončeným 37. týdnem / všechny porody", 1, podil("predcasne_porody_pct", predcasne, soucet), None),
    "preziti_ohca_30d": ("sekundárně úspěšné resuscitace / zahájené resuscitace", 1, podil("preziti_ohca_30d", lambda x: x["sekundárně úspěšné"], lambda x: x["zahájené resuscitace"]), 2018),
    "dojezd_zzs": ("události s dojezdem do 20 minut / všechny události s dojezdovou dobou", 2, podil("dojezd_zzs", lambda x: x.get("do 20 minut"), lambda x: x["všechny události"]), 2019),
    "hospicova_pece_luzka": ("přepočet na 100 000 obyvatel převzatý z ÚZIS (SSS-05-02)", 2, {y: (x["lůžka"], 1, x["na 100 000 obyvatel podle ÚZIS"]) for y, x in V["hospicova_pece_luzka"].items()}, 2016),
    "podil_vydaje_ambulantni_pece": ("úhrady segmentu 1 / všechny úhrady sedmi pojišťoven, bez podsegmentu 1.7.1", 1, segmenty("podil_vydaje_ambulantni_pece", "1"), None),
    "podil_vydaje_leky": ("úhrady segmentu 6 / všechny úhrady sedmi pojišťoven, bez podsegmentu 1.7.1", 1, segmenty("podil_vydaje_leky", "6"), None),
    "podil_vydaje_luzkova_pece": ("úhrady segmentu 2 / všechny úhrady sedmi pojišťoven, bez podsegmentu 1.7.1", 1, segmenty("podil_vydaje_luzkova_pece", "2"), None),
    "obloznost_intenzivni_pece_pct": ("využití intenzivních lůžek nemocnic vážené počtem lůžek", 1, vyuziti("obloznost_intenzivni_pece_pct"), None),
    "obloznost_interna_standard_pct": ("využití standardních lůžek vnitřního lékařství vážené počtem lůžek", 1, vyuziti("obloznost_interna_standard_pct"), None),
    "prispevek_na_peci_prijemci": ("převzatý průměrný měsíční počet příjemců, v tisících (ČSÚ, MPSV)", 1, opis("prispevek_na_peci_prijemci", "příjemci v tisících, měsíční průměr"), None),
    "vydaje_dusevni_zdravi_pct": ("výdaje pojištění na kapitolu V MKN-10 / výdaje zdravotních pojišťoven celkem", 1, podil("vydaje_dusevni_zdravi_pct", lambda x: x["kapitola V MKN-10, mld. Kč"], lambda x: x["zdravotní pojišťovny celkem, mld. Kč"]), None),
    "vydaje_prevence_pct": ("převzatá hodnota OECD (HC.6, % běžných výdajů)", 3, opis("vydaje_prevence_pct", "hodnota OECD"), 2018),
    "prezit_karcinom_plic_5let": ("převzatá hodnota OECD (CCLUNTSR, čisté přežití)", 1, opis("prezit_karcinom_plic_5let", "hodnota OECD"), None),
    "vakcinace_hexa_deti": ("převzatý odhad WHO/UNICEF (třetí dávka DTP)", 0, opis("vakcinace_hexa_deti", "odhad WHO/UNICEF"), 2018),
    "ehealth_adoption": ("převzaté skóre Evropské komise (desi_aehr)", 1, opis("ehealth_adoption", "skóre Evropské komise"), None),
    "porodni_asistentky_vykazujici_icz_921": ("poskytovatelé odbornosti 921 s výkonem 06211 v posledním čtvrtletí roku, které je k dispozici", 0, posledni_ctvrtleti("porodni_asistentky_vykazujici_icz_921"), None),
}


# rok 2025 u dojezdů zkresluje podezřelý výkaz Zlínského kraje, na webu proto zůstává rok 2024
ZOBRAZIT_DO = {"dojezd_zzs": 2024}


def main():
    ven = {i: {"vypocet": p, "zobrazit_od": od or min(r), "zobrazit_do": ZOBRAZIT_DO.get(i, max(r)), "rada": [{"rok": y, "citatel": zaokr(a, 1), "jmenovatel": zaokr(b, 0), "hodnota": zaokr(v, m)} for y, (a, b, v) in sorted(r.items())]} for i, (p, m, r, od) in UKAZATELE.items()}
    (ROOT / "data" / f"{JMENO}.json").write_text(json.dumps({"version": "1.0", "poznamka": f"Spočteno skriptem ingest/vypocty/{JMENO}/vypocet.py. Zadání, vstupy, kontrola a protokol jsou v téže složce.", "ukazatele": ven}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    with open(ROOT / "data" / f"{JMENO}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["ukazatel", "vypocet", "rok", "citatel", "jmenovatel", "hodnota"])
        for i, x in ven.items():
            for r in x["rada"]:
                w.writerow([i, x["vypocet"], r["rok"], str(r["citatel"]).replace(".", ","), r["jmenovatel"], str(r["hodnota"]).replace(".", ",")])


if __name__ == "__main__":
    main()
