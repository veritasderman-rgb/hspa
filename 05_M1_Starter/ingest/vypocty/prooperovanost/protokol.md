# Protokol kontroly: prooperovanost

Vygenerováno skriptem `protokol.py`, needituj ručně. Vstup stažen 2026-12-27.

**Výsledek: ✓ všechny tvrdé kontroly prošly**

## 1. Vstupní soubory

- ✓ C25: otisk SHA-256 souhlasí se zadáním
- ✓ C25: 33518 řádků, 341 sloupců
- ✓ C25: žádné opakované id řádku
- ✓ C25: roky 2011–2024 bez mezery
- ✓ C25: právě 14 krajů, žádný řádek bez kraje
- ✓ C25: stadia jen z číselníku
- ✓ C25: věkové skupiny jen z číselníku
- ✓ C34: otisk SHA-256 souhlasí se zadáním
- ✓ C34: 92830 řádků, 358 sloupců
- ✓ C34: žádné opakované id řádku
- ✓ C34: roky 2011–2024 bez mezery
- ✓ C34: právě 14 krajů, žádný řádek bez kraje
- ✓ C34: stadia jen z číselníku
- ✓ C34: věkové skupiny jen z číselníku

## 2. Druhý přepočet v jiném jazyce (Node)

- ✓ nezávislý přepočet sedí: 1568 čísel bez rozdílu

## 3. Třetí přepočet v SQL nad databází

- ✓ C25: počty nemocných, resekcí a týmů po letech sedí
- ✓ C25: kraje sedí
- ✓ C25: věkové skupiny sedí
- ✓ C34: počty nemocných, resekcí a týmů po letech sedí
- ✓ C34: kraje sedí
- ✓ C34: věkové skupiny sedí

## 4. Jmenovatel proti veřejné statistice registru (SVOD)

SVOD počítá osoby, naše sada nádory. U plic navíc zahrnuje C33 (průdušnice).

| Diagnóza | Rok | Naše sada | SVOD | Rozdíl | Podíl resekcí, náš jmenovatel | Podíl, jmenovatel SVOD |
|---|---|---|---|---|---|---|
| C25 | 2019 | 2610 | 2546 | 2,5 % | 14,1 % | 14,5 % |
| C25 | 2020 | 2630 | 2579 | 2,0 % | 14,3 % | 14,6 % |
| C25 | 2021 | 2467 | 2413 | 2,2 % | 14,1 % | 14,5 % |
| C25 | 2022 | 2553 | 2485 | 2,7 % | 15,0 % | 15,4 % |
| C25 | 2023 | 2693 | 2635 | 2,2 % | 15,9 % | 16,2 % |
| C25 | 2024 | 2694 | 2551 | 5,6 % | 17,2 % | 18,2 % |
| C34 | 2019 | 6966 | 6862 | 1,5 % | 15,9 % | 16,2 % |
| C34 | 2020 | 6375 | 6272 | 1,6 % | 15,1 % | 15,3 % |
| C34 | 2021 | 6341 | 6215 | 2,0 % | 13,5 % | 13,8 % |
| C34 | 2022 | 6762 | 6673 | 1,3 % | 14,8 % | 15,0 % |
| C34 | 2023 | 6603 | 6517 | 1,3 % | 16,1 % | 16,3 % |
| C34 | 2024 | 6817 | 6571 | 3,7 % | 16,3 % | 16,9 % |

- ✓ rozdíl jmenovatele nikde nepřesahuje 7 %

## 5. Čitatel proti počtům operací, které zveřejňují pojišťovny (PUK)

PUK počítá operace podle roku výkonu a u slinivky pro všechny diagnózy, my podle roku diagnózy jen C25 nebo C34. Náš počet má být nižší nebo podobný, ne vyšší.

| Diagnóza | Rok | Naše resekce | PUK | Podíl |
|---|---|---|---|---|
| C25 | 2023 | 427 | 865 | 49 % |
| C25 | 2024 | 464 | 962 | 48 % |
| C34 | 2023 | 1064 | 1112 | 96 % |
| C34 | 2024 | 1113 | 1194 | 93 % |

- ✓ nikde nevychází víc resekcí než v PUK

## 6. Co udělá jiná definice operace (rok diagnózy 2024)

| Diagnóza | Definice | Resekcí | Podíl |
|---|---|---|---|
| C25 | použitá: kódy 51321, 51323, 51327 | 464 | 17,2 % |
| C25 | + hospitalizace v DRG 07-I01 (velké resekce slinivky) | 470 | 17,4 % |
| C25 | + DRG 07-I01 a 07-I03 (i menší výkony) | 499 | 18,5 % |
| C25 | + lokální excize 51329 | 490 | 18,2 % |
| C25 | + resekce v následné léčbě | 482 | 17,9 % |
| C25 | příznak je_pl_oper (zahrnuje stenty a endoskopii, nepoužívat) | 1720 | 63,8 % |
| C34 | použitá: kódy a DRG 04-I02, 04-I03 | 1113 | 16,3 % |
| C34 | jen kódy výkonů (chybí robotické resekce) | 838 | 12,3 % |
| C34 | bez klínovitých resekcí | 993 | 14,6 % |
| C34 | + resekce v následné léčbě | 1134 | 16,6 % |
| C34 | příznak je_pl_oper (nepoužívat) | 4166 | 61,1 % |

## 7. Opakované nádory a neúplné záznamy

- C25 2021–2024: všechny nádory 15,6 %, jen první nádor téže diagnózy u člověka 15,6 % (0 dalších nádorů), jen se známým stadiem 18,1 % (8398 z 10407).
- C34 2021–2024: všechny nádory 15,2 %, jen první nádor téže diagnózy u člověka 15,1 % (497 dalších nádorů), jen se známým stadiem 17,0 % (22588 z 26523).

## 8. Součty a rozsahy

- ✓ C25: součet stadií = celek (1623 z 10407)
- ✓ C25: součet let 2021–2024 = celek
- ✓ C25: součet krajů = stadia I–III
- ✓ C25: očekávané počty se sečtou na skutečné
- ✓ C25: 122 podílů leží ve svém intervalu, odpovídá počtům a stojí aspoň na 10 lidech
- ✓ C34: součet stadií = celek (4032 z 26523)
- ✓ C34: součet let 2021–2024 = celek
- ✓ C34: součet krajů = stadia I–III
- ✓ C34: očekávané počty se sečtou na skutečné
- ✓ C34: 132 podílů leží ve svém intervalu, odpovídá počtům a stojí aspoň na 10 lidech

## 9. Je rozdíl mezi kraji větší než náhoda a vydrží v čase?

- ✓ C25: chí-kvadrát rozdílů po očištění o věk a stadium 79,2 při 13 stupních volnosti (hranice pro p < 0,01 je 27,7)
- C25: korelace krajských poměrů mezi lety 2021–2022 a 2023–2024 je 0,76.

| Kraj | Skutečně | Očekáváno | Poměr | Poměr po přidání přidružených nemocí | 2021–2022 | 2023–2024 |
|---|---|---|---|---|---|---|
| Praha | 168 | 144,7 | 1,16 | 1,16 | 1,19 | 1,13 |
| Středočeský | 146 | 148,6 | 0,98 | 0,98 | 1,09 | 0,87 |
| Jihočeský | 105 | 76,8 | 1,37 | 1,34 | 1,38 | 1,36 |
| Plzeňský | 78 | 90,4 | 0,86 | 0,88 | 0,80 | 0,91 |
| Karlovarský | 36 | 38,3 | 0,94 | 0,92 | 0,84 | 1,01 |
| Ústecký | 92 | 111,1 | 0,83 | 0,84 | 0,86 | 0,80 |
| Liberecký | 47 | 57,4 | 0,82 | 0,81 | 0,73 | 0,91 |
| Královéhradecký | 139 | 98,2 | 1,42 | 1,43 | 1,35 | 1,47 |
| Pardubický | 68 | 79,0 | 0,86 | 0,87 | 0,85 | 0,88 |
| Vysočina | 69 | 77,2 | 0,89 | 0,90 | 0,76 | 1,04 |
| Jihomoravský | 137 | 155,0 | 0,88 | 0,88 | 0,96 | 0,82 |
| Olomoucký | 85 | 81,7 | 1,04 | 1,02 | 1,10 | 1,00 |
| Zlínský | 83 | 89,1 | 0,93 | 0,92 | 0,91 | 0,95 |
| Moravskoslezský | 133 | 138,5 | 0,96 | 0,96 | 0,91 | 1,00 |

- C25: vykázaný tým u 87,8 % operovaných a 64,6 % neoperovaných ve stadiích I–III (2023–2024).
- ✓ C34: chí-kvadrát rozdílů po očištění o věk a stadium 212,6 při 13 stupních volnosti (hranice pro p < 0,01 je 27,7)
- C34: korelace krajských poměrů mezi lety 2021–2022 a 2023–2024 je 0,83.

| Kraj | Skutečně | Očekáváno | Poměr | Poměr po přidání přidružených nemocí | 2021–2022 | 2023–2024 |
|---|---|---|---|---|---|---|
| Praha | 481 | 412,2 | 1,17 | 1,17 | 1,15 | 1,18 |
| Středočeský | 476 | 476,7 | 1,00 | 1,00 | 0,98 | 1,02 |
| Jihočeský | 232 | 212,1 | 1,09 | 1,09 | 1,07 | 1,11 |
| Plzeňský | 149 | 184,9 | 0,81 | 0,81 | 0,69 | 0,92 |
| Karlovarský | 81 | 114,6 | 0,71 | 0,71 | 0,65 | 0,76 |
| Ústecký | 379 | 428,6 | 0,88 | 0,89 | 0,95 | 0,84 |
| Liberecký | 183 | 206,5 | 0,89 | 0,88 | 0,83 | 0,94 |
| Královéhradecký | 316 | 223,7 | 1,41 | 1,41 | 1,42 | 1,40 |
| Pardubický | 172 | 160,5 | 1,07 | 1,08 | 1,06 | 1,07 |
| Vysočina | 117 | 130,4 | 0,90 | 0,88 | 0,83 | 0,96 |
| Jihomoravský | 286 | 334,5 | 0,86 | 0,85 | 0,91 | 0,81 |
| Olomoucký | 243 | 197,2 | 1,23 | 1,22 | 1,17 | 1,29 |
| Zlínský | 145 | 145,2 | 1,00 | 0,99 | 1,06 | 0,96 |
| Moravskoslezský | 319 | 352,0 | 0,91 | 0,91 | 1,00 | 0,83 |

- C34: vykázaný tým u 88,9 % operovaných a 64,1 % neoperovaných ve stadiích I–III (2023–2024).

## 10. Úmrtí po operaci

- ✓ C25: operaci zapsanou až po úmrtí má 1 z 4601 operovaných (chyba propojení registrů, z výpočtu úmrtí vynecháno)
  - C25 2018: 27 z 348 zemřelo do 90 dnů (7,8 %), nejpozdější úmrtí v datech 2424 dní od diagnózy
  - C25 2019: 26 z 369 zemřelo do 90 dnů (7,0 %), nejpozdější úmrtí v datech 2009 dní od diagnózy
  - C25 2020: 35 z 377 zemřelo do 90 dnů (9,3 %), nejpozdější úmrtí v datech 1798 dní od diagnózy
  - C25 2021: 19 z 349 zemřelo do 90 dnů (5,4 %), nejpozdější úmrtí v datech 1243 dní od diagnózy
  - C25 2022: 35 z 383 zemřelo do 90 dnů (9,1 %), nejpozdější úmrtí v datech 1020 dní od diagnózy
  - C25 2023: 35 z 427 zemřelo do 90 dnů (8,2 %), nejpozdější úmrtí v datech 685 dní od diagnózy
  - C25 2024: 20 z 463 zemřelo do 90 dnů (4,3 %), nejpozdější úmrtí v datech 357 dní od diagnózy
- ✓ C34: operaci zapsanou až po úmrtí má 6 z 12143 operovaných (chyba propojení registrů, z výpočtu úmrtí vynecháno)
  - C34 2018: 39 z 914 zemřelo do 90 dnů (4,3 %), nejpozdější úmrtí v datech 2494 dní od diagnózy
  - C34 2019: 40 z 1044 zemřelo do 90 dnů (3,8 %), nejpozdější úmrtí v datech 2184 dní od diagnózy
  - C34 2020: 48 z 921 zemřelo do 90 dnů (5,2 %), nejpozdější úmrtí v datech 1717 dní od diagnózy
  - C34 2021: 44 z 804 zemřelo do 90 dnů (5,5 %), nejpozdější úmrtí v datech 1348 dní od diagnózy
  - C34 2022: 38 z 904 zemřelo do 90 dnů (4,2 %), nejpozdější úmrtí v datech 1045 dní od diagnózy
  - C34 2023: 25 z 922 zemřelo do 90 dnů (2,7 %), nejpozdější úmrtí v datech 700 dní od diagnózy
  - C34 2024: 25 z 837 zemřelo do 90 dnů (3,0 %), nejpozdější úmrtí v datech 311 dní od diagnózy

Rok 2024 se nezveřejňuje: sledování úmrtí u posledních diagnóz nemusí být úplné.
