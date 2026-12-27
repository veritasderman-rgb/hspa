#!/usr/bin/env python3
"""Zapíše data/kraje-uzis.json do krajských sad v data/regions.json (mapy na kraje.html a u indikátorů).

    python3 ingest/vypocty/kraje-uzis/zapis.py
Čísla jen přebírá, nepočítá. Popisy sad jsou tady, ne v regions.json: ten se přepisuje.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
D = json.loads((ROOT / "data" / "kraje-uzis.json").read_text("utf-8"))


def z(nazev, cislo):
    return f"ÚZIS ČR (NZIP), {nazev}; výpočet HSPA Monitor, ingest/vypocty/kraje-uzis", f"https://www.nzip.cz/data/{cislo}"


BEZ_KRAJE = "Celostátní hodnota zahrnuje i lidi, u kterých zdroj kraj neuvádí, proto není průměrem krajů. "
# id: (indikátor, název, jednotka, rok, směr, poznámka, zdroj)
SADY = {
    "screening_mamografie_kraje": ("screening_mamograficky", "Účast v mamografickém screeningu (ženy 50–69 let)", "%", 2025, "higher_is_better",
        "Podíl žen s vyšetřením ve dvouletém intervalu, kraj bydliště.", z("mamografický screening, pokrytí populace (PPS-01-01)", 2068)),
    "screening_kolorektalni_kraje": ("screening_kolorektalni", "Účast ve screeningu rakoviny tlustého střeva (50–74 let)", "%", 2025, "higher_is_better",
        "Dvouletý interval, kraj bydliště.", z("kolorektální screening, pokrytí populace (PPS-02-01)", 2069)),
    "vakcinace_mmr_deti_kraje": ("vakcinace_mmr_deti", "Očkování proti spalničkám, zarděnkám a příušnicím (děti do 2 let)", "%", 2023, "higher_is_better",
        "Děti narozené v roce 2023, které do druhých narozenin dostaly aspoň jednu dávku. " + BEZ_KRAJE + "U očkovaných bez uvedeného kraje jde o necelé 2 000 dětí, krajské hodnoty jsou proto v průměru asi o dva body nižší.", z("proočkovanost podle krajů a okresů (NR-28-01)", 1703)),
    "vakcinace_chripka_65_kraje": ("vakcinace_chripka_65", "Proočkovanost proti chřipce (65+)", "%", 2025, "higher_is_better",
        "Sezona 2025–2026.", z("proočkovanost proti chřipce podle krajů a okresů (NR-28-02)", 1702)),
    "prevalence_diabetu_kraje": ("prevalence_diabetu", "Lidé léčení s cukrovkou (všechny věkové skupiny)", "% obyvatel", 2025, "lower_is_better",
        "Pacienti léčení s diabetem podle registru, kraj bydliště, bez přepočtu na věk. Starší kraje proto vycházejí hůř. Celostátní ukazatel je z dotazníkového šetření a počítá lidi od 15 let, takže se s touto mapou přímo nesrovnává.", z("epidemiologie diabetu (NR-18-02)", 1769)),
    "sestry_per_1000_kraje": ("sestry_per_1000", "Všeobecné a dětské sestry (úvazky na 1 000 obyvatel)", "na 1 000 ob.", 2023, "higher_is_better",
        "Přepočtené úvazky k 31. 12. 2023 podle místa pracoviště, novější údaje podle povolání ÚZIS za kraje nezveřejnil. Celostátní ukazatel počítá osoby a širší okruh povolání, proto vychází vyšší. Kraje s velkými nemocnicemi ošetřují i lidi odjinud.", z("úvazky zdravotnických pracovníků podle krajů (NR-02-08)", 2275)),
    "psychiatri_per_100k_kraje": ("psychiatri_per_100k", "Lékaři na psychiatrických pracovištích (úvazky na 100 000 obyvatel)", "na 100 000 ob.", 2025, "higher_is_better",
        "Ambulance i lůžka, podle místa pracoviště, včetně lékařů před atestací. Celostátní ukazatel počítá osoby s atestací. Kraje s psychiatrickou nemocnicí vycházejí výš, i když léčí lidi z celé země.", z("personál a produkce v psychiatrické péči (NR-03-01)", 2942)),
    "prohlidka_prakticky_lekar_kraje": ("prohlidka_prakticky_lekar", "Preventivní prohlídka u praktického lékaře (18+, poslední dva roky)", "%", 2025, "higher_is_better",
        BEZ_KRAJE + "Kraj bydliště.", z("preventivní prohlídky, pokrytí (PPS-08-03)", 2579)),
    "zachyt_demence_65_80_kraje": ("zachyt_demence_65_80", "Časný záchyt demence: vyšetření seniorů 65–80 let u praktika", "%", 2025, "higher_is_better",
        BEZ_KRAJE + "Kraj bydliště, dvouletý interval.", z("záchyt demence v ordinaci praktického lékaře (PPS-08-06)", 2578)),
    "zachyt_pas_18_mesicu_kraje": ("zachyt_pas_18_mesicu", "Včasný záchyt poruch autistického spektra: vyšetření dvouletých dětí", "%", 2025, "higher_is_better",
        BEZ_KRAJE + "Kraj bydliště.", z("včasný záchyt poruch autistického spektra (PPS-09-02)", 2649)),
    "dojezd_zzs_kraje": ("dojezd_zzs", "Dojezd záchranné služby do 20 minut", "% událostí", 2024, "higher_is_better",
        "Mapa ukazuje rok 2024. V datech za rok 2025 je u Zlínského kraje do 20 minut jen 2 951 z 56 668 událostí, tedy 5 %, zatímco o rok dřív to bylo 95 %. Jde skoro jistě o chybu hlášení. Kraje navíc měří začátek dojezdu různě, malé rozdíly proto nic neznamenají.", z("roční výkazy, záchranná služba A038 (SSS-07-32)", 2633)),
    "hospitalizace_acsc_kraje": ("hospitalizace_acsc", "Odvratitelné hospitalizace (astma, CHOPN, srdeční selhání, cukrovka)", "na 100 000 ob. 15+", 2025, "lower_is_better",
        "Přepočteno na stejné věkové složení (evropská standardní populace 2013), kraj bydliště. " + BEZ_KRAJE + "Celostátní ukazatel přebíráme z OECD, která přepočítává na jinou populaci a vychází jí asi o pětinu méně. Porovnávejte kraje mezi sebou, ne s OECD.", z("akutní hospitalizace podle diagnózy (NR-04-40)", 1952)),
    "ambulantni_kontakty_kraje": ("ambulantni_kontakty_per_capita", "Návštěvy lékaře na obyvatele za rok", "návštěv / obyv.", 2025, "context_dependent",
        BEZ_KRAJE + "Kraj bydliště pacienta. Bez zubních lékařů, laboratoří, zobrazovacích metod a nelékařských odborností.", z("návštěvy zdravotnických zařízení podle odborností a okresů (NR-04-21)", 2319)),
    "cholesterol_prumer_kraje": ("cholesterol_prumer_dospeli", "Průměrný celkový cholesterol dospělých", "mmol/l", 2025, "lower_is_better",
        "Jen lidé, kterým byl cholesterol v roce 2025 změřen. Průměr za obce s rozšířenou působností vážený počtem lidí s výsledkem.", z("laboratorní data, celkový cholesterol (OIS-15-01)", 2780)),
}
SMAZAT = {"screening_kolorektalni_ucast_2r"}  # druhá sada téhož ukazatele; zůstává screening_kolorektalni_kraje


def main():
    cesta = ROOT / "data" / "regions.json"
    reg = json.loads(cesta.read_text("utf-8"))
    reg["datasets"] = [d for d in reg["datasets"] if d["id"] not in SMAZAT]
    poradi = {d["id"]: i for i, d in enumerate(reg["datasets"])}
    assert set(SADY) == set(D["ukazatele"])
    for id_, (indikator, nazev, jednotka, rok, smer, pozn, (zdroj, url)) in SADY.items():
        x = D["ukazatele"][id_]
        stara = reg["datasets"][poradi[id_]]
        nova = {"id": id_, "indicator_id": indikator, "name": nazev, "unit": jednotka, "year": rok, "country_avg": x["cr"], "direction": smer,
                "regions": [{"code": k, "name": D["kody_kraju"][k], "value": v} for k, v in x["kraje"].items()],
                "note": pozn, "source": {"name": zdroj, "url": url}}
        if "okresy" in stara:
            nova["okresy"] = stara["okresy"]
        reg["datasets"][poradi[id_]] = nova
    cesta.write_text(json.dumps(reg, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print("zapsáno sad:", len(SADY))


if __name__ == "__main__":
    main()
