# Nové datové zdroje: rešerše 25. 12. 2026

Podklad pro výběr dalších indikátorů. Nic z toho zatím není napojené. U zdrojů označených NEOVĚŘENO nikdo neviděl data, před použitím je nutné je otevřít.

## Co vzít první

1. Eurostat EU-SILC 2025, modul zdraví (`ilc_hch*`): obezita, kouření, pohyb, finanční zátěž léky. Jiná metodika než EHIS, vést jako novou řadu.
2. OECD PaRIS: web používá jeden ukazatel z deseti.
3. ECDC ERVISS: týdenní respirační data na `ochrana-zdravi.html`.
4. ČSÚ EHIS 2025 místo hodnot z roku 2019.
5. ČSÚ OBY04BOR (naděje dožití po ORP), OBY04ZEM02B/03B (týdenní zemřelí), SZB07 a SZB09 (sociální služby, příspěvek na péči).
6. KZP: nové sady mrtvice (`cmp2026`) a infarktu (`aim2026`), nová metodika, nové řady.
7. ÚZIS níž.

## ÚZIS: adresář datanzis.uzis.gov.cz

Přečteno v prohlížeči 25. 12. 2026: 215 souborů CSV mimo archiv, 101 s datem od 1. 11. 2026. Z cloudu server spojení resetuje. Staré adresy na data.mzcr.cz vracejí u čtyř screeningů 404, jinde kopie z října 2025.

Sady, které web zatím nevyužívá: NR-06-44 denní úmrtí ARI/ILI, NR-06-33 denní úmrtí podle příčin, NR-06-40 předčasná úmrtí po krajích, NR-06-41 úmrtnost po okresech, NR-04-76 polymorbidita po okresech, NR-17-06 dopravní úrazy po okresech, NR-04-21 a NR-04-38 migrace pacientů, NR-08-20 až 40 onkologičtí pacienti, OIS-01-14/15 infarkt a mrtvice, OIS-05-04 péče před smrtí, PPS-08-04 prohlídky podle kapitace praktika, NR-28-06 očkování HPV, NR-33-01 dárci krve, PPS-09-01 screening zraku, PPS-08-07 aneurysma aorty, NR-04-90 až 92 lázeňská péče.

## Hygiena

Geoportál MZd nemá jinou tematickou službu než ARI, ILI, koupací vody a tábory. Letní tábory: výsledky kontrol vydává ministerstvo jako PDF ([závěrečná zpráva 2026](https://mzd.gov.cz/wp-content/uploads/2026/09/Zaverecna-zprava-2026.pdf)). Weby 14 krajských hygienických stanic nejsou prověřené.

## Rešerše nových zdrojů: ČSÚ, území, determinanty zdraví (25. 12. 2026)

Poznámky k ověření
- "ANO" = soubor nebo endpoint jsem stáhl a viděl data. "ČÁSTEČNĚ" = viděl jsem jen katalog, úvodní část nebo popis. "NEOVĚŘENO" = nedostal jsem se k datům.
- Katalog DataStat: https://data.csu.gov.cz/api/katalog/v1/sady (1 128 sad; úrovně území čtu z pole urovneTypUzemi).
- CSV ČSÚ: https://data.csu.gov.cz/opendata/sady/<KOD>/distribuce/csv. Některé soubory jsou obrovské (OBY04BOR cca 985 MB, SZB07 cca 1,1 GB, OBY04PRIC10 cca 2,8 GB, OBY04C přes 670 MB). Fetcher musí číst proudem, nebo použít výběry. Stažení jsem u nich přerušil, hodnoty jsou z načtené části.
- Licence: u portálů měst a krajů beru údaj z jejich DCAT katalogu. Licenci ČSÚ, ČHMÚ a Monitoru jsem v této rešerši neověřil.
- Limit 50 webových volání jsem překročil (odhadem 70 až 90 mimo API katalogů), hlavně kvůli zkoušení domén krajů a stránkování portálu Plzně.

### Zdroje

| Zdroj | Co obsahuje (co jsem viděl) | URL | Formát | Území | Roky a frekvence | Ověřeno | Indikátor nebo stránka | Pracnost | Hodnota |
|---|---|---|---|---|---|---|---|---|---|
| ČSÚ EHIS 2025 (vydáno 8. 12. 2026) | 10 065 respondentů; zdraví, omezení, deprese, BMI, kouření, neuspokojená péče; třídění věk, pohlaví, vzdělání, příjem. Neuspokojená potřeba péče kvůli objednací době 14,5 % (muži 11,3, ženy 17,3); obezita 21 %, nadváha 39 % | https://csu.gov.cz/produkty/temer-tri-ctvrtiny-obyvatel-ceska-povazuji-sve-zdravi-za-dobre ; publikace https://csu.gov.cz/docs/107508/c1e598c4-965c-a37e-7823-1ebecca2b0d6/26100026.pdf ; tabulka o výběru https://csu.gov.cz/docs/107508/40f8b4b8-f602-916c-0206-92cff37eec22/26100026tab.pdf | PDF (kód publikace 261000-26) | jen ČR; v tabulce o výběru kraje nejsou | 2014, 2019, 2025 | ANO (PDF); strojově čitelné tabulky jsem nenašel | Aktualizace obezita, kouření, BMI, čekací doby; nové: deprese, omezení v běžných činnostech, neuspokojená péče podle příjmu a vzdělání | M | 5 |
| OBY04BOR úmrtnostní tabulky SO ORP | naděje dožití a počty po věku a pohlaví; Cheb muži 2021-25: 74,4 roku | .../sady/OBY04BOR/distribuce/csv | CSV | ORP + Praha | pětiletá období 2003-2007 až 2021-2025; ročně; soubor z 29. 5. 2026 | ANO | Mapa naděje dožití po ORP na kraje.html (web má jen okresy) | M | 5 |
| OBY04BO úmrtnostní tabulky okresů | okresní e0 | .../sady/OBY04BO/distribuce/csv | CSV | okres | pětiletá období | ČÁSTEČNĚ (web už používá výběr OBY04BOT01) | Doplnit střední délku dožití v 65 letech po okresech | S | 3 |
| OBY04C zemřelí podle příčin | Benešov 2025 celkem 1 055 zemřelých | .../sady/OBY04C/distribuce/csv | CSV | ČR, kraj, okres, ORP | 2000-2025; ročně; definice 19. 8. 2026 | ANO (část souboru) | Okresní mortalita (KVN, onko, sebevraždy), hrubé míry za 5 let; už v plánu krajů jako třída B | L | 4 |
| OBY04K podíl zemřelých podle příčin | Karlovy Vary 2025: novotvary 24,9 % | .../sady/OBY04K/distribuce/csv (9,6 MB) | CSV | ČR až okres, ORP | 2000-2025; ročně; soubor z 11. 12. 2026 | ANO | Levný první okresní pohled na příčiny (podíl, ne míra) | S | 3 |
| OBY04PRIC01-10 příčiny podle čtyřmístných MKN | např. vnější příčiny, pády, otravy | .../sady/OBY04PRIC10/distribuce/csv | CSV | ČR, region, kraj | od 2001; ročně; definice 2. 11. 2026 | ANO (začátek) | Pády seniorů, otravy, sebevraždy po krajích | M | 3 |
| OBY04ZEM02B a ZEM03B týdenní zemřelí | týden 40/2026 v ČR: 2 019 zemřelých | .../sady/OBY04ZEM02B/distribuce/csv (24 MB), OBY04ZEM03B (143 MB) | CSV | ČR, kraj | 2005 resp. 2011 až 2026; průběžně; soubory z 11. a 16. 12. 2026. Nahrazují ZEM02/03 | ANO | Nadúmrtnost vedle ARI/ILI a veder na ochrana-zdravi.html | M | 5 |
| SZB07 zařízení sociálních služeb | počet zařízení a míst podle druhu; Cheb 2025: sociální poradny 5 | .../sady/SZB07/distribuce/csv | CSV | ČR, kraj, ORP, obec | od 2007 do 2025; ročně; soubor z 4. 11. 2026 | ANO (část) | Dostupnost domovů pro seniory a se zvláštním režimem na 1 000 obyvatel 65+ po ORP; kalkulačka péče 2035 | M | 5 |
| SZB09 příspěvek na péči | příjemci podle stupně, věku, pohlaví; Karlovarský kraj 2025: 10 720 | .../sady/SZB09/distribuce/csv (3,3 MB) | CSV | ČR, kraj | 2014-2025; ročně; soubor z 23. 7. 2026 | ANO | Krajský rozpad k prispevek_na_peci_prijemci | S | 4 |
| SZB02 dávky SSP a pěstounské péče | hodnota a počty dávek | .../sady/SZB02/distribuce/csv | CSV | ČR, kraj, okres | 2006-2025; soubor z 1. 8. 2026 | ANO | Chudobní proxy po okresech | S | 2 |
| KRI05 nehody | okres Cheb 2025: 691 nehod, 4 usmrcení, 66 pod vlivem alkoholu | .../sady/KRI05/distribuce/csv (0,9 MB) | CSV | ČR, kraj, okres | 2016-2025; ročně; soubor z 7. 9. 2026 | ANO | Nový indikátor úmrtí a těžkých zranění na 100 tis. po okresech | S | 4 |
| KRI10-KRI16 kriminalita | registrovaná kriminalita | .../sady/KRI11/distribuce/csv | CSV | ČR, kraj | definice 10. 12. 2026 | ČÁSTEČNĚ (jen katalog) | Kontext bezpečí | S | 1 |
| ZDR10-ZDR18 pracovní neschopnost a úrazy | případy a příčiny podle odvětví | .../sady/ZDR10/distribuce/csv (11 MB) | CSV | ČR | ZDR10 2015-2025; roční a pololetní | ANO | Rozšíření docasna_pracovni_neschopnost_pct o příčiny a odvětví | S | 3 |
| NEZ01 a ZAM06B nezaměstnanost | okresy; vzdělání a věk | .../sady/NEZ01/distribuce/csv | CSV | NEZ01 okres; ZAM06B kraj | definice 9-10/2026 | ČÁSTEČNĚ (katalog) | Determinanty v krajském dashboardu | S | 2 |
| Sčítání 2021 po obcích (sady SLDOB*, SLDZOB*, SLD005A) | vzdělání, ekonomická aktivita, bydlení, věk | např. .../sady/SLD005A/distribuce/csv | CSV | kraj, ORP, obec, městské části | 2021; aktualizace definic v prosinci 2026 | ČÁSTEČNĚ (katalog) | Vzdělanostní struktura ORP proti naději dožití (popisná souvislost, ne příčina) | M | 4 |
| ČHMÚ kvalita ovzduší | hodinové hodnoty stanic; 25. 12. 2026 12 UTC, soubor 469 řádků; historie OpenISKO 1969-2025 | https://opendata.chmi.cz/air_quality/recent/data/ , metadata https://opendata.chmi.cz/air_quality/recent/metadata/metadata.json , https://opendata.chmi.cz/air_quality/historical/OpenISKO_1969_2025.zip | CSV (idRegistration, startTime, idValueType, value), ZIP; popis v PDF | stanice | hodinově; historie ročně | ANO (hodinový soubor); ZIP a metadata jen výpis | Dny nad limitem PM2,5 po okresech a mapa stanic; doplněk k EEA | L | 4 |
| Monitor státní pokladny | katalog výkazů; FIN 2-12 M (plnění rozpočtu ÚSC, soubor Data_CSUIS_FINM2026.zip) | https://monitor.statnipokladna.gov.cz/api/transakcni-data | JSON katalog, data ZIP/CSV | obec, kraj (IČO) | měsíční výkazy | ČÁSTEČNĚ: katalog ano, ZIP jsem nestahoval a jeho URL neověřil | Výdaje obcí a krajů na zdravotnictví (paragrafy 35xx), prevenci a sport na obyvatele | L | 5 |
| Brno: AED v JMK | 566 záznamů s adresou a GPS (data Záchranky); katalog CC BY / "uvádět zdroj" | https://services6.arcgis.com/fUWVlHWZNxUvTUh8/arcgis/rest/services/AED_JMK/FeatureServer | ArcGIS, CSV | bod | katalog upraven 19. 12. 2026 | ANO | Vrstva AED na pohotovosti.html | S | 3 |
| Pardubický kraj: AED | 199 AED s obcí, ORP, GPS; CC0/public domain dle katalogu | https://services.arcgis.com/S6UQzkU4EoJgYA53/arcgis/rest/services/Umístění_AED_v_Pardubickém_kraji/FeatureServer | ArcGIS, CSV | bod | katalog 15. 11. 2024 | ANO | totéž | S | 2 |
| Brno: dopravní nehody | 74 099 záznamů, příčina, alkohol, následky | https://services6.arcgis.com/fUWVlHWZNxUvTUh8/arcgis/rest/services/dopravni_nehody/FeatureServer | ArcGIS, CSV | bod, městská část | 2010-2023 | ANO | Jen městský detail | M | 1 |
| Kraj Vysočina: LPS a nemocnice | LPS: 38 záznamů po pololetích (ošetření dětí a dospělých, odeslání k hospitalizaci); dále výjezdy ZZS, ambulance, operace, lůžka; CC | https://services5.arcgis.com/23U721aq9gLRVKxl/arcgis/rest/services/LPS_-_počty_ošetření_v_nemocnicích_Kraje_Vysočina_zobrazení/FeatureServer | ArcGIS | kraj (krajské nemocnice) | 2008-2026; katalog 6. 11. 2026 | ANO | Jedinečná řada vytížení pohotovosti; článek nebo box k pohotovostem | S | 4 |
| MSK: zdravotnická zařízení po obcích a dostupnost ZZS | 300 obcí, počty lékařů, nemocnic, lékáren (první záznam samé nuly, malá obec) | https://services8.arcgis.com/jfWD14yYevYeDEj7/arcgis/rest/services/zs_zss_zdrav_pocet_zarizeni/FeatureServer | ArcGIS, CSV; CC BY | obec | katalog 20. 11. 2026, referenční rok neověřen | ANO | Kontrola proti NRPZS; web už má silnější celostátní zdroj | M | 2 |

(".../" = https://data.csu.gov.cz/opendata )

### 14 krajů

Počty jsou z DCAT katalogu (/api/feed/dcat-us/1.1.json), zdravotní a sociální sady vybrány podle slov v názvu, takže obsahují i šum (dashboardy, mapy).

| Kraj | Portál | Sad celkem | Zdravotní a sociální | Jaké |
|---|---|---|---|---|
| Praha | ano, https://api.opendata.praha.eu/lod/catalog (+ Golemio) | 414 | několik (16 shod se zdravím i prostředím) | polikliniky a zdravotní střediska, sociální služby, hluk, AMS ČHMÚ, nehodovost, bonita klimatu, sportoviště. Golemio API jsem netestoval |
| Středočeský | NEOVĚŘENO (data./opendata.stredoceskykraj.cz: 502 z proxy) | - | - | - |
| Jihočeský | NEOVĚŘENO (502) | - | - | - |
| Plzeňský | ano, https://opendata.plzensky-kraj.cz (vlastní aplikace) | nezjištěno | na úvodní stránce žádné | ČÁSTEČNĚ |
| Karlovarský | NEOVĚŘENO (data.kr-karlovarsky.cz, datakv.cz: 502) | - | - | - |
| Ústecký | NEOVĚŘENO (opendata.kr-ustecky.cz: spojení resetováno) | - | - | - |
| Liberecký | NEOVĚŘENO (data./opendata.kraj-lbc.cz: chyba zabezpečeného spojení) | - | - | - |
| Královéhradecký | ano, https://www.datakhk.cz | 830 | 75 | poskytovatelé soc. služeb, lékaři, nemocnice, LPS, ZZS (část jako infografiky), výdaje kraje; CC0 u bodových vrstev |
| Pardubický | ano, https://data.pardubickykraj.cz | 144 | 45 | AED, desítky vrstev působnosti a kapacit soc. služeb, zdravotnické dotace |
| Vysočina | ano, https://data.kr-vysocina.cz | 15 | 8 | provoz krajských nemocnic, LPS, ZZS |
| Jihomoravský | ano, https://data.jmk.cz | 214 | 21 | lékárny, praktici, nemocnice, soc. služby, pohotovost (často jen webové mapy) |
| Olomoucký | NEOVĚŘENO (data./opendata.olkraj.cz: 502) | - | - | - |
| Zlínský | opendata.zlinskykraj.cz odpovídá "Přístup zakázán" | - | - | NEOVĚŘENO |
| Moravskoslezský | ano, https://data.msk.cz | 120 | 6 | zdravotnická zařízení obcí, ZZS a dojezd, soc. služby; dále nehody a ovzduší |

| Město | Portál | Sad | Zdravotní | Jaké |
|---|---|---|---|---|
| Brno | data.brno.cz | 667 | 8 | AED, sociální služby (denně obnovováno dle katalogu), BrnoCare, nehody, ovzduší, teplota povrchu, hluk 2017 |
| Ostrava | opendata.ostrava.cz (WordPress, asi 149 sad) | - | 1 nalezená | seznam sociálních služeb |
| Plzeň | opendata.plzen.eu | nezjištěno | v prvních 10 položkách žádná | ČÁSTEČNĚ, stránkování se nepodařilo projít |
| Liberec | opendata.liberec.cz | cca 14 | 0 | matrika, životní prostředí |
| Olomouc | opendata.olomouc.eu | 69 | 0 | pocitové mapy (i letní teplotní) |
| Jihlava | opendata.jihlava.cz | 52 | 0 | sportoviště, hřiště, zeleň |
| Hradec Králové, České Budějovice, Zlín, Ústí n. L., Pardubice | zkoušené domény neodpověděly (502) | - | - | NEOVĚŘENO |

### Hledáno, nenalezeno (nebo neověřeno)

- Projekce obyvatel, spotřeba potravin, alkoholu a tabáku: v katalogu DataStat žádná sada s takovým názvem. Publikace na csu.gov.cz jsem neprošel.
- Sčítání 2021, zdravotní omezení nebo neformální péče: žádná taková sada v DataStat.
- Naděje dožití podle vzdělání: v DataStat jsem ji nenašel.
- Regionální EHIS 2025: v tabulkách publikace o výběru kraje nejsou.
- Kalendář publikací ČSÚ 2027: existuje odkaz https://csu.gov.cz/pdi-ws/external/ics/pub?jazyk=en&rocnik=2027 (z vyhledávání), ale vrací mi 404. NEOVĚŘENO, zkusit v prohlížeči.
- data.gov.cz SPARQL: opakovaně 504, celostátní katalog jsem neprošel.
- MPSV data.mpsv.cz: v sekci datových sad vidím zaměstnanost, číselníky, úřední desky, statistiky; sadu o příspěvku na péči po obcích ani registr sociálních služeb jsem nenašel. Neznamená, že neexistuje.
- Policie ČR, bodová data nehod celostátně: policie.gov.cz vrací 503. NEOVĚŘENO. kriminalita.policie.gov.cz: chyba HTTP/2.
- Mapa exekucí: mapaexekuci.cz vrací 500. NEOVĚŘENO (podle tisku existuje, soubor ke stažení jsem neviděl). PAQ Research po obcích: NEOVĚŘENO.
- ČHMÚ biometeorologická předpověď a vedra: kořen opendata.chmi.cz má jen air_quality, hydrology, meteorology; meteorologii jsem neprošel. NEOVĚŘENO.
- Pyl, pitná voda po zásobovaných oblastech (IS PiVo není otevřený, viz docs/ochrana-zdravi-zdroje.md), ČŠI/MŠMT zdatnost a jídelny, CENIA, dostupnost potravin, sportoviště celostátně: NEOVĚŘENO, nedostalo se na ně.

### TOP 8

1. **EHIS 2025.** Vyšlo před necelými třemi týdny a mění čísla u obezity, kouření a zdraví. Přidává neuspokojenou péči podle příjmu a vzdělání; kraje ale nemá.
2. **Naděje dožití po ORP (OBY04BOR).** Jde o cca 200 území místo 77 okresů a řadu od 2003. Je to nejsilnější podklad pro mapu (i 3D).
3. **Týdenní zemřelí (OBY04ZEM02B/03B).** Nové sady z prosince 2026. Spojí chřipkovou sezónu a vedra s dopadem na úmrtnost.
4. **Sociální služby po obcích (SZB07) a příspěvek na péči (SZB09).** Ukážou, kde chybí kapacita dlouhodobé péče. Navazují na kalkulačku 2035.
5. **Monitor státní pokladny.** Kolik která obec a kraj dává na zdraví a prevenci. Na webu to zatím není, ale dá to nejvíc práce a data jsem ověřil jen z katalogu.
6. **Zemřelí podle příčin po okresech a ORP (OBY04C, začít OBY04K).** Řada 2000-2025. Je potřeba počítat vlastní míry a přiznat, že nejsou standardizované.
7. **Nehody po okresech (KRI05).** Malý soubor, hotový indikátor za den práce. Obsahuje i alkohol.
8. **ČHMÚ hodinové ovzduší.** Vlastní aktuální data místo jednoho ročního čísla EEA. Vyžaduje přiřazení stanic k území a agregaci.

## Rešerše: mezinárodní zdroje s daty za ČR (skorezdravotnictvi.cz)

Stav k 25. 12. 2026. Rešerše byla na pokyn ukončena dřív, neověřené části jsou označené.

Zkratky URL (dotazy jsou spustitelné, ověřené curl s UA ZdraveCesko-HSPA/1.0):
- ES = https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/
- OE = https://sdmx.oecd.org/public/rest/data/   (s hlavičkou Accept: application/vnd.sdmx.data+csv)
- GHO = https://ghoapi.azureedge.net/api/
- F = ?$filter=SpatialDim eq 'CZE' or SpatialDim eq 'EUR'

Licence: Eurostat obvykle CC BY 4.0, OECD a WHO podmínky v této rešerši NEOVĚŘENY (u WHO pozor na možné omezení NC). Ověřena je jen CC BY 4.0 u publikace Health at a Glance: Europe 2026 (v PDF) a u zpracovaných dat portálu pathogens (CESNET).

Pracnost S/M/L a hodnota 1–5 jsou můj odhad. "Prostý průměr" = vlastní nevážený výpočet ze zemí, které hlásí, nejde o oficiální průměr OECD.

### Ověřené zdroje

| Zdroj | Obsah | Dotaz | Rok CZ | CZ / srovnání | Licence | Indikátor | Prac. | Hodn. |
|---|---|---|---|---|---|---|---|---|
| Eurostat EU-SILC modul zdraví 2025 (aktualizace 16.–17. 12. 2026): BMI | BMI podle vzdělání, věku, pohlaví | ES ilc_hch10?geo=CZ&geo=EU27_2020&time=2025&sex=T&age=Y_GE18&isced11=TOTAL | 2025 | obezita 21,1 / 16,3 %; BMI 25+ 60,4 / 51,7 %; obezita ZŠ 26,0 vs VŠ 13,9 % | viz výše | novější obezita/nadváha + vzdělanostní gradient | S | 5 |
| SILC 2025: tabák, alkohol | frekvence užívání, podle chudoby | ES ilc_hch22, ilc_hch23 ?geo=CZ&geo=EU27_2020&time=2025&sex=T&age=Y_GE18&yn_arope=TOTAL | 2025 | tabák denně 18,2 / 16,8 %; alkohol denně 3,5 / 4,9 % | | kouření, frekvence pití | S | 4 |
| SILC 2025: ovoce, zelenina, pohyb | frekvence | ES ilc_hch11 (…&sex=T&isced11=TOTAL&rskpovth=TOTAL&wstatus=POP), ilc_hch07b (…&age=Y_GE18) | 2025 | ovoce aspoň 1x denně 49,4 / 59,5 % (součet 1D+GE2D); nikdy necvičí ve volnu 28,1 / 26,4 % | | ovoce, pohyb | S | 3 |
| SILC 2025: finanční zátěž péče | vysoká zátěž za lékaře, zubaře, léky | ES ilc_hch01?geo=CZ&geo=EU27_2020&time=2025&hhcomp=TOTAL&rskpovth=TOTAL&lev_diff=HIGH (chudí: rskpovth=B_60) | 2025 | léky 11,7 / 11,8 %; u chudých 27,7 / 18,7 %; zubař 12,7 / 18,0 %; lékař 3,8 / 13,5 % | | finanční dostupnost léků u chudých | S | 5 |
| SILC 2025: návštěvy lékaře | kdo za rok nebyl | ES ilc_hch03?…&time=2025&sex=T&age=Y_GE18&isced11=TOTAL&frequenc=NVR | 2025 | u praktika nebylo 12,9 / 22,9 %; u zubaře 17,7 / 40,2 % | | kontakt s primární péčí | S | 3 |
| SILC: neuspokojená potřeba u těch, kdo péči potřebovali | nová metodika od 2021 | ES hlth_silc_08b, hlth_silc_09b ?geo=CZ&geo=EU27_2020&sinceTimePeriod=2019 | 2025 | jen skupina NAD hranicí chudoby (A_60): lékař 0,4 / 3,1 %; zubař 1,0 / 5,1 %. Celek nevytažen | | doplnění unmet need. Pozor: HaaG uvádí, že v ČR a Španělsku je otázka formulována úžeji | S | 3 |
| SILC: děti | nesplněná potřeba péče u dětí | ES ilc_hch14?geo=CZ&geo=EU27_2020&time=2024&hhcomp=DCH&deg_urb=TOTAL&rskpovth=TOTAL | 2024 | lékař 2,3 / 3,2 %; zubař 3,1 / 4,0 % | | dětská dostupnost | S | 3 |
| SILC podle krajů (NUTS2) | unmet need | ES hlth_silc_08_r?geo=CZ01..CZ08&reason=TXP_TFAR_WLIST&sinceTimePeriod=2024 | 2025 | Praha 1,0 %, Jihovýchod 0,0 % | | regionální rozměr (malé hodnoty) | S | 2 |
| Eurostat úmrtnost/naděje dožití NUTS2 | | ES demo_r_mlifexp?geo=CZ01..CZ08&sex=T&age=Y_LT1; hlth_cd_asdr2?…&icd10=I20-I25&unit=RT | 2024; 2023 | e0 Praha 81,9, Severozápad 78,3; ICHS 151–222 /100 000 | | kraje.html | S | 3 |
| Eurostat týdenní a roční úmrtí NUTS3 | 14 krajů | ES demo_r_mweek3?geo=CZ010&geo=CZ041&sex=T&age=TOTAL&sinceTimePeriod=2026-W40; demo_r_magec3 | 2026-W40 ověřeno (katalog do W44); 2024 | Praha W40: 221 úmrtí | | rychlý krajský monitoring | M | 3 |
| Eurostat nadúmrtnost měsíčně | | ES demo_mexrt?geo=CZ&geo=EU27_2020&sinceTimePeriod=2026-06 | 9/2026 | −1,3 / 3,0 % | | čerstvější než roční nadúmrtnost | S | 4 |
| Eurostat zdravotnické účty | | ES hlth_sha11_hf?geo=CZ&geo=EU27_2020&unit=PC_GDP&icha11_hf=TOT_HF (přímé platby: unit=PC_CHE&icha11_hf=HF3) | 2025 (EU 2024) | 8,94 / 10,16 % HDP; přímé platby 13,57 / 15,06 % | | rok 2025 už je k dispozici | S | 3 |
| Eurostat JIP | lůžka a obložnost | ES hlth_rs_bdsicu, hlth_co_icubedoc ?geo=CZ | 2024 | 44,5 lůžek pro dospělé /100 000; obložnost 62,1 %, žádný den nad 80 % | | mezinárodní kotva k obložnosti | S | 3 |
| OECD PaRIS | 10+ PROM/PREM indikátorů primární péče; web má jen 1 | OE OECD.ELS.HD,DSD_PARIS@DF_PARIS,1.0/all | 2023–24 | chronici: důvěra v systém 54 %, koordinace 70 %, sebeřízení 68 %, dobré celkové zdraví 63 %, péče na člověka 90 %, kvalita 96 % (HaaG: EU11 86 %) | | 5–6 nových indikátorů | S | 5 |
| OECD HCQO integrovaná péče | rok po CMP a srdečním selhání | OE OECD.ELS.HD,DSD_HCQO@DF_IC,2.1/all | 2022 | HaaG: jednoroční mortalita po CMP přes 20 %, po selhání přes 28 % (patří k nejhorším); rehospitalizace po CMP z jiných příčin přes 29 % | CC BY 4.0 (HaaG) | 2–3 indikátory | M | 5 |
| OECD HCQO akutní péče | 30denní mortalita s navázáním na úmrtí mimo nemocnici | …DF_AC,2.1/all | 2023 | kód MORTAMIO 8,7 / prostý průměr 8,3; MORTISTO 12,4 / 11,3; MORTHSTO 31,9 / 28,9 (popisky kódů ověřit v číselníku) | | doplnění vedle nemocniční mortality z ÚZIS | S | 4 |
| OECD HCQO konec života, preskripce | místo úmrtí, ATB, opioidy | …DF_EOLC,2.1/all; …DF_PIPC,2.1/all | 2023 | EOLC MORTHOSP 42,1 / 45,0 (popisky NEOVĚŘENY); PIPC PRABCQDD 17,3 / 15,5 | | konec života, preskripce ATB | M | 3 |
| OECD vaping | pravidelní uživatelé 15+ | OE OECD.ELS.HD,DSD_HEALTH_LVNG@DF_HEALTH_LVNG_VP,1.0/all | 2024 | 13,9 % / prostý průměr 6,6 % (21 zemí); HaaG: 15–24 let 25 % / EU 10,6 % | | e-cigarety dospělých (web má jen děti) | S | 5 |
| OECD regiony (14 krajů) | zdraví, úmrtnost, lékaři, lůžka | OE OECD.CFE.EDS,DSD_REG_HEALTH@DF_STATUS,2.5/all (dále DF_RISK, DF_CARE, DF_CARE_AGEING) | 2024 | Karlovarský vs Praha: e0 78,8 / 81,7; lékaři 4,46 / 8,24 na 1 000; hrubá úmrtnost na dýchací nemoci 93,8 / 59,5 na 100 000 | | krajský dashboard | M | 4 |
| OECD/EK Health at a Glance: Europe 2026 (CC BY 4.0) | digitalizace, AMR, PaRIS, aj. | https://health.ec.europa.eu/document/download/62c458ad-f0d6-4460-80be-c3b023473cab_en?filename=2026_healthatglance_rep_en.pdf | dle kapitol | spotřeba ATB (komunita + nemocnice) 16,8 DDD / EU27 18,9 | CC BY 4.0 | zdroj pro články | S | 4 |
| WHO GHO hypertenze (model NCD-RisC) | diagnóza, léčba, kontrola 30–79 | GHO NCD_HYP_CONTROL_A F (_DIAGNOSIS_A, _TREATMENT_A) | 2019 | kontrola 35,5 / EUR 26,1 %; diagnóza 73,1 / 66,1; léčba 62,7 / 52,9 | NEOVĚŘENO | srovnání k indikátoru z 2017 | S | 4 |
| WHO GHO UHC a IHR | index pokrytí, kapacity IHR | GHO UHC_INDEX_REPORTED F; UHC_SCI_NCD; SDGIHR2021 | 2023; 2025 | UHC 83 / 82; NCD 60 / 61; IHR 71 / 74 | NEOVĚŘENO | připravenost na hrozby | S | 3 |
| WHO GHO pohyb, obezita dětí, AWaRe | | GHO NCD_PAA F; PHYSICALACTIVITY_ADO_PREV_7DAY; NCD_BMI_PLUS2C; GLASSAMC_AWARE | 2022; 2025; 2024; 2022 | nedostatek pohybu 23,4 / 25,0 %; děti aktivní denně 19,4 / 17,1 %; obezita 5–19 let 6,0 / 8,0 %; Access 60,1 % | NEOVĚŘENO | dětský pohyb | S | 2 |
| ECDC ERVISS (GitHub CSV) | týdenní ILI/ARI, pozitivita, varianty | https://raw.githubusercontent.com/EU-ECDC/Respiratory_viruses_weekly_data/main/data/ILIARIRates.csv (dále sentinelTestsDetectionsPositivity, nonSentinelTestsDetections, variants) | 2026-W51 | ILI 89,6 /100 000 (65+ 31,3); XFG 72,7 % (W49) | NEOVĚŘENO | týdenní sezónní graf v ochraně zdraví | S | 5 |
| ECDC Surveillance Atlas, další nemoci | VHC, KE, WNF, shigelóza | https://atlas.ecdc.europa.eu/public/AtlasService/rest/GetMeasureResultsForTimeUnitAndGeoRegion?measureId=1286347&timeUnit=Y&geoCode=CZ | 2025 | akutní VHC 138 případů; KE 706; shigelóza 116 | NEOVĚŘENO | hepatitida C | S | 2 |
| Portál pathogens (CESNET), odpadní vody SZÚ | mapa ArcGIS, odkaz na program SZÚ | https://pathogens.vm.cesnet.cz/en/dashboards/wastewater-monitoring/ (mapa https://arcg.is/PyKSy1) | datum dat NEOVĚŘENO | hodnotu se nepodařilo načíst, stažení na stránce není | CC BY 4.0 zpracovaná data, zdroj má vlastní | ověřit u SZÚ / ArcGIS vrstvu | M | 3 |

### Česko nehlásí (nebo v datech chybí)

1. **Čekací doby (OECD DF_WAITING)**: OE OECD.ELS.HD,DSD_HEALTH_PROC@DF_WAITING,1.2/all?startPeriod=2020 vrací 25 zemí (včetně HUN, POL, SVN, EST, LTU, HRV), CZE mezi nimi není. Dotaz jen na CZE od 2018 vrací HTTP 204.
2. **Pooperační komplikace (HCQO bezpečnost pacientů)**: DF_PS má za CZE jen porodní trauma (OBSTVDWI/WO); chybí POSTDVSP/W, POSTPESP/W, POSTSESP/W (trombóza, embolie, sepse po operaci).
3. **Zkušenost pacientů (DF_PE, 25 zemí)**: za CZE žádná ze 13 měr. PaRIS přitom ČR dodala.
4. **Kultura bezpečí (DF_PSC, 19 zemí), PROMs kyčel/koleno (DF_HKP, 11 zemí), PREMs duševního zdraví (DF_MHPREM, 7 zemí)**: za CZE nic.
5. **SARI (těžké akutní respirační infekce) v ERVISS**: SARIRates.csv i SARITestsDetectionsPositivity.csv mají 0 řádků za Czechia, hlásí 18 zemí.
6. **Chlamydie v ECDC Atlasu** (measureId 1264236): CZ 0 záznamů; DK 29 593, SK 842, EE 730 (2025).
7. **Infekce na JIP (HAI-Net ICU)** (measureId 620935): CZ končí rokem 2016; FR, IT, LT do 2019, SK do 2018.
8. **EuroMOMO**: ČR není mezi partnery (https://www.euromomo.eu/about-us/partners/).
9. **WHO GHO hepatitida C**: prevalence a podíl léčených nemají hodnotu za CZE (jen EUR); diagnostikovaných 29,7 % / 45,3 % (model, 2024).
10. **Zastaralé**: pětileté přežití (CONCORD) v OECD DF_CC končí obdobím označeným 2014; naděje dožití podle vzdělání v Eurostatu (demo_mlexpecedu) končí 2017; skleníkové plyny zdravotnictví 2018.

### Hledáno, nenalezeno / NEOVĚŘENO

- EHIS vlna 4 (2025): v katalogu Eurostatu žádná sada hlth_ehis s daty po 2019. Termín zveřejnění nenalezen.
- ECIS (JRC): odhady 2024, projekce do 2050, CSV přes formulář, bez uvedeného API a licence. Hodnoty za ČR NEOVĚŘENY. https://ecis.jrc.ec.europa.eu/database-description
- IHME GBD: nekomerční uživatelská smlouva https://www.healthdata.org/sites/default/files/files/free-of-charge_non-commercial_user_agreement.pdf, text nečten. Nezařazovat bez právního ověření.
- ERA Registry, Euro-Peristat: nalezeny jen stránky publikací, účast a hodnoty ČR NEOVĚŘENY.
- EUDA (odpadní vody a drogy po městech): data za ČR nedotazována. Česká zpráva 2026: https://mzd.gov.cz/wp-content/uploads/2026/12/Zprava-drogy-2026_web261215.pdf (nečtena).
- Nezkoumáno: EEA (vedra, PM2.5 po regionech), EMA, HBSC/COSI datové prohlížeče, WHO European Health Information Gateway, SHARE, Human Mortality Database, HSRM, profil State of Health 2026, Atlas antimikrobiální spotřeby (přes API vrátil prázdný seznam měr), nové HCQO DF_HCQO navíc.

### TOP 8

1. **EU-SILC modul zdraví 2025**. Vyšel v polovině prosince 2026 a dává za ČR obezitu, tabák, alkohol, pohyb a výživu o šest let novější než EHIS 2019 na webu. Metodika je jiná, takže jako novou řadu, ne jako pokračování.
2. **SILC finanční zátěž péče**. Léky silně zatěžují 27,7 % lidí pod hranicí chudoby proti 18,7 % v EU. To vyvrací dojem, že finanční dostupnost je u nás bez problému.
3. **OECD PaRIS**. Data už jsou stažitelná jedním dotazem a web z nich využívá jediný ukazatel. Důvěra v systém, koordinace a sebeřízení zaplní slepé místo pacientské perspektivy.
4. **OECD integrovaná péče (rok po CMP a selhání)**. ČR patří k nejhorším v jednoroční mortalitě, což nemocniční mortalita neukáže. Je to silné téma i pro článek.
5. **E-cigarety dospělých (OECD)**. 13,9 % proti průměru hlásících zemí 6,6 %. Web zatím sleduje jen dospívající.
6. **ECDC ERVISS**. Týdenní CSV na GitHubu s daty do 51. týdne 2026, pracnost S. Zároveň ukazuje, že ČR nehlásí SARI.
7. **OECD regionální zdraví (14 krajů)**. Jedno API dává srovnatelné krajské ukazatele za 2024. Karlovarský kraj má proti Praze o 2,9 roku nižší naději dožití.
8. **Balíček "Česko nehlásí"**. Čekací doby, pooperační komplikace, zkušenost pacientů, SARI a chlamydie jsou ověřené mezery. Sám o sobě je to obsah pro stránku o stavu dat.

## Rešerše českých resortních zdrojů (stav 25. 12. 2026) – uzavřena předčasně

Rešerše byla na pokyn koordinátora ukončena po první vlně ověřování. U žádného nového zdroje jsem nestáhl datový soubor, takže nemám ověřené názvy sloupců, čísla, licence ani data poslední aktualizace. Ověřena je jen dostupnost adres a u geoportálu a data.mzcr.cz obsah odpovědi.

### A. Ověřeno dnes (vlastní požadavek z cloudového prostředí)

| Zdroj | URL | Co jsem viděl | Území, období, licence | Co z toho pro web |
|---|---|---|---|---|
| Geoportál MZd, ArcGIS REST | https://geoportal.mzcr.cz/server/rest/services/VerejneAplikace?f=json | 200, JSON (ArcGIS 11.1). Služby AdministrativniCleneniMOPSimplified, AdministrativniCleneniSimplified, ARI_View, ILI_View, KoupaciVody_View, LetniTabory_View | neověřeno | Nová tematická služba proti repu není. ARI, ILI a koupací vody už web má, tábory zná (mimo sezónu prázdné podle docs/ochrana-zdravi-zdroje.md) |
| Geoportál MZd, kořen | https://geoportal.mzcr.cz/server/rest/services?f=json | 200. Složky Hosted, RUIAN, SHM2022, SHM_2012, SHM_2017, SHM_TISK, Test, Utilities, VerejneAplikace | neověřeno | SHM_2012 a SHM_2017: možná starší kola hlukových map, tedy vývoj v čase. Obsah složek jsem neotevřel |
| SÚKL otevřená data | https://opendata.sukl.gov.cz/ (katalog /katalog-otevrenych-dat, podmínky /podminky-uziti-otevrenych-dat) | 200, úvod jmenuje databázi registrovaných přípravků, SPC, PIL, obaly, seznam lékáren. Katalog ani podmínky jsem neotevřel | neověřeno | Web už bere lékárny, DIS-13, eRecept, výdej konopí a hlášení o dodávkách |
| data.mzcr.cz | https://data.mzcr.cz/ | 200, jen přesměrování na https://www.nzip.cz/data-nzis | – | Rozcestník NZIS dat je na NZIP |
| SZÚ WordPress REST | https://szu.gov.cz/wp-json/wp/v2/types | 200, JSON (6,8 kB) | – | Obsah SZÚ jde pravděpodobně hlídat strojově (nové zprávy), endpointy příspěvků a médií jsem nezkoušel |

Jen dostupnost (HTTP 200 na úvodní stránce, data jsem nehledal): https://www.szpi.gov.cz/, https://svs.gov.cz/ (přesměrování ze svscr.cz), https://www.nku.gov.cz/, https://kst.cz/.

### B. Neověřeno

#### Nedostupné odtud
| Zdroj | Výsledek |
|---|---|
| datanzis.uzis.gov.cz/data/ | curl: reset spojení |
| data.cssz.cz | curl: reset spojení; WebFetch katalogu: nečitelný robots.txt, stránka nenačtena |
| data.gov.cz/sparql | curl: časový limit 25 s |
| www.sujb.gov.cz | proxy: CONNECT 502 |
| data.nukib.gov.cz | proxy: CONNECT 502 (adresu jsem zkoušel naslepo, nevím, zda existuje) |

#### ČSSZ – nalezeno jen vyhledávačem (názvy a adresy, obsah neviděn)
- Ukazatele pracovní neschopnosti podle pohlaví a skupin diagnóz: https://data.cssz.cz/dataset/ukazatele-pracovni-neschopnosti-podle-pohlavi-a-diagnozy
- její dokumentace: https://data.cssz.cz/documentation/ukazatele-pracovni-neschopnosti-podle-pohlavi-a-diagnozy
- Ukazatel pracovní neschopnosti podle délky trvání DPN a krajů: https://data.cssz.cz/web/otevrena-data/-/ukazatel-pracovni-neschopnosti-podle-delky-trvani-dpn-a-kraju
- Počet ukončených případů DPN podle skupin diagnóz: https://data.cssz.cz/web/otevrena-data/graf-pocet-ukoncenych-pripadu-docasne-pracovni-neschopnosti-podle-skupin-diagnoz

Okresní rozpad, roky, formát, licence a invaliditu jsem neověřil.

#### Sady NZIP z inventáře v repu (docs/nzip-opendata-katalog.md, založen 10. 6. 2026; dnes neotevřeny)
https://www.nzip.cz/data/<id>: 2695 mortalita podle věku, pohlaví a okresů; 2516 denní úmrtí; 2517 jednotlivá úmrtí se sociodemografickými znaky; 2625 dopravní úrazy po okresech; 2319 návštěvy podle diagnóz, odborností, okresů a migrace; 1922 migrace v lůžkové péči; 1778 využití lůžkového fondu; 1770 novotvary po regionech. Popisy vycházejí z názvů sad.

#### Neprověřeno vůbec
14 krajských hygienických stanic, SÚJB (radon, lékařské ozáření), SZÚ (monitoring zdraví a prostředí, HBSC, NAUTA, potraviny, legionely, voda), data SVS a SZPI/Potraviny na pranýři, KST (web už KST používá), ÚZIS LPZ, NÚKIB, NKÚ, Hlídač státu, katalog NKOD.

### Hledáno, nenalezeno
Nic nemohu prohlásit za neexistující, hledání neproběhlo dost do hloubky. Jediné zjištění: ve složce VerejneAplikace geoportálu MZd dnes nejsou jiné tematické služby než ARI, ILI, koupací vody a tábory.

### TOP 8 kandidátů k dalšímu ověření
Hodnota (1–5) a pracnost (S/M/L) jsou můj odhad, ne ověřený údaj.

1. ČSSZ, neschopnost podle diagnóz a krajů (hodnota 5, M). Doplnila by příčiny nemocnosti, web má z ČSÚ jen celkové procento. Stahovat asi bude nutné z prostředí, kde data.cssz.cz odpovídá.
2. NZIP 2695, mortalita po okresech (5, M). Umožnila by okresní drill-down. Hrubé počty chtějí standardizaci a u malých čísel víceleté průměry.
3. NZIP 2319 a 1922, migrace pacientů (4, L). Ukázaly by, kam lidé za péčí dojíždějí. Je to téma dostupnosti, které indikátory po krajích nezachytí.
4. NZIP 2517, úmrtí se sociodemografickými znaky (4, L). Může nabídnout nerovnosti podle vzdělání, pokud tam ten znak je. Web má u vzdělanostní mezery zdroj z roku 2018.
5. NZIP 2625, dopravní úrazy po okresech (3, M). Okresní údaj o úrazech web podle podkladů nemá. Hodí se ke krajskému dashboardu.
6. SHM_2012 a SHM_2017 na geoportálu (3, M). Mohly by dát k hluku časové srovnání. Nejdřív ověřit, zda jsou kola metodicky srovnatelná.
7. NZIP 2516, denní úmrtí (3, M). Hodilo by se k nadúmrtnosti během horkých vln a chřipky. Zapadá na ochrana-zdravi.html.
8. SZÚ WordPress REST (3, S). Levné hlídání nových zpráv SZÚ. Nejde o datovou sadu, jen o zdroj upozornění.

## Audit PUK / INDIKO / KZP (stav 25. 12. 2026)

Verdikty: {'shoda': 8, 'PUK má novější': 13, 'nešlo ověřit': 2, 'nesedí': 7}.

### Funguje napojení?
Jen zčásti. Simulace dnešního fetcheru nad dnešními stránkami (offline): z 31 scraperů 19 získá hodnotu, 12 stránku načte bez hodnoty
(pooperační sepse, 7x 90denní mortalita onkochirurgie, játra, rehabilitace po CMP, toxicita radioterapie prostaty, adherence ke statinům).
Chirurgické stránky přešly ze CanvasJS na Chart.js s vloženým JSON, scraper tak tiše nechává staré hodnoty.
Log hlásí "31 ok", protože počítá jen stažení stránky. V .github/workflows jsem spouštění nenašel (hledání "clinical-quality|puk").
Transformace dnešního běhu by změnila jen 11 ATB/AWaRe ukazatelů, a to na nevážené průměry krajů, které se liší od národních čísel PUK
(např. CZ-AWaRe 37,43 místo 37,12; WHO 59,18 místo 59,05).

### Hodnoty vs. PUK
| id | naše | rok | PUK | rok | verdikt | url |
|---|---|---|---|---|---|---|
| pooperacni_sepse_psi13 | 0,84 | 2024 | 0,84 | 2024 | shoda | https://puk.kzp.cz/vysledky/sepsegraf1.php |
| mortalita_30d_ami_puk | 6,79 | 2022 | 7,66 | 2024 | PUK má novější | https://puk.kancelarzp.cz/aim2026/ |
| atb_aware_ambulantni | — | 2024 | — | — | nešlo ověřit | https://puk.kancelarzp.cz/ |
| chirurgie_onko_volume_outcome | — | — | — | — | nešlo ověřit | https://puk.kancelarzp.cz/chirurgie/ |
| mortalita_90d_pankreas | 5,24 | 2024 | 5,13 | 2024 | nesedí | https://puk.kancelarzp.cz/90denni-mortalita-pacientu-po-resekcnim-vykonu-na-pankreatu/ |
| mortalita_90d_jicen | 3,18 | 2024 | 3,18 | 2024 | shoda | https://puk.kancelarzp.cz/90denni-mortalita-po-resekci-karcinomu-jicnu/ |
| mortalita_90d_plice | 2,34 | 2024 | 2,35 | 2024 | nesedí | https://puk.kancelarzp.cz/90denni-mortalita-po-resekci-karcinomu-plic/ |
| mortalita_90d_rekta_elektiv | 4,37 | 2024 | 4,37 | 2024 | shoda | https://puk.kancelarzp.cz/90denni-mortalita-po-resekci-karcinomu-rekta/ |
| mortalita_90d_rekta_akutni | 13,33 | 2024 | 13,33 | 2024 | shoda | https://puk.kancelarzp.cz/90denni-mortalita-po-resekci-karcinomu-rekta/ |
| mortalita_90d_kolorekt_elektiv | 6,14 | 2024 | 6,53 | 2024 | nesedí | https://puk.kancelarzp.cz/90denni-mortalita-po-resekci-karcinomu-tlusteho-streva/ |
| mortalita_90d_kolorekt_akutni | 18,21 | 2024 | 18,72 | 2024 | nesedí | https://puk.kancelarzp.cz/90denni-mortalita-po-resekci-karcinomu-tlusteho-streva/ |
| mortalita_30d_cmp_puk | 12,47 | — | 12,16 | 2025 | PUK má novější | https://puk.kancelarzp.cz/cmp2026/ |
| trombektomie_cmp | 5,18 | — | 5,18 | 2019 | nesedí | https://puk.kancelarzp.cz/podil-hospitalizacnich-pripadu-s-uzitim-mechanicke-trombektomie/ |
| centralizace_cmp | 73,74 | — | 73,74 | 2017 | shoda | https://puk.kancelarzp.cz/mira-centralizace-pacientu-s-cmp/ |
| mortalita_resekce_jater | 5,19 | 2024 | 5,37 | 2024 | nesedí | https://puk.kancelarzp.cz/mortalita-po-resekci-jater/ |
| komplikace_tonzily | 7,24 | 2022 | 7,24 | 2022 | shoda | https://puk.kancelarzp.cz/zavazne-komplikace-po-operacnim-vykonu-na-patrovych-tonzilach/ |
| trombolyza_systemova_cmp | 18,89 | — | 18,89 | 2019 | nesedí | https://puk.kancelarzp.cz/podil-hospitalizacnich-pripadu-se-systemovou-trombolyzou/ |
| centralizace_primarni_cmp | 72,96 | — | 72,96 | 2017 | shoda | https://puk.kancelarzp.cz/mira-primarni-centralizace-pacientu-s-cmp/ |
| centralizace_sekundarni_cmp | 0,78 | — | 0,78 | 2017 | shoda | https://puk.kancelarzp.cz/mira-sekundarni-centralizace-pacientu-s-cmp/ |
| aware_index_cz | 37,1 | 2024 | 37,12 | 2025 | PUK má novější | https://puk.kancelarzp.cz/cz-aware-index/ |
| aware_index_who | 53,57 | 2024 | 59,05 | 2025 | PUK má novější | https://puk.kancelarzp.cz/who-aware-index/ |
| preskripce_atb_fluorochinolony | 2,94 | 2024 | 2,58 | 2025 | PUK má novější | https://puk.kancelarzp.cz/podil-preskripce-fluorochinolonovych-antibiotik-z-celkove-preskripce-antibiotik-u-praktickych-lekaru/ |
| preskripce_atb_makrolidy | 32,58 | 2024 | 27,28 | 2025 | PUK má novější | https://puk.kancelarzp.cz/podil-preskripce-makrolidovych-antibiotik-z-celkove-preskripce-antibiotik/ |
| preskripce_atb_cefalosporiny | 11,65 | 2024 | 11,75 | 2025 | PUK má novější | https://puk.kancelarzp.cz/podil-preskripce-cefalosporinovych-antibiotik-z-celkove-preskripce-antibiotik/ |
| preskripce_atb_sulfonamidy | 5,75 | 2024 | 5,98 | 2025 | PUK má novější | https://puk.kancelarzp.cz/podil-preskripce-sulfonamidu-a-trimethoprimu-z-celkove-preskripce-antibiotik/ |
| preskripce_atb_tetracykliny | 6,66 | 2024 | 9,06 | 2025 | PUK má novější | https://puk.kancelarzp.cz/podil-preskripce-ttc-z-celkove-preskripce-antibiotik/ |
| preskripce_atb_uzkospektre_pnc | 9,17 | 2024 | 8,59 | 2025 | PUK má novější | https://puk.kancelarzp.cz/podil-preskripce-pnc-z-uzkym-spektrem-z-celkove-preskripce-antibiotik/ |
| preskripce_atb_chrane_amp_z_amp | 88,09 | 2024 | 80,89 | 2025 | PUK má novější | https://puk.kancelarzp.cz/podil-preskripce-chranenych-aminopenicilinu-z-celkove-preskripce-aminopenicilinu-u-praktickych-lekaru/ |
| preskripce_atb_chrane_amp_z_atb | 19,76 | 2024 | 19,85 | 2025 | PUK má novější | https://puk.kancelarzp.cz/podil-preskripce-chranene-amino-pnc-z-celkove-preskripce-antibiotik/ |
| preskripce_atb_nechrane_amp | 2,68 | 2024 | 4,69 | 2025 | PUK má novější | https://puk.kancelarzp.cz/podil-preskripce-nechranenych-amino-pnc-z-celkove-preskripce-antibiotik/ |

Upozornění:
- U AIM a CMP jde u novějších čísel o jinou metodiku, nelze jen přepsat hodnotu do staré řady.
- ATB 2024: u nechráněného amoxicilinu se 2,68 shoduje; ostatní se od PUK 2024 mírně liší (fluorochinolony 2,91, makrolidy 32,45, AWaRe CZ 36,14). Web používá nevážený průměr krajů.
- Trend rekta akutní: 2018 na PUK 20,47 (my 20,7), 2019 15,09 (my 16,0). Játra 2018: 7,01 (my 7,15). Pankreas 2019: 7,91 (my 7,76), 2023: 7,83 (my 8,05).
- Past "národní referenční hodnota": u chirurgie jde o hodnoty z refMap po jednotlivých letech.
- kvalita-pece.html má čísla napsaná ručně: sepse 0,85 % (řádky 225-246), zatímco clinical-quality.json i PUK mají 0,84 %. Text na ř. 91 tvrdí, že scraper běží denně a aktualizuje 28 indikátorů; to jsem nepotvrdil.

### Odkazy (source_url)
Stažené stránky PUK uložené v source_url vracejí 200. Odkazy mimo PUK (ÚZIS, OECD, INDIKO podstránky) neověřeny.
INDIKO adresa /diagnoza/karcinom-plic vrací 200, ale je to jen prázdná kostra aplikace (366 B), stejná jako úvodní strana.

### Ukazatele PUK, které web nemá (pořadí podle přínosu)
| # | ukazatel | roky | rozpad | jak vytáhnout | URL |
|---|---|---|---|---|---|
| 1 | AIM nová sada (3. 12. 2026) | 2017-2024 | ČR, region, centrum, nemocnice jmenovitě | JSON aimChartData + tabulky | https://puk.kancelarzp.cz/aim2026/ |
| 2 | CMP nová sada (23. 11. 2026), vč. trombektomie a trombolýzy | 2017-2025 | ČR, typ centra, kraj, poskytovatel | CanvasJS + tabulky | https://puk.kancelarzp.cz/cmp2026/ |
| 3 | Objemy onkochirurgických výkonů a status center | 2023-2025 | nemocnice jmenovitě | tabulka, tlačítko CSV | https://puk.kancelarzp.cz/ (podklady-pro-centralizaci-chirurgie) |
| 4 | Ukazatele bronchogenního karcinomu | 2022-2024 | ČR, pracoviště jmenovitě | 290 tabulek | sada ukazatelů v části Ambulantní specialisté |
| 5 | Preskripce ATB dětem (PLDD 005-009) | 2018-2025 | kraj | tabulky | https://puk.kancelarzp.cz/ (PLDD) |
| 6 | Rehabilitace po CMP | 2018-2024 | poskytovatel (anonymně) | CanvasJS | luzkova-rehabilitacni-pece |
| 7 | Adherence pacientů se statiny | 2017-2021 | neověřen detail | stránka PUK | sekce Ostatní |
| 8 | Kvantitativní ukazatel praktických lékařů | neověřeno | neověřeno | | sekce VPL |
| 9 | Toxicita radioterapie Ca prostaty | neověřeno | bez hodnot v obsahu, není v navigaci | | |
| 10 | Cesta onkologického pacienta (7 PDF) | 2024 nahrání | PDF | PDF | https://puk.kancelarzp.cz/ostatni-ukazatele-a-analyzy/ |

Dále: objemy výkonů (prs, štítná žláza, pankreas, jícen, konečník; data 2017-2019) a počty porodů (2019). Seznam nemusí být úplný na úrovni podsad.

### INDIKO
indiko.cz je Vue aplikace, dashboardy vedou na indiko.shinyapps.io a aplikace má přihlášení; obsah za přihlášením jsem nezkoušel.
Prázdné phases proto současným fetcherem získat nejde. Cesta: vyžádat od FBMI ČVUT export nebo přístup. MZd k datům za Ca plic, prsu
a pankreatu vydalo tiskovou zprávu (neotevřena): https://mzd.gov.cz/tiskove-centrum-mz/kdyz-data-zachranuji-zivoty-cesko-otevira-prvni-data-o-organizaci-onkologicke-pece-v-oblasti-karcinomu-plic-prsu-a-pankreatu/

### Další data KZP
- Statistická ročenka 2025 (PDF): https://kancelarzp.cz/wp-content/uploads/2026/06/STAT.ROCENKA-2025_260622.pdf ; řady ročenek od 2006.
  Přečteno jen částečně strojovým shrnutím (čísla před publikací ověřit): cizí pojištěnci v ČR 409 012 případů / 3,58 mld. Kč,
  Češi v zahraničí 183 328 případů / 1,57 mld. Kč. KZP sama uvádí celkový objem téměř 5,2 mld. Kč.
- Dekubity: aktuální referenční hodnoty (interaktivní, hodnoty nepřečteny) a reporty šetření v PDF. https://kancelarzp.cz/sledovani-dekubitu/
- Audit 96 urgentních příjmů od 14. 12. 2026 (budoucí zdroj): https://kancelarzp.cz/mapujeme-urgentni-prijmy/
- AIM: podle novinky z 3. 12. 2026 zatím nejsou dostupná data NRKI za poslední rok.
- Otevřená data pojišťoven (VZP, OZP, ZPMV, ČPZP, RBP, VoZP, ZPŠ) a zprávy o síti: v tomto běhu NEOVĚŘENO.

