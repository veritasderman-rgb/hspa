#!/usr/bin/env python3
"""Zapíše data/kraje-csu.json do krajských sad v data/regions.json (mapy na kraje.html a u indikátorů).

    python3 ingest/vypocty/kraje-csu/zapis.py
Čísla jen přebírá, nepočítá. Popisy sad jsou tady, ne v regions.json: ten se přepisuje.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
D = json.loads((ROOT / "data" / "kraje-csu.json").read_text("utf-8"))
SKRIPT = "výpočet HSPA Monitor, ingest/vypocty/kraje-csu"
CSU = "https://data.csu.gov.cz/datastat/info/SADA/"
ROCENKA = "https://csu.gov.cz/produkty/statisticka-rocenka-pardubickeho-kraje-2026"
UMRTI = (f"ČSÚ, zemřelí podle věku a příčin (OBY04C) a obyvatelé podle věku (OBY02BHVD); {SKRIPT}", CSU + "OBY04C")
STAND = "Přepočteno na stejné věkové složení (evropská standardní populace 2013), kraj bydliště. "

# id: (původní id, indikátor, název, jednotka, rok, směr, poznámka, zdroj)
SADY = {
    "nadeje_doziti_total_kraje": ("nadeje_doziti_men", "nadeje_doziti_total", "Naděje dožití při narození (obě pohlaví)", "let", 2024, "higher_is_better",
        "Hodnoty OECD za rok 2024. ČSÚ za kraje zveřejňuje jen muže a ženy zvlášť.", ("OECD, Regional health status (DF_STATUS)", "https://data-explorer.oecd.org/vis?df[ds]=DisseminateFinalDMZ&df[id]=DSD_REG_HEALTH%40DF_STATUS&df[ag]=OECD.CFE.EDS")),
    "nadeje_doziti_zeny": (None, "nadeje_doziti_zeny", "Naděje dožití (ženy)", "let", 2025, "higher_is_better",
        "Kraje: úmrtnostní tabulky za roky 2024–2025, celá ČR: rok 2025.", ("ČSÚ, úmrtnostní tabulky za kraje (OBY04BK)", CSU + "OBY04BK")),
    "mortalita_kvn_kraje": (None, "mortalita_kardiovaskularni", "Úmrtnost na nemoci srdce a cév (standardizovaná)", "na 100 000 ob.", 2024, "lower_is_better",
        STAND + "Diagnózy I00–I99.", UMRTI),
    "mortalita_onkologicka_kraje": (None, "mortalita_onkologicka", "Úmrtnost na zhoubné nádory (standardizovaná)", "na 100 000 ob.", 2024, "lower_is_better",
        STAND + "Diagnózy C00–C97.", UMRTI),
    "sebevrazdy_per_100k_kraje": (None, "sebevrazdy_per_100k", "Sebevraždy (standardizovaná míra, průměr 2022–2024)", "na 100 000 ob.", 2024, "lower_is_better",
        STAND + "Diagnózy X60–X84 a Y87.0. Tři roky dohromady, protože v malých krajích jde o desítky úmrtí ročně a pořadí mezi roky kolísá.", UMRTI),
    "predcasna_umrtnost_75_kraje": ("mortalita_preventabilni_kraje", None, "Předčasná úmrtnost (do 75 let, všechny příčiny)", "na 100 000 ob.", 2025, "lower_is_better",
        STAND + "Nahrazuje dřívější mapu preventovatelné úmrtnosti: tu za kraje nikdo nezveřejňuje a z veřejných dat spočítat nejde, protože ČSÚ dává za kraje jen zkrácený seznam příčin.", UMRTI),
    "pyll_potencialne_ztracene_roky_kraje": (None, "pyll_potencialne_ztracene_roky", "Potenciálně ztracené roky života (do 75 let)", "let na 100 000 ob.", 2025, "lower_is_better",
        "Kolik let do 75. narozenin chybělo zemřelým, všechny příčiny. " + STAND + "Celostátní ukazatel přebíráme z OECD, která přepočítává na jinou populaci. Hodnoty proto nejsou přímo srovnatelné.", UMRTI),
    "kojenecka_umrtnost_kraje": (None, "mortalita_kojenecka", "Kojenecká úmrtnost (průměr 2023–2025)", "na 1 000 živě nar.", 2025, "lower_is_better",
        "Zemřelí do 1 roku na 1 000 živě narozených, tři roky dohromady. V nejmenších krajích jde i tak jen o jednotky až desítky úmrtí, malé rozdíly mezi kraji nic neznamenají.",
        (f"ČSÚ, zemřelí podle věku (OBY04C) a narození (OBY03); {SKRIPT}", CSU + "OBY03")),
    "prijem_disponibilni_kraje": (None, "prijem_disponibilni", "Čistý disponibilní důchod domácností na obyvatele", "Kč/obyv./rok", 2024, "context_dependent",
        "Regionální účty, běžné ceny, bez přepočtu na místní cenovou hladinu.", ("ČSÚ, regionální účty (WNUC04)", CSU + "WNUC04")),
    "ohrozeni_chudobou_kraje": (None, "ohrozeni_chudobou", "Míra ohrožení příjmovou chudobou (regiony soudržnosti)", "%", 2025, "lower_is_better",
        "Za kraje se tento údaj nezveřejňuje. Každý kraj proto nese hodnotu svého regionu soudržnosti, například Karlovarský a Ústecký kraj společnou hodnotu Severozápadu. Výběrové šetření EU-SILC, rozdíly o jeden až dva body mohou být náhodné.",
        ("Eurostat, At-risk-of-poverty rate by NUTS 2 region (ilc_li41)", "https://ec.europa.eu/eurostat/databrowser/view/ilc_li41/default/table")),
    "lekari_per_1000": (None, "lekari_per_1000", "Lékaři bez zubních lékařů (úvazky na 1 000 obyvatel)", "na 1 000 ob.", 2025, "higher_is_better",
        "Přepočtené úvazky k 31. 12. 2025 podle místa ordinace. Celostátní ukazatel počítá osoby, proto vychází vyšší. Praha a kraje s fakultními nemocnicemi léčí i lidi odjinud. Proti roku 2024 ČSÚ vykazuje pokles úvazků, důvod neuvádí. Vývoj v čase proto z mapy nečtěte.",
        (f"ÚZIS ČR přes ČSÚ, Statistické ročenky krajů 2026, tab. 27.101; {SKRIPT}", ROCENKA)),
    "stomatologove_per_1000_kraje": (None, "stomatologove_per_1000", "Zubní lékaři (úvazky na 1 000 obyvatel)", "na 1 000 ob.", 2025, "higher_is_better",
        "Přepočtené úvazky k 31. 12. 2025 podle místa ordinace. Celostátní ukazatel počítá osoby, proto vychází vyšší.",
        (f"ÚZIS ČR přes ČSÚ, Statistické ročenky krajů 2026, tab. 27.101; {SKRIPT}", ROCENKA)),
    "hospitalizace_na_100k_kraje": (None, "hospitalizace_na_100k", "Hospitalizace v nemocnicích akutní péče (podle sídla nemocnice)", "na 100 000 ob.", 2025, "context_dependent",
        "Případy v nemocnicích akutní péče na obyvatele kraje, kde nemocnice sídlí. Nejde o to, jak často leží v nemocnici obyvatelé kraje: do Prahy jezdí i Středočeši.",
        (f"ÚZIS ČR přes ČSÚ, Statistické ročenky krajů 2026, tab. 27.101; {SKRIPT}", ROCENKA)),
    "incidence_prsu": (None, "incidence_prsu", "Nové případy rakoviny prsu (ženy, hrubá míra)", "na 100 000 žen", 2024, "context_dependent",
        "Diagnóza C50, hrubá míra bez přepočtu na věk, kraj bydliště. Vyšší číslo může znamenat starší obyvatelstvo nebo lepší záchyt, ne horší péči.",
        ("ÚZIS ČR (Národní onkologický registr) přes ČSÚ, Statistické ročenky krajů 2026, tab. 21.115", ROCENKA)),
    "incidence_kolorektalni_kraje": (None, "incidence_kolorektalni", "Nové případy rakoviny tlustého střeva a konečníku (hrubá míra)", "na 100 000 ob.", 2024, "lower_is_better",
        "Diagnózy C18–C20, hrubá míra bez přepočtu na věk, kraj bydliště. Spojeno z údajů za muže a ženy podle počtu obyvatel.",
        (f"ÚZIS ČR (Národní onkologický registr) přes ČSÚ, Statistické ročenky krajů 2026, tab. 21.115; {SKRIPT}", ROCENKA)),
}
SMAZAT = {"mortalita_kojenecka"}  # druhá sada téhož ukazatele; zůstává kojenecka_umrtnost_kraje


def main():
    cesta = ROOT / "data" / "regions.json"
    reg = json.loads(cesta.read_text("utf-8"))
    reg["datasets"] = [d for d in reg["datasets"] if d["id"] not in SMAZAT]
    poradi = {d["id"]: i for i, d in enumerate(reg["datasets"])}
    assert set(SADY) == set(D["ukazatele"])
    for id_, (puvodni, indikator, nazev, jednotka, rok, smer, pozn, (zdroj, url)) in SADY.items():
        i = poradi.get(id_, poradi.get(puvodni))
        x = D["ukazatele"][id_]
        nova = {"id": id_, "indicator_id": indikator, "name": nazev, "unit": jednotka, "year": rok, "country_avg": x["cr"], "direction": smer,
                "regions": [{"code": k, "name": D["kody_kraju"][k], "value": v} for k, v in x["kraje"].items()],
                "note": pozn, "source": {"name": zdroj, "url": url}}
        if indikator is None:
            del nova["indicator_id"]
            nova["area"], nova["domain"] = "Výsledky", "Zdravotní stav"
        if "okresy" in reg["datasets"][i]:
            nova["okresy"] = reg["datasets"][i]["okresy"]
        reg["datasets"][i] = nova
    cesta.write_text(json.dumps(reg, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print("zapsáno sad:", len(SADY))


if __name__ == "__main__":
    main()
