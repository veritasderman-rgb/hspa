#!/usr/bin/env python3
"""Zapíše výsledky na web: indikátory, krajské sady a grafy v článcích. Čísla bere jen z data/prooperovanost.json.

    python3 ingest/vypocty/prooperovanost/zapis.py
    python3 ingest/vypocty/prooperovanost/zapis.py --kontrola   ověří, že každé procento v textu článků je v datech

Graf v článku stojí mezi značkami <!-- graf:id --> a <!-- /graf:id -->, ručně se needituje.
"""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
P = json.loads((ROOT / "data" / "prooperovanost.json").read_text("utf-8"))
C25, C34 = P["diagnozy"]["c25"], P["diagnozy"]["c34"]
ZDROJ = "ÚZIS ČR, otevřená data podle diagnóz (Národní onkologický registr a výkony vykázané pojišťovnám); výpočet HSPA Monitor"
tis = lambda x: f"{x:,}".replace(",", " ")
cz = lambda x: f"{x:.1f}".replace(".", ",")

CLANKY = {1: "clanek-kdo-se-dostane-na-sal-slinivka.html", 2: "clanek-kdo-se-dostane-na-sal-plice.html", 3: "clanek-kdo-se-dostane-na-sal-kraje.html",
          4: "clanek-kdo-se-dostane-na-sal-vek.html", 5: "clanek-kdo-se-dostane-na-sal-tym.html"}


def sloupce(idg, nadpis, radky, pozn, maxi):
    li = "".join(f'<li class="av-bar-row" data-value="{v}" data-label="{html.escape(str(l))}" data-display="{cz(v)} %"></li>' for l, v in radky)
    return (f'<figure class="av-figure" aria-labelledby="av-{idg}">\n<figcaption class="av-figure-h" id="av-{idg}">{nadpis}</figcaption>\n'
            f'<ol class="av-bar-compare av-bar-compare-list" data-max="{maxi}">{li}</ol>\n<p class="av-figure-note"><strong>Zdroj:</strong> {ZDROJ}. {pozn}</p>\n</figure>')


def tabulka(idg, nadpis, hlava, radky, pozn):
    th = "".join(f'<th scope="col">{h}</th>' for h in hlava)
    tr = "".join(f'<tr><th scope="row">{r[0]}</th>' + "".join(f"<td>{x}</td>" for x in r[1:]) + "</tr>" for r in radky)
    return (f'<figure class="av-figure" aria-labelledby="av-{idg}">\n<figcaption class="av-figure-h" id="av-{idg}">{nadpis}</figcaption>\n'
            f'<div class="av-data-table-wrap"><table class="av-data-table"><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table></div>\n'
            f'<p class="av-figure-note"><strong>Zdroj:</strong> {ZDROJ}. {pozn}</p>\n</figure>')


roky = lambda d, *k: [(r["rok"], r[k[0]]["podil"]) for r in d["roky"] if not (len(k) > 1 and r["rok"] < k[1])]
kr = lambda s: sorted(s, key=lambda r: -r["standardizovany"])
vek = lambda s: {r["vek"]: r for r in s}
VEKY = ["50–59", "60–69", "70–79", "80–89"]

GRAFY = {
    1: {"roky": sloupce("roky", "Kolik nemocných s rakovinou slinivky podstoupilo odstranění nádoru", roky(C25, "vsichni"),
                        "Rok diagnózy, dospělí, všechna stadia.", 25)},
    2: {"roky": sloupce("roky", "Kolik nemocných s rakovinou plic podstoupilo odstranění nádoru", roky(C34, "vsichni"),
                        "Rok diagnózy, dospělí, všechna stadia i typy nádoru. Zahrnuje robotické operace dohledané podle typu hospitalizace.", 25)},
    3: {"slinivka": tabulka("slinivka", "Podíl operovaných podle kraje bydliště, stadia I až III, 2021–2024", ["Kraj", "Slinivka", "Rozpětí nejistoty", "Plíce", "Rozpětí nejistoty"],
                            [(r["kraj"], f'{cz(r["standardizovany"])} %', f'{cz(r["std_od"])}–{cz(r["std_do"])}', f'{cz(q["standardizovany"])} %', f'{cz(q["std_od"])}–{cz(q["std_do"])}')
                             for r in kr(C25["kraje_resekce"]) for q in C34["kraje_resekce"] if q["kod"] == r["kod"]],
                            "Přepočteno, jako by ve všech krajích byli stejně staří nemocní ve stejných stadiích. Rozpětí je 95% interval.")},
    4: {"vek": tabulka("vek", "Časný nádor, stadia I a II, podle věku při diagnóze, 2021–2024", ["Věk", "Plíce: operace", "Plíce: bez operace i onkologické léčby", "Slinivka: operace", "Slinivka: bez operace i onkologické léčby"],
                       [(v, *(f'{cz(vek(d[k])[v]["podil"])} %' for d in (C34, C25) for k in ("vek_resekce", "vek_bez_lecby"))) for v in VEKY],
                       "Onkologickou léčbou se myslí ozařování, chemoterapie a cílená léčba v rámci první léčby.")},
    5: {"kraje": sloupce("kraje", "Rakovina plic, stadia I až III: u kolika nemocných je vykázaný mezioborový tým", [(r["kraj"], r["podil"]) for r in sorted(C34["kraje_tym"], key=lambda r: -r["podil"])],
                         "Kraj bydliště, diagnózy z let 2023 a 2024.", 100)},
}

KARTY = {
    "prooperovanost_slinivka": (C25, "Prooperovanost u rakoviny slinivky", "rakovinou slinivky (C25)", "je v primární léčbě vykázaný kód 51321, 51323 nebo 51327"),
    "prooperovanost_plice": (C34, "Prooperovanost u rakoviny plic", "rakovinou plic (C34)", "je v primární léčbě vykázaný kód 57247, 57249, 57251, 90870 nebo 90842, případně hospitalizace v DRG bázi 04-I02 či 04-I03 (resekce plic)"),
}


def zapis_data():
    fi, fr = ROOT / "data" / "indicators.json", ROOT / "data" / "regions.json"
    ind, reg = json.loads(fi.read_text("utf-8")), json.loads(fr.read_text("utf-8"))
    for iid, (d, nazev, dg, cit) in KARTY.items():
        posl = d["roky"][-1]
        zdroj = {"name": f"ÚZIS ČR · NOR a NRHZS — otevřená data podle diagnóz, vydání 7. 7. 2026; výpočet HSPA Monitor ({posl['vsichni']['pocet']} z {posl['vsichni']['nemocnych']} nemocných)",
                 "url": P["zdroj"]["url"], "fetched_at": "2026-12-27T15:35:00Z", "origin": "seed"}
        zaznam = {"id": iid, "name": nazev, "area": "Procesy", "domain": "Kvalita péče", "subdomain": "Centralizace specializované péče", "framework": "hspa", "dimension": "kvalita",
                  "value": posl["vsichni"]["podil"], "unit": "%", "year": posl["rok"], "trend": [{"year": r["rok"], "value": r["vsichni"]["podil"]} for r in d["roky"]],
                  "benchmark": {}, "signal": "neutral", "direction": "higher_is_better", "source": zdroj, "method_card_url": f"indicators/{iid}.json", "verification_status": "verified", "verified_at": "2026-12-27"}
        L = ind["indicators"]; poz = next((n for n, x in enumerate(L) if x["id"] == iid), None)
        if poz is None:
            L.insert(next(n for n, x in enumerate(L) if x["id"] == "centralizace_cvsp_podil") + 1, zaznam)
        else:
            L[poz] = zaznam
        celk = sum(r["pocet"] for r in d["kraje_resekce"]) / sum(r["nemocnych"] for r in d["kraje_resekce"])
        sada = {"id": f"{iid}_kraje", "indicator_id": iid, "name": f"{nazev}, stadia I–III (kraj bydliště, 2021–2024)", "unit": "%", "year": 2024, "country_avg": int(celk * 1000 + 0.5) / 10,
                "direction": "higher_is_better", "regions": [{"code": r["kod"], "name": r["kraj"], "value": r["standardizovany"]} for r in d["kraje_resekce"]],
                "note": "Podíl nemocných ve stadiích I až III, kterým byl nádor odstraněn, přepočtený na stejné složení věku a stadií. Souhrn diagnóz 2021–2024. Jiná hodnota než celostátní ukazatel, ten zahrnuje i pokročilá a neznámá stadia. Data nemocnice neuvádějí; kraj je bydliště nemocného.",
                "source": {"name": "ÚZIS ČR · NOR a NRHZS — otevřená data podle diagnóz; výpočet HSPA Monitor, ingest/vypocty/prooperovanost", "url": P["zdroj"]["url"]}}
        S = reg["datasets"]; poz = next((n for n, x in enumerate(S) if x["id"] == sada["id"]), None)
        S.append(sada) if poz is None else S.__setitem__(poz, sada)
        n = posl["vsichni"]
        karta = {"id": iid, "name": nazev, "area": "Procesy", "domain": "Kvalita péče", "subdomain": "Centralizace specializované péče",
                 "definition": f"Podíl všech dospělých s {dg}, kterým byl nádor při primární léčbě odstraněn operací. Jmenovatel: všechny nádory s touto diagnózou v daném roce, včetně pokročilých a neurčených stadií. Čitatel: případy, u kterých {cit}.",
                 "unit": "%", "direction": "higher_is_better",
                 "data_source": {"primary": {"type": "onconet_otevrena_data", "endpoint": P["zdroj"]["url"], "dataset": "ÚZIS ČR — otevřené datové sady o diagnostice a léčbě hlavních onkologických diagnóz (Národní onkologický registr propojený s Národním registrem hrazených zdravotních služeb)",
                                              "dimensions": {"rok": "rok diagnózy 2011–2024", "stadium": "I–IV, neurčené", "kraj": "kraj bydliště", "vek": "desetileté skupiny"},
                                              "note": f"Hodnota {posl['rok']} = {n['pocet']} z {n['nemocnych']} nemocných, 95% interval {cz(n['od'])} až {cz(n['do'])} %. Počítá skript ingest/vypocty/prooperovanost/vypocet.py, celé znovu ho přepočítává kontrola.mjs, výsledky deseti kol kontroly jsou v protokol.md. Tabulka ke stažení: data/prooperovanost.csv."}},
                 "benchmark_source": {"type": "narrative_only", "code": "no_direct_benchmark", "dataset": "Definice prooperovanosti se mezi zeměmi liší (kdo je ve jmenovateli, jaké operace se počítají), přímé srovnání proto neuvádíme. Pravidla: docs/metodika-centralizace.md.", "value": None, "url": None},
                 "signal_thresholds": {"good": 2, "warn": 5}, "frequency": "yearly",
                 "stewards": ["Ministerstvo zdravotnictví ČR", "ÚZIS ČR", "zdravotní pojišťovny", "Česká onkologická společnost", "centra vysoce specializované péče"],
                 "method_notes": "Vlastní výpočet HSPA Monitoru, ne úřední statistika. Přiřazení léčby k nádoru dělá ÚZIS algoritmem z výkonů vykázaných pojišťovnám. Zadání, pasti a otisk vstupu: ingest/vypocty/prooperovanost/."
                                 + (" U plic chybí ve výčtu výkonů kód robotické resekce (57269). Bez doplnění podle DRG by rok 2024 falešně klesl na 12,3 %." if iid.endswith("plice") else " Lokální excize (kód 51329) se nepočítá, protože zahrnuje i výkony pro zánět; s ní by rok 2024 vyšel 18,2 %."),
                 "limitations": "1. **Administrativní data**: péče mimo veřejné pojištění a chybně vykázané výkony chybí. 2. **Jmenovatel** je o 1 až 6 % vyšší než počty, které registr zveřejňuje na portálu SVOD. 3. **Vyšší číslo není automaticky lepší**: s operacemi nesmí růst úmrtnost po nich. 4. **Neříká, kdo operován být měl**: rozhoduje rozsah nádoru, stav a přání nemocného. 5. **Centralizaci od 1. 9. 2026 data ještě nezachycují**, končí rokem 2024.",
                 "determinants": "**Stadium při diagnóze.** U rozšířeného nádoru se operuje jen výjimečně.\n\n**Cesta k chirurgovi.** Záleží, zda nález posoudí tým se zkušeným chirurgem, a kam nemocného pošle.\n\n**Věk a další nemoci.** Se stářím přibývá lidí, kteří by operaci neunesli.\n\n**Léčba před operací.** Chemoterapie může část nádorů zmenšit tak, že je lze odstranit.",
                 "importance": "Úmrtnost po operaci popisuje jen lidi, kteří se na sál dostali. Prooperovanost ukazuje, kolik jich to vůbec bylo. Na úrovni celé země jde proto o hlavní ukazatel, podle kterého půjde za pár let poznat, zda soustředění operací do center pomohlo.",
                 "patient_story": f"Modelová situace. Pan Karel, šedesát osm let, se dozví, že má {'nádor slinivky' if d is C25 else 'nádor plic'}. V roce 2024 slyšelo v Česku stejnou diagnózu {tis(n['nemocnych'])} lidí a {tis(n['pocet'])} z nich chirurgové nádor odstranili, tedy {cz(n['podil'])} %. U časných stadií I a II to bylo {cz(posl['stadia_1_2']['podil'])} %. Pan Karel se má proto zeptat, zda jeho nález posoudil mezioborový tým a zda u toho byl chirurg z centra.",
                 "related_indicators": ["centralizace_cvsp_podil", "mortalita_onkologicka"], "framework": "hspa", "dimension": "kvalita"}
        (ROOT / "indicators" / f"{iid}.json").write_text(json.dumps(karta, ensure_ascii=False, indent=2) + "\n", "utf-8")
    fi.write_text(json.dumps(ind, ensure_ascii=False, indent=2) + "\n", "utf-8")
    fr.write_text(json.dumps(reg, ensure_ascii=False, indent=2) + "\n", "utf-8")


def zapis_grafy():
    for n, g in GRAFY.items():
        f = ROOT / CLANKY[n]
        if not f.exists():
            continue
        t = f.read_text("utf-8")
        for k, h in g.items():
            t, kolik = re.subn(rf"<!-- graf:{k} -->.*?<!-- /graf:{k} -->", lambda _: f"<!-- graf:{k} -->\n{h}\n<!-- /graf:{k} -->", t, flags=re.S)
            assert kolik == 1, (f.name, k)
        f.write_text(t, "utf-8")


# Procenta z jiných zdrojů, která v textu smějí být (každé má v článku odkaz na zdroj)
CIZI = {1: {"14", "12", "15", "17,2", "13,2", "21,2", "5,13", "18,5", "33518"}, 2: {"15", "25", "28,2", "12,3"}, 3: set(), 4: set(), 5: {"88,9", "64,1"}}


def kontrola():
    znama = set()

    def sber(o):
        if isinstance(o, dict):
            [sber(v) for v in o.values()]
        elif isinstance(o, list):
            [sber(v) for v in o]
        elif isinstance(o, (int, float)) and not isinstance(o, bool):
            znama.update({cz(float(o)), str(o)})
    sber(P["diagnozy"])
    for d in (C25, C34):
        for k in ("kraje_resekce", "kraje_tym"):
            znama.add(cz(int(1000 * sum(r["pocet"] for r in d[k]) / sum(r["nemocnych"] for r in d[k]) + 0.5) / 10))
    chyby = 0
    for n, s in CLANKY.items():
        t = (ROOT / s).read_text("utf-8")
        telo = re.sub(r"<!-- graf:.*?<!-- /graf:\w+ -->", "", t[t.index('class="article-deck"'):t.index('class="article-databox"')], flags=re.S)
        telo = html.unescape(re.sub(r"<[^>]+>", " ", telo)).replace("\u00a0", " ")
        cisla = re.findall(r"(\d+(?:,\d+)?) ?(?:%|procent)", telo) + re.findall(r"\d+,\d+", telo) + [x.replace(" ", "") for x in re.findall(r"\b\d{1,2} \d{3}\b|\b\d{3}\b", telo)]
        spatne = sorted({c for c in cisla if c not in znama and c not in CIZI[n]})
        print(f"{'✗' if spatne else '✓'} {s}: {len(cisla)} čísel, mimo data: {spatne}")
        chyby += len(spatne)
    return chyby


if __name__ == "__main__":
    if "--kontrola" in sys.argv:
        sys.exit(bool(kontrola()))
    zapis_data()
    zapis_grafy()
    print("✓ indikátory, kraje, karty a grafy zapsány")
