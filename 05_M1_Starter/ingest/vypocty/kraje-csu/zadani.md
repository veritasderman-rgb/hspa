# Zadání: krajské ukazatele z veřejných dat ČSÚ, OECD a Eurostatu

**Otázka.** Jak si kraje stojí v úmrtnosti, příjmech, počtu lékařů a výskytu nádorů, když čísla
spočítáme z veřejných dat, a ne z odhadů bez zdroje, které na webu byly dřív?

| Ukazatel (`id` v `data/regions.json`) | Definice | Rok |
|---|---|---|
| `mortalita_kvn_kraje` | přímo standardizovaná úmrtnost, I00–I99 | 2024 |
| `mortalita_onkologicka_kraje` | totéž, C00–C97 | 2024 |
| `sebevrazdy_per_100k_kraje` | totéž, X60–X84 a Y87.0 | 2022–2024 dohromady |
| `predcasna_umrtnost_75_kraje` | totéž, všechny příčiny, jen lidé do 75 let | 2025 |
| `pyll_potencialne_ztracene_roky_kraje` | roky chybějící do 75. narozenin (střed pětileté skupiny), standardizované | 2025 |
| `kojenecka_umrtnost_kraje` | zemřelí do 1 roku na 1 000 živě narozených | 2023–2025 dohromady |
| `nadeje_doziti_zeny` | úmrtnostní tabulky ČSÚ, převzato | 2024–2025 |
| `nadeje_doziti_total_kraje` | OECD, obě pohlaví, převzato | 2024 |
| `prijem_disponibilni_kraje` | regionální účty ČSÚ, převzato | 2024 |
| `ohrozeni_chudobou_kraje` | Eurostat, hodnota regionu soudržnosti, do kterého kraj patří | 2025 |
| `lekari_per_1000`, `stomatologove_per_1000_kraje` | přepočtené úvazky k 31. 12. na 1 000 obyvatel; lékaři = celkem minus zubní | 2025 |
| `hospitalizace_na_100k_kraje` | případy v nemocnicích akutní péče na střední stav obyvatel, podle sídla nemocnice | 2025 |
| `incidence_prsu` | hrubá incidence C50 u žen, převzato | 2024 |
| `incidence_kolorektalni_kraje` | hrubá incidence C18–C20; muži a ženy váženi počtem obyvatel | 2024 |

**Standardizace.** Evropská standardní populace 2013, 21 věkových skupin (0, 1–4, 5–9 … 95+), obě pohlaví
dohromady. Jmenovatel je průměr počtu obyvatel na začátku a na konci roku. Stejně počítá Eurostat.

## Pasti

1. Eurostat i ČSÚ dávají úmrtnost podle příčin za regiony soudržnosti nebo za široké kapitoly. Za kraje a užší
   skupiny (C00–C97, sebevraždy) se musí spočítat z počtů zemřelých.
2. ČSÚ (sada OBY04D) zveřejňuje „novotvary“ C00–D48, tedy i nezhoubné. Proto jeho číslo nesedí s naším.
3. Preventabilní a léčitelná úmrtnost podle OECD za kraje spočítat nejde: ČSÚ dává za kraje jen zkrácený seznam
   příčin. Místo ní je v mapě předčasná úmrtnost do 75 let.
4. Příjmová chudoba se za kraje nezveřejňuje, výběr EU-SILC je na to malý. Nejmenší jednotka je region soudržnosti.
5. Celostátní hodnota se od Eurostatu liší do 0,7 %: Eurostat započítává i obyvatele Česka zemřelé v cizině.
6. Sebevraždy a kojenecká úmrtnost jsou v malých krajích malá čísla. Jeden rok by ukázal hlavně náhodu.
7. Názvy příčin v CSV obsahují zalomení řádku. Kdo čte soubor po řádcích, část řádků ztratí.

## Co z dat neplyne

Proč se kraje liší. Kdo z lékařů léčí lidi odjinud. Zda je víc nových nádorů způsobeno horším zdravím, nebo lepším
záchytem. Jak se počet lékařů mění v čase: mezi roky 2024 a 2025 ČSÚ vykazuje pokles úvazků, který nevysvětluje.

## Postup

    python3 ingest/vypocty/kraje-csu/vstup.py              stáhne zdroje, vybere řádky do vstup/ (netřeba pro přepočet)
    python3 ingest/vypocty/kraje-csu/vypocet.py            data/kraje-csu.json a .csv
    node ingest/vypocty/kraje-csu/kontrola.mjs --zapis     druhý přepočet a protokol
    python3 ingest/vypocty/kraje-csu/zapis.py              zápis do data/regions.json
