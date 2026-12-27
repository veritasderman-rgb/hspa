# Zadání: krajské ukazatele z veřejných dat ÚZIS

**Otázka.** Jak se kraje liší v prevenci, očkování, personálu a dostupnosti péče, když čísla spočítáme
z dat ÚZIS, a ne z odhadů bez zdroje, které na webu byly dřív?

| Ukazatel (`id` v `data/regions.json`) | Definice | Období |
|---|---|---|
| `screening_mamografie_kraje` | ženy 50–69 let s mamografem / ženy 50–69 let | 2025 |
| `screening_kolorektalni_kraje` | vyšetření 50–74 let / obyvatelé 50–74 let, dvouletý interval | 2025 |
| `prohlidka_prakticky_lekar_kraje` | lidé 18+ s preventivní prohlídkou / obyvatelé 18+ | 2025 |
| `zachyt_demence_65_80_kraje` | vyšetření na demenci u praktika / obyvatelé 65–80 let | 2025 |
| `zachyt_pas_18_mesicu_kraje` | dvouleté děti s vyšetřením / dvouletí pojištěnci | 2025 |
| `vakcinace_mmr_deti_kraje` | aspoň jedna dávka do dvou let / děti narozené v roce 2023 | ročník 2023 |
| `vakcinace_chripka_65_kraje` | očkovaní 65+ / obyvatelé 65+ | sezona 2025–2026 |
| `prevalence_diabetu_kraje` | léčení diabetici / obyvatelé k 31. 12. | 2025 |
| `sestry_per_1000_kraje` | úvazky všeobecných a dětských sester na 1 000 obyvatel | 31. 12. 2023 |
| `psychiatri_per_100k_kraje` | úvazky lékařů na psychiatrických pracovištích na 100 000 obyvatel | 2025 |
| `dojezd_zzs_kraje` | události s dojezdem do 20 minut / události s dojezdovou dobou | 2024 |
| `hospitalizace_acsc_kraje` | akutní hospitalizace J41–J47, I50, I11.0, I13.0, I13.2, E10–E14, lidé 15+, standardizováno | 2025 |
| `ambulantni_kontakty_kraje` | návštěvy lékařů na obyvatele, bez odborností 8xx, 9xx, 014, 015, 019 | 2025 |
| `cholesterol_prumer_kraje` | průměr za ORP vážený počtem lidí s výsledkem | 2025 |

**Standardizace** (jen odvratitelné hospitalizace): evropská standardní populace 2013 od 15 let, 17 skupin,
jmenovatel je průměr obyvatel na začátku a na konci roku ze sady `kraje-csu`.

**Česko** se počítá ze všech řádků zdroje, tedy i z lidí bez uvedeného kraje. Není to průměr krajů.

## Pasti

1. **Dojezd záchranky 2025.** Zlínský kraj má do 20 minut 2 951 z 56 668 událostí (5 %), o rok dřív 95 %. Chyba
   hlášení stáhla i celostátní číslo na 90,23 %. Mapa i celostátní ukazatel proto ukazují rok 2024. Až ÚZIS data
   opraví, přejít na novější rok.
2. **Sestry.** Novější soubor ÚZIS (stav 2025) má jen smluvní pracovníky v kategoriích S1–S4, sestry v něm odlišit
   nejde. Platí proto stav 2023.
3. **Očkování MMR.** Skoro 2 000 očkovaných dětí nemá uvedený kraj, kraje proto vycházejí v průměru o dva body níž než Česko.
4. **Cholesterol.** Tabulka má mezi obcemi i součty za okresy a za Česko (ORP = CELKEM). Kdo je nevynechá, počítá lidi třikrát.
5. **OECD** přepočítává odvratitelné hospitalizace na jinou populaci. Naše číslo za rok 2023 je o pětinu vyšší, kraje se
   s OECD nesrovnávají.
6. Weby ÚZIS jsou z prostředí agenta i z GitHub Actions nedostupné. Soubory stahuje počítač vydavatele, sem se předá složka.

## Jak přepočítat

```
python3 ingest/vypocty/kraje-uzis/vstup.py <složka>   # jen při nových datech; adresy jsou ve skriptu
python3 ingest/vypocty/kraje-uzis/vypocet.py
node ingest/vypocty/kraje-uzis/kontrola.mjs --zapis
python3 ingest/vypocty/kraje-uzis/zapis.py
```
