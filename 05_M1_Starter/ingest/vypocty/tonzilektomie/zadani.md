# Zadání: tonzilektomie na 100 000 obyvatel (indikátor `tonzilektomie_100k`)

**Otázka.** Kolik operací krčních mandlí (tonzilektomií) provedou české nemocnice na 100 000 obyvatel, jak se to mění v čase a kde je Česko proti sousedům a průměrům OECD a EU?

## Definice

- **Výkon:** OECD Health Statistics, Surgical procedures (DF_SURG_PROC 1.2), `MEDICAL_PROCEDURE = CM282_284`: tonzilektomie bez adenoidektomie i s ní a odstranění zbytku mandle (ICD-9-CM 28.2–28.4).
- **Hodnota:** `MEASURE = PRC`, `UNIT_MEASURE = PRC_10P5PS` (výkony na 100 000 obyvatel), `MODE_PROVISION = _T` (všechny formy péče). Hodnota se **přebírá z OECD**, na obyvatele nepřepočítáváme. Data za Česko dodává do OECD ÚZIS ČR.
- **Průměr OECD a EU:** nevážený (prostý) průměr členských zemí, které mají údaj za daný rok, včetně Česka. OECD ani Eurostat tento průměr nepublikují. OECD = 38 členů (seznam ve `vypocet.py`), EU = 27 členských států.
- **Podíl jednodenní péče:** `UNIT_MEASURE = PT_PRC`, `MODE_PROVISION = DAY` (podíl výkonů v jednodenní péči), převzato z OECD.
- **Změna v čase:** (hodnota roku B − hodnota roku A) / hodnota roku A × 100 z hodnot OECD na 100 000.

## Co se nepočítá a proč

- Věk pacientů: OECD výkon podle věku nedělí, data ÚZIS (NRHOSP) nejsou z prostředí agenta dosažitelná. Ukazatel míchá děti a dospělé.
- Tonzilotomie (částečné odstranění mandle) do výkonu CM282_284 nepatří.
- Slovensko nemá za rok 2024 celkovou hodnotu (jen jednodenní výkony), použije se rok 2023 a v textu se to uvede.

## Pasti

1. **Ambulantní výkony v nemocnici.** Německo vykazuje 21,1 % tonzilektomií jako `HBOUT` (ambulantně v nemocnici), Česko 0 %. Pokud by se v Česku část výkonů dělala ambulantně a nevykazovala se do OECD, česká hodnota by byla podhodnocená. Doložit to nejde.
2. **Pandemie.** Roky 2020 a 2021 jsou propad v celé Evropě, změnu 2021→2024 nečíst jako trend.
3. **Eurostat** (hlth_co_proc2) má pro Česko jen roky 2010–2020; slouží jako křížová kontrola (2020: Eurostat 3 846, OECD 3 848 výkonů).
4. **Průměr není publikovaná hodnota.** Ve všech textech psát „průměr, který jsme spočítali z dat OECD“.

## Jak přepočítat

```
python3 ingest/vypocty/tonzilektomie/vstup.py      # jen při nových datech (stahuje OECD a Eurostat)
python3 ingest/vypocty/tonzilektomie/vypocet.py    # data/tonzilektomie.json + .csv
node ingest/vypocty/tonzilektomie/kontrola.mjs --zapis   # druhý přepočet v Node + protokol.md
```

Po změně hodnot ručně srovnat `data/indicators.json` (id `tonzilektomie_100k`) a kartu `indicators/tonzilektomie_100k.json`; kontrola „Web ukazuje spočtené hodnoty“ to hlídá.
