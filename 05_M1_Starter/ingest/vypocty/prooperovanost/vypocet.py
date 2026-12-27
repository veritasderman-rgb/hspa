#!/usr/bin/env python3
"""Prooperovanost u rakoviny slinivky (C25) a plic (C34) — hlavní výpočet.

Zadání: zadani.md   Vstup: vstup.json (adresa, otisk SHA-256, počet řádků)
Výstup: data/prooperovanost.json, data/prooperovanost.csv
Druhý, nezávisle napsaný přepočet: kontrola.mjs (Node). Musí sedět na každé číslo.

    python3 ingest/vypocty/prooperovanost/vypocet.py            stáhne vstup a spočítá
    python3 ingest/vypocty/prooperovanost/vypocet.py --cache    jen přepočet

Jen standardní knihovna, aby výpočet pustil kdokoli bez instalace balíčků.
"""
import csv
import hashlib
import json
import math
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
CACHE = ROOT / "ingest" / "cache" / "onconet"
VSTUP = json.loads((TADY / "vstup.json").read_text("utf-8"))

DIAGNOZY = {
    "c25": {
        "nazev": "Rakovina slinivky (C25)",
        # 51321 levostranná pankreatektomie, 51323 Whippleova operace, 51327 totální pankreatoduodenektomie.
        # Kód 51329 (lokální excize) se nepočítá: patří pod něj i nekrektomie při zánětu.
        "kody": ["51321", "51323", "51327"],
        "drg": [],
    },
    "c34": {
        "nazev": "Rakovina plic (C34)",
        # pneumonektomie, lobektomie, segmentální a klínovitá resekce, otevřeně i torakoskopicky
        "kody": ["57247", "57249", "57251", "90870", "90842"],
        # Robotická resekce (kód 57269) ve výčtu sady chybí. Hospitalizace je ale zařazená
        # do DRG báze 04-I02 (anatomická) nebo 04-I03 (extraanatomická resekce plic).
        "drg": ["04-I02", "04-I03"],
    },
}
KRAJE = [("CZ010", "Praha"), ("CZ020", "Středočeský"), ("CZ031", "Jihočeský"), ("CZ032", "Plzeňský"),
         ("CZ041", "Karlovarský"), ("CZ042", "Ústecký"), ("CZ051", "Liberecký"), ("CZ052", "Královéhradecký"),
         ("CZ053", "Pardubický"), ("CZ063", "Vysočina"), ("CZ064", "Jihomoravský"), ("CZ071", "Olomoucký"),
         ("CZ072", "Zlínský"), ("CZ080", "Moravskoslezský")]
VEK = {"102": "18–29", "103": "30–39", "104": "40–49", "105": "50–59", "106": "60–69", "107": "70–79", "108": "80–89", "109": "90 a více"}
PRIDRUZENE = ["dcci_infarkt_myokardu", "dcci_srdecni_selhani", "dcci_onemocneni_perifernich_cev", "dcci_cevni_nemoci_mozku",
              "dcci_demence", "dcci_chronicke_plicni_onemocneni", "dcci_diabetes_s_chronickymi_komplikacemi",
              "dcci_onemocneni_ledvin", "dcci_stredne_zavazne_nebo_vazne_onemocneni_jater"]
MIN_N = 10


def zaokr(x):
    """Jedno desetinné místo, půlka nahoru (jako Math.round), ne bankéřsky."""
    return math.floor(x * 10 + 0.5) / 10


def cislo(v):
    return None if v in ("", "NA") else float(v)


def nacti(dg):
    d = DIAGNOZY[dg]
    with open(CACHE / f"otevrena-data-{dg}.csv", encoding="utf-8-sig", newline="") as f:
        hlava = f.readline()
        f.seek(0)
        for r in csv.DictReader(f, delimiter=";" if ";" in hlava else ","):
            dny = [cislo(r[f"time_datum_dg_to_zahajeni_pl_lecba_{i}"]) for i in range(1, 21) if r[f"pl_kod_lecby_{i}"].strip() in d["kody"]]
            podle_kodu = bool(dny)
            podle_drg = any(r[p][:6] in d["drg"] for p in ("pl_hp_drg_prvni", "pl_hp_drg_posledni"))
            yield {
                "rok": int(r["rok_dg"]), "stadium": r["stadium"], "kraj": r["kraj_kod"], "vek": r["vekova_kategorie_10let_dg"],
                "typ": r["klasifikace_zn_plic_who2015_kod"], "morf": r["morfologie_kod"],
                "res": podle_kodu or podle_drg, "res_kod": podle_kodu,
                "den": max((x for x in dny if x is not None), default=None),
                "mdt": r["je_mdt"] == "1",
                "lecba": any(r[k] == "1" for k in ("je_pl_radio", "je_pl_chemo", "je_pl_target")),
                "pridruzene": sum(r[k] == "1" for k in PRIDRUZENE),
                "umrti": cislo(r["time_datum_dg_to_umrti"]) if r["umrti"] == "1" else None,
            }


def podil(radky, f):
    """Počet, podíl v % a Wilsonův 95% interval. Skupiny pod 10 lidí se nezveřejňují."""
    n = len(radky)
    if n < MIN_N:
        return None
    k = sum(1 for r in radky if f(r))
    z, p = 1.96, k / n
    stred, sirka, jm = p + z * z / (2 * n), z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)), 1 + z * z / n
    return {"nemocnych": n, "pocet": k, "podil": zaokr(100 * p), "od": zaokr(100 * (stred - sirka) / jm), "do": zaokr(100 * (stred + sirka) / jm)}


def rozdel(radky, klic):
    out = defaultdict(list)
    for r in radky:
        out[klic(r)].append(r)
    return dict(sorted(out.items()))


def kraje(radky, f):
    """Podíl po krajích, hrubý i nepřímo standardizovaný na věk a stadium (Byarův interval)."""
    vrstva = lambda r: (r["vek"], r["stadium"])
    sazba = {k: sum(map(f, v)) / len(v) for k, v in rozdel(radky, vrstva).items()}
    celkem = sum(map(f, radky)) / len(radky)
    sk, out = rozdel(radky, lambda r: r["kraj"]), []
    for kod, nazev in KRAJE:
        v = sk.get(kod, [])
        o, e = sum(map(f, v)), sum(sazba[vrstva(r)] for r in v)
        lo = o * (1 - 1 / (9 * o) - 1.96 / (3 * math.sqrt(o))) ** 3 / e if o else 0
        hi = (o + 1) * (1 - 1 / (9 * (o + 1)) + 1.96 / (3 * math.sqrt(o + 1))) ** 3 / e
        out.append({"kod": kod, "kraj": nazev, **podil(v, f), "ocekavano": zaokr(e), "standardizovany": zaokr(100 * o / e * celkem),
                    "std_od": zaokr(100 * lo * celkem), "std_do": min(100, zaokr(100 * hi * celkem))})
    return out


def spocitej(radky, dg):
    res, mdt = (lambda r: r["res"]), (lambda r: r["mdt"])
    casne = lambda r: r["stadium"] in "12"
    i_iii = lambda r: r["stadium"] in "123"
    bez = lambda r: not r["res"] and not r["lecba"]
    obd = [r for r in radky if 2021 <= r["rok"] <= 2024]
    obd_casne = [r for r in obd if casne(r)]
    po_vek = lambda v, f: [{"vek": VEK[k], **p} for k, x in rozdel(v, lambda r: r["vek"]).items() if (p := podil(x, f))]
    roky = rozdel(radky, lambda r: r["rok"])
    out = {
        "nazev": DIAGNOZY[dg]["nazev"], "kody": DIAGNOZY[dg]["kody"], "drg": DIAGNOZY[dg]["drg"],
        "roky": [{"rok": y, "vsichni": podil(v, res), "stadia_1_2": podil([r for r in v if casne(r)], res),
                  "stadium_4_podil": zaokr(100 * sum(r["stadium"] == "4" for r in v) / len(v)), "tym": podil(v, mdt)} for y, v in roky.items()],
        "obdobi": "2021–2024",
        "celkem": podil(obd, res),
        "stadia": [{"stadium": k, **podil(v, res)} for k, v in rozdel(obd, lambda r: r["stadium"]).items()],
        "casna_bez_lecby": podil(obd_casne, bez),
        "kraje_resekce": kraje([r for r in obd if i_iii(r)], res),
        "kraje_tym": kraje([r for r in obd if i_iii(r) and r["rok"] >= 2023], mdt),
        "vek_resekce": po_vek(obd_casne, res),
        "vek_resekce_bez_pridruzenych": po_vek([r for r in obd_casne if not r["pridruzene"]], res),
        "vek_bez_lecby": po_vek(obd_casne, bez),
        "vek_tym": po_vek(obd_casne, mdt),
    }
    # Pár záznamů má operaci zapsanou až po úmrtí (chyba propojení registrů), ty se vynechají.
    oper = [r for r in radky if r["den"] is not None and 2021 <= r["rok"] <= 2023 and not (r["umrti"] is not None and r["umrti"] < r["den"])]
    zemrel = lambda r: r["umrti"] is not None and r["umrti"] - r["den"] <= 90
    out["umrti_90_dni"] = {"obdobi": "2021–2023", "celkem": podil(oper, zemrel), "vek": po_vek(oper, zemrel)}
    posl = [(y, v) for y, v in roky.items() if y >= 2019]
    if dg == "c34":
        out["nemalobunecne"] = [{"rok": y, "bez_malobunecneho": podil([r for r in v if r["typ"] != "4"], res),
                                 "jen_urceny_typ": podil([r for r in v if r["typ"] in ("1", "2", "3", "5")], res)} for y, v in posl]
        out["jen_podle_kodu"] = [{"rok": y, **podil(v, lambda r: r["res_kod"])} for y, v in posl]
    else:
        out["bez_neuroendokrinnich"] = [{"rok": y, **podil([r for r in v if not r["morf"].startswith(("815", "824"))], res)} for y, v in posl]
    return out


def do_csv(data):
    L = [["diagnoza", "ukazatel", "obdobi", "stadia", "cleneni", "kategorie", "nemocnych", "pocet", "podil_pct", "ci95_od", "ci95_do", "standardizovany_pct", "std_ci95_od", "std_ci95_do"]]
    for dg, d in data["diagnozy"].items():
        D, o, u90 = dg.upper(), d["obdobi"], d["umrti_90_dni"]

        def add(uk, obd, st, cl, kat, x):
            if x:
                L.append([D, uk, obd, st, cl, kat, *(x[k] for k in ("nemocnych", "pocet", "podil", "od", "do")), *(x.get(k, "") for k in ("standardizovany", "std_od", "std_do"))])
        for r in d["roky"]:
            add("resekce", r["rok"], "všechna", "rok", r["rok"], r["vsichni"])
            add("resekce", r["rok"], "I–II", "rok", r["rok"], r["stadia_1_2"])
            add("mezioborový tým", r["rok"], "všechna", "rok", r["rok"], r["tym"])
        for r in d["stadia"]:
            add("resekce", o, r["stadium"], "stadium", r["stadium"], r)
        for r in d["kraje_resekce"]:
            add("resekce", o, "I–III", "kraj bydliště", r["kraj"], r)
        for r in d["kraje_tym"]:
            add("mezioborový tým", "2023–2024", "I–III", "kraj bydliště", r["kraj"], r)
        for klic, uk in (("vek_resekce", "resekce"), ("vek_resekce_bez_pridruzenych", "resekce, bez závažné přidružené nemoci"),
                         ("vek_bez_lecby", "bez resekce i onkologické léčby"), ("vek_tym", "mezioborový tým")):
            for r in d[klic]:
                add(uk, o, "I–II", "věk", r["vek"], r)
        # Datum operace známe jen u kódů výkonů; plicní resekce dohledané podle DRG (hlavně robotické) ho nemají.
        umrti = "úmrtí do 90 dnů od resekce" + (" (jen resekce s kódem výkonu, bez dohledaných podle DRG)" if d["drg"] else "")
        add(umrti, u90["obdobi"], "všechna", "celkem", "celkem", u90["celkem"])
        for r in u90["vek"]:
            add(umrti, u90["obdobi"], "všechna", "věk", r["vek"], r)
        for r in d.get("nemalobunecne", []):
            add("resekce, bez malobuněčného karcinomu", r["rok"], "všechna", "rok", r["rok"], r["bez_malobunecneho"])
            add("resekce, určený jiný než malobuněčný typ", r["rok"], "všechna", "rok", r["rok"], r["jen_urceny_typ"])
        for r in d.get("jen_podle_kodu", []):
            add("resekce jen podle kódů výkonů (podhodnoceno)", r["rok"], "všechna", "rok", r["rok"], r)
        for r in d.get("bez_neuroendokrinnich", []):
            add("resekce, bez neuroendokrinních nádorů", r["rok"], "všechna", "rok", r["rok"], r)
    fmt = lambda x: f"{x:.1f}".replace(".", ",") if isinstance(x, float) else str(x)
    return "\ufeff" + "\n".join(";".join(map(fmt, r)) for r in L) + "\n"


def stahni_a_over(jen_cache):
    CACHE.mkdir(parents=True, exist_ok=True)
    for s in VSTUP["soubory"]:
        f = CACHE / s["soubor"]
        if not jen_cache:
            req = urllib.request.Request(s["url"], headers={"User-Agent": "ZdraveCesko-HSPA/1.0"})
            with urllib.request.urlopen(req) as odp, open(f, "wb") as cil:
                while blok := odp.read(1 << 20):
                    cil.write(blok)
        otisk = hashlib.sha256(f.read_bytes()).hexdigest()
        if otisk != s["sha256"]:
            sys.exit(f"✗ {s['soubor']}: otisk nesedí se vstup.json. Zdroj vydal novou verzi: ověř změny, uprav vstup.json a projdi protokol kontroly.")


def main():
    stahni_a_over("--cache" in sys.argv)
    data = {"version": "1.0", "generated_at": VSTUP["stazeno"], "zdroj": VSTUP["zdroj"],
            "poznamka": "Vlastní výpočet HSPA Monitoru, ne úřední statistika. Podíl dospělých s diagnózou, kterým byl nádor v primární léčbě odstraněn. Zadání, vstup, skript a protokol kontroly: ingest/vypocty/prooperovanost/.",
            "ke_stazeni": "data/prooperovanost.csv", "diagnozy": {}}
    for dg in DIAGNOZY:
        data["diagnozy"][dg] = spocitej(list(nacti(dg)), dg)
    (ROOT / "data" / "prooperovanost.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", "utf-8")
    (ROOT / "data" / "prooperovanost.csv").write_text(do_csv(data), "utf-8")
    print("✓ data/prooperovanost.json, data/prooperovanost.csv")


if __name__ == "__main__":
    main()
