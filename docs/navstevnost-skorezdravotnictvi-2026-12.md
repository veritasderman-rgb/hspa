# Návštěvnost skorezdravotnictvi.cz (13. 6. – 13. 12. 2026)

Podklad: tři zdroje stažené ručně 13. 12. 2026 v rámci srovnání všech Josefových webů (dashboard „Návštěvnost
webů – 6 měsíců“ v Claude):

| Zdroj | Co měří | Kde |
| --- | --- | --- |
| Vercel Web Analytics | návštěvníci a zobrazení bez cookies | projekt `hspa` (obě domény) |
| Google Search Console | kliky a zobrazení ve výsledcích Googlu | doménová služba `skorezdravotnictvi.cz`, účet josef@josefpavlovic.cz; data od 20. 7. 2026 |
| Google Analytics 4 | uživatelé, relace, zapojení | property „www.hspa-cesko.cz“ (`G-DVH1RPVTM4`), účet veritasderman@gmail.com |

Údaje o pohotovost.app jsou zvlášť v `docs/navstevnost-pohotovost-app-2026-12.md`.

## Jak číst čísla

- **Vercel – návštěvník** = anonymní otisk, který platí jeden den. Kdo přijde ve dvou dnech, započte se dvakrát.
  U půlročního období Vercel zaokrouhluje na celé měsíce, tabulky stránek, zdrojů a zemí proto pokrývají
  1. 6. – 13. 12. Součty jsou přepočtené na 13. 6. – 13. 12.
- **GA4** běží s Consent Mode v2 a výchozím stavem „denied“ (`src/analytics.js`). Plně měří jen ty, kdo souhlasili,
  proto je GA níž než Vercel.
- **Míra zapojení (GA4)** = podíl relací delších než 10 s, s konverzí nebo s aspoň dvěma stránkami.

## Data

### Souhrn

| Zdroj | Ukazatel | Hodnota | Období |
| --- | --- | ---: | --- |
| Vercel | návštěvníci | 5 713 | 13. 6. – 13. 12. |
| Vercel | zobrazení stránek | 9 826 | 13. 6. – 13. 12. |
| Vercel | stránek na návštěvníka | 1,72 | 13. 6. – 13. 12. |
| Vercel | okamžité opuštění | 79 % | 1. 6. – 13. 12. |
| Search Console | kliky | 377 | 20. 7. – 11. 12. |
| Search Console | zobrazení ve výsledcích | 15 682 | 20. 7. – 11. 12. |
| Search Console | CTR | 2,4 % | 20. 7. – 11. 12. |
| Search Console | průměrná pozice | 7,6 | 20. 7. – 11. 12. |
| Search Console | různých dotazů | 516 | 20. 7. – 11. 12. |
| GA4 | uživatelé | 3 884 | 13. 6. – 13. 12. |
| GA4 | relace | 5 301 | 13. 6. – 13. 12. |
| GA4 | míra zapojení | 40,9 % | 13. 6. – 13. 12. |
| GA4 | zobrazení | 7 443 | 13. 6. – 13. 12. |

### Po měsících

| Měsíc | Vercel návštěvníci | Vercel zobrazení | GA4 uživatelé | GA4 relace | GA4 zapojení |
| --- | ---: | ---: | ---: | ---: | ---: |
| červen (od 13. 6.) | 860 | 1 533 | 670 | 800 | 39,0 % |
| červenec | 820 | 1 748 | 382 | 601 | 52,1 % |
| srpen | 657 | 1 088 | 354 | 491 | 49,3 % |
| září | 559 | 887 | 373 | 492 | 43,1 % |
| říjen | 682 | 1 253 | 455 | 736 | 51,9 % |
| listopad | 1 000 | 1 676 | 755 | 985 | 41,2 % |
| prosinec (do 13. 12.) | 1 136 | 1 641 | 1 066 | 1 196 | 25,3 % |

### Search Console po týdnech (kliky / zobrazení)

| Týden od | Kliky | Zobrazení | | Týden od | Kliky | Zobrazení |
| --- | ---: | ---: | --- | --- | ---: | ---: |
| 20. 7. | 3 | 60 | | 5. 10. | 24 | 409 |
| 27. 7. | 4 | 78 | | 12. 10. | 17 | 417 |
| 3. 8. | 4 | 75 | | 19. 10. | 16 | 376 |
| 10. 8. | 2 | 113 | | 26. 10. | 18 | 331 |
| 17. 8. | 3 | 195 | | 2. 11. | 13 | 573 |
| 24. 8. | 3 | 15 | | 9. 11. | 22 | 798 |
| 31. 8. | 4 | 42 | | 16. 11. | 40 | 1 697 |
| 7. 9. | 0 | 39 | | 23. 11. | 32 | 2 524 |
| 14. 9. | 2 | 49 | | 30. 11. | 66 | 3 772 |
| 21. 9. | 2 | 44 | | 7. 12. (do 11. 12.) | 86 | 3 632 |
| 28. 9. | 16 | 443 | | | | |

Za poslední 4 týdny (16. 11. – 11. 12.) 224 kliků a 11 625 zobrazení.

### Stránky v Googlu podle kliků (Search Console)

| Stránka | Kliky | Zobrazení | CTR | Pozice |
| --- | ---: | ---: | ---: | ---: |
| /clanek-institut-verejneho-zdravi | 46 | 556 | 8,3 % | 4,0 |
| / | 41 | 350 | 11,7 % | 8,2 |
| /clanek-cerny-kasel-2024-epidemie | 35 | 646 | 5,4 % | 5,0 |
| /clanek-pohlavni-nemoci-2025 | 27 | 631 | 4,3 % | 4,4 |
| /clanek-preskripce-praktici-2026 | 23 | 1 177 | 2,0 % | 5,3 |
| /clanek-dostupnost-radioterapie-2026 | 14 | 396 | 3,5 % | 5,6 |
| /clanek-benzodiazepiny-seniori | 13 | 277 | 4,7 % | 7,3 |
| /pojistenci | 8 | 205 | 3,9 % | 4,1 |
| /clanek-nelekari-kompetence-novely-2026 | 8 | 79 | 10,1 % | 3,6 |
| /clanek-detska-psychiatrie-krize | 7 | 119 | 5,9 % | 4,1 |
| /poplatky | 6 | 1 156 | 0,5 % | 5,8 |
| /clanek-centralizace-chirurgie-2027 | 6 | 179 | 3,4 % | 5,1 |
| /pohotovost-beroun | 5 | 177 | 2,8 % | 8,6 |
| /clanek-ockovani-lekarny-poslanecky-navrh-2026 | 5 | 67 | 7,5 % | 2,4 |
| /clanek-strategie-antibiotika-2026-2032 | 5 | 59 | 8,5 % | 4,4 |

### Dotazy s nejvíc zobrazeními (Search Console)

| Dotaz | Kliky | Zobrazení | Pozice |
| --- | ---: | ---: | ---: |
| shnu | 0 | 180 | 5,5 |
| pohotovost olomouc | 0 | 145 | 12,2 |
| stahování zdravotnických systémů | 0 | 128 | 63,0 |
| pohotovost beroun | 2 | 85 | 9,5 |
| pohotovost bruntál | 0 | 83 | 10,5 |
| pohotovost blansko | 0 | 78 | 10,9 |
| urgentní příjem olomouc | 0 | 70 | 11,1 |
| pohotovost | 0 | 59 | 11,8 |
| zubní pohotovost louny | 1 | 57 | 11,3 |
| syfilis na čtyři | 0 | 48 | 9,1 |

Další dotazy s několika desítkami zobrazení: „černý kašel aktuálně 2026“ (37, pozice 10,8), „zdraví 2035“ (35, 5,5),
„čekací doba na operaci kyčelního kloubu 2026“ (33, 7,4).

### Kanály (GA4)

| Kanál | Relace | Zapojené relace | Zapojení | Prům. čas |
| --- | ---: | ---: | ---: | --- |
| Direct | 2 435 | 638 | 26,2 % | 43 s |
| Organic Search | 1 027 | 688 | 67,0 % | 2 min 06 s |
| Organic Social | 823 | 314 | 38,2 % | 12 s |
| Paid Social | 426 | 157 | 36,9 % | 8 s |
| Email | 244 | 146 | 59,8 % | 2 min 13 s |
| Referral | 187 | 136 | 72,7 % | 1 min 31 s |
| AI Assistant | 108 | 65 | 60,2 % | 1 min 33 s |
| Unassigned | 68 | 25 | 36,8 % | 1 min 05 s |

### Země (GA4)

| Země | Uživatelé | Zapojené relace | Zapojení |
| --- | ---: | ---: | ---: |
| Česko | 1 678 | 1 725 | 58,3 % |
| USA | 895 | 171 | 19,0 % |
| Singapur | 551 | 1 | 0,2 % |
| Irsko | 124 | 55 | 44,0 % |
| Švédsko | 112 | 43 | 38,4 % |
| Čína | 75 | 2 | 2,7 % |
| Brazílie | 47 | 2 | 4,3 % |
| Německo | 45 | 21 | 30,9 % |

V prosinci (1.–13. 12.) je ze Singapuru 496 z 1 066 uživatelů.

### Nejnavštěvovanější stránky a zdroje (Vercel, 1. 6. – 13. 12.)

| Stránka | Návštěvníci | Zobrazení |
| --- | ---: | ---: |
| / | 1 959 | 2 545 |
| /indicator | 309 | 466 |
| /clanek-institut-verejneho-zdravi | 224 | 281 |
| /jak-funguje | 198 | 288 |
| /clanky | 194 | 309 |
| /clanek-protidrogova-dusevni-politika-mz-2026 | 193 | 256 |
| /vyhlaska | 157 | 228 |
| /strategie | 129 | 268 |
| /tyden | 125 | 171 |
| /o-projektu | 122 | 159 |

| Odkazující web | Návštěvníci |
| --- | ---: |
| google.com | 1 088 |
| m.facebook.com | 596 |
| facebook.com | 480 |
| bing.com | 128 |
| newsletter přes Brevo (sendibm3.com) | 111 |
| search.seznam.cz | 92 |
| l.instagram.com | 44 |
| l.facebook.com | 37 |

### Domény (GA4, zobrazení podle hostitele)

| Hostitel | Zobrazení |
| --- | ---: |
| www.skorezdravotnictvi.cz | 5 966 |
| www.hspa-cesko.cz | 1 459 |
| www.pohotovost.app | 7 |
| náhledy Vercelu a Google Translate | 11 |

## Co data říkají

1. **Web roste v Googlu, ne jinde.** V létě 0–4 kliky z vyhledávání týdně, v posledních dvou týdnech 66 a 86.
   Za poslední 4 týdny je to 224 z celkových 377. Návštěvníků podle Vercelu přitom měsíčně přibývá jen mírně (820 v červenci, 1 136 za půl
   prosince).
2. **Prosincový skok v GA4 je hlavně falešný.** 496 z 1 066 prosincových uživatelů je ze Singapuru a celá
   singapurská návštěvnost za půl roku má jedinou zapojenou relaci. Proto i zapojení v prosinci spadlo na 25 %.
   Podobně se chovají USA (19 %), Čína a Brazílie.
3. **Skutečné publikum je české**: 1 678 uživatelů s 58% zapojením.
4. **Nejlepší návštěvníci přicházejí z vyhledávání a z newsletteru.** Organic Search 67 % zapojených relací a přes
   dvě minuty, e-mail 60 % a přes dvě minuty. Direct má jen 26 % – tam se schovávají roboti.
5. **Placené a organické sociální sítě přivádějí lidi, kteří hned odcházejí.** Paid Social 8 s, Organic Social
   12 s průměrného zapojení. Facebook podle Vercelu přivedl přes 1 100 návštěvníků, ale málokdo z nich čte dál.
6. **Google odměňuje vysvětlující články s rokem a aktuálním tématem.** Institut veřejného zdraví, černý kašel,
   pohlavní nemoci, preskripce praktiků, radioterapie, kompetence nelékařů.
7. **Dvě stránky mají hodně zobrazení a málo kliků.** /poplatky (1 156 zobrazení, CTR 0,5 %) a
   /clanek-preskripce-praktici-2026 (1 177 zobrazení, CTR 2 %). Obě jsou přitom na 5.–6. pozici, kde se dá čekat
   CTR kolem 5 %.
8. **Úvodní stránka má nejvíc návštěv a 79 % lidí odchází po jedné stránce** (číslo za celý web).
9. **Stará doména pořád žije.** www.hspa-cesko.cz má 1 459 zobrazení. Kanonický odkaz míří na
   skorezdravotnictvi.cz, takže Google stránky nezdvojuje (Search Console hlásí „Alternativní stránka se správnou
   kanonickou značkou“), ale lidé a odkazy pořád chodí na starou adresu.
10. **Dotazy na pohotovosti** (Olomouc, Beroun, Bruntál, Blansko) mají stovky zobrazení kolem 10.–12. pozice.
    Po přesunu na pohotovost.app a přesměrování 301 by se tahle návštěvnost měla přestěhovat tam.

## Doporučení

### Rychlé výhry (1–2 hodiny)

1. **Přepsat titulek a popisek /poplatky.** V Search Console vyfiltrovat stránku /poplatky → Dotazy a titulek
   postavit ze slov, kterými lidé hledají. Pravděpodobně chybí rok a konkrétní otázka, např. „Poplatky u lékaře
   2026: co smí lékař chtít a co ne“. Za 4 týdny porovnat CTR.
2. **Totéž u /clanek-preskripce-praktici-2026.** Dnešní titulek „Konec obíhání kvůli receptu…“ je novinový.
   Hledá se spíš „praktický lékař předepisování léků 2026“, „preskripční omezení E praktik“. Novinový titulek nechat
   v `h1`, do `<title>` dát hledaná slova.
3. **Zjistit, co je „shnu“.** 180 zobrazení na 5. pozici a žádný klik. Pokud jde o zkratku z dat webu, doplnit na
   stránku srozumitelné vysvětlení a zkratku dát do titulku nebo do glosáře.
4. **Propojit Search Console s GA4** (GA → Správce → Propojení služeb → Search Console). GA to samo navrhuje
   a dotazy pak budou vidět vedle chování návštěvníků.

### Obsah

5. **Psát na témata, na která už Google web zkouší ukazovat.** Každé jako samostatný vysvětlující článek s rokem
   v titulku:
   - úhradová vyhláška 2027,
   - čekací doby na operaci kyčle a kolena 2026,
   - Zdraví 2035 – co se plní (stránka `zdravi-2035.html` existuje, chybí k ní vysvětlující článek),
   - kompetence praktické sestry 2026.
6. **Úvodní stránka má posílat dál.** Nahoru přihlášení k newsletteru a 3–4 nejčtenější články, na pás „Hlasy“,
   „Ochrana zdraví“ a „Kauzovník“ odkaz přímo z první obrazovky. Cíl: okamžité opuštění pod 70 %.
7. **Ke každému článku blok „Čtěte dál“ se dvěma souvisejícími články** stejného tématu.

### Kampaně a newsletter

8. **Placenou kampaň na newsletter (Meta, Google Ads) neposílat na úvodní stránku.** Udělat cílovou stránku „Proč
   odebírat Skóre zdravotnictví“ s ukázkou posledního čísla a formulářem nahoře. Kampaň vyhodnocovat podle počtu
   přihlášených, ne podle návštěv: dnešní placený provoz má 8 s zapojení.
9. **Newsletter funguje, držet pravidelnost.** E-mail má druhé nejlepší zapojení ze všech kanálů.

### Technické

10. **Přesměrovat hspa-cesko.cz 301 na skorezdravotnictvi.cz** (Vercel → Domains → Redirect to). Kanonické odkazy
    stačí pro Google, ale přesměrování sjednotí návštěvy, odkazy i GA.
11. **Projít neindexované stránky v Search Console** (Stránky → Proč nejsou indexované). 13. 12. bylo indexováno 279
    stránek a 326 ne. Z toho 39 „procházeno, ale neindexováno“ a 51 „blokováno v robots.txt“ – ověřit, že mezi nimi
    nejsou články, které indexované být mají.
12. **Filtrovat roboty v GA4.** Pro vyhodnocení vytvořit porovnání „bez Singapuru, Číny a Brazílie“. Případně
    ve Vercel Firewallu zkontrolovat, odkud singapurský provoz chodí.
13. **Sjednotit značku v titulcích.** Titulky končí „· HSPA Monitor“, doména a newsletter se jmenují Skóre
    zdravotnictví. Ve výsledcích Google je vidět jen titulek, takže čtenář nepozná, že jde o stejný web.

### Kdy vyhodnotit

Za 6 týdnů (konec ledna 2027): CTR u /poplatky a preskripce, kliky z Google za 4 týdny (výchozí 224),
počet odběratelů newsletteru po kampani a podíl Singapuru v GA4.
