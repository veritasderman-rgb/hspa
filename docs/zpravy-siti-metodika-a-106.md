# Zprávy o síti (§ 52a): co je srovnatelné, co ne, a návrh žádostí podle zákona č. 106/1999 Sb.

Stav k 23. 12. 2026. Žádosti odešly 3. 12. 2026 sedmi pojišťovnám a ministerstvu, odpovědělo všech osm
(§ 9). Oddíly 1 až 6 popisují stav před odpověďmi; co se odpověďmi změnilo, je v § 9 a 10.
Čísla pocházejí z `05_M1_Starter/data/pojistovny-zpravy-siti.json` (generuje
`ingest/transform_pojistovny_zpravy_siti.js`), nejsou psaná ručně.

## 1. Je načteno všechno?

Prošli jsme znovu weby všech sedmi pojišťoven a porovnali je s uloženými snímky.

| Pojišťovna | Co je na webu | Co čteme | Výsledek kontroly |
|---|---|---|---|
| VZP | 48 PDF | 48 PDF | beze změny od 30. 11. |
| VoZP | 51 PDF | 51 PDF | beze změny od 2. 12. |
| ČPZP | 47 PDF | 47 PDF | beze změny |
| OZP | 4 PDF | 4 PDF | stejné soubory, jen jiný parametr v adrese |
| ZPŠ | 6 XLSX | 6 XLSX | beze změny |
| RBP | 4 XLSX a webový filtr | obojí | XLSX nahrány znovu se stejným obsahem |
| ZP MV ČR | report Power BI | **nově celý** | viz níže |

Skutečná mezera byla jen u ZP MV ČR. Report má u specialistů tlačítko „REGIONY“ a dlouhé tabulky
vrací po částech při rolování. Původní stažení bralo jen první obrazovku každé záložky. Teď se
report prochází celý: všechny záložky, pohled Regiony, tabulky dorolované do konce.

| ZP MV ČR | před | po |
|---|---|---|
| obory se sítí po území | 2 ze 48 | 48 ze 48 |
| mezery v auditu úplnosti srovnávače (všechny datasety) | 615 | 18, z toho 11 ve zprávách o síti |
| kontrolní součty proti souhrnu reportu | 186 celkem | 281 celkem, všechny sedí |

Zbylých 11 mezer u ZP MV ČR jsou údaje, které pojišťovna v reportu nemá (území zájmu u pěti oborů,
změny za rok), ne chyba načtení.

Při kontrole se našla i jedna chyba v našem převodu: zpráva VZP píše v tabulce po ORP
„Královehradecký kraj“ (krátké e). Patnáct ORP tak mělo kraj, který neodpovídal ostatním tabulkám.
Opraveno, hlídá test.

## 2. Co zákon žádá a co neřeší

§ 52a zákona č. 48/1997 Sb. ukládá pojišťovně zveřejnit do 30. listopadu zprávu se stavem
k 1. říjnu. Zpráva má obsahovat:

1. počet smluvních poskytovatelů ambulantní péče včetně úvazků nositelů výkonů, v oborech nařízení
   vlády o místní dostupnosti, v členění na kraje, okresy nebo ORP podle dojezdové doby oboru;
2. změny v síti za období 1. 10. předchozího roku až 30. 9.;
3. počet pojištěnců v témže členění;
4. území, kde má pojišťovna zájem uzavřít novou smlouvu, v témže členění;
5. pravidla, podle kterých o smlouvách rozhoduje.

Zákon **neurčuje**:

- formát (PDF, tabulka, interaktivní report) ani strojovou čitelnost;
- co přesně je „poskytovatel“ (IČO, zařízení IČZ, pracoviště IČP);
- jak se počítá úvazek (zdroj, přepočet); čí úvazky zákon určuje: lékařů, zubních lékařů
  a nelékařských zdravotnických pracovníků, jde-li o nositele výkonu;
- podle čeho pojišťovna území označí jako „se zájmem“;
- kdo vydává metodiku a kdo kontroluje úplnost zprávy.

Nezveřejnění zprávy je přestupek pojišťovny podle § 44 odst. 5 písm. g) s pokutou do 10 000 000 Kč
(§ 44 odst. 7 písm. c); projednává ho Ministerstvo zdravotnictví (§ 44a písm. b). Zda to dopadá
i na zprávu zveřejněnou neúplně, je věc výkladu. Znění § 52a a § 44 jsme ověřili v plném textu
(oprava 3. 12. 2026: dřívější verze tohoto dokumentu uváděla, že zákon neurčuje, čí úvazky se
uvádějí, a přestupek nezmiňovala). Obecnou dozorovou pravomoc ministerstva nad pojišťovnami podle
zákonů č. 551/1991 Sb. a č. 280/1992 Sb. jsme neověřovali.

Návrh, jak by jednotná metodika mohla vypadat: [`zpravy-siti-navrh-metodiky.md`](zpravy-siti-navrh-metodiky.md).

## 3. V čem se zprávy liší

| | VZP | VoZP | ČPZP | OZP | ZPŠ | ZP MV ČR | RBP |
|---|---|---|---|---|---|---|---|
| Jednotka sítě | pracoviště s hlavním místem | pracoviště (IČP) | zařízení i pracoviště | poskytovatelé i pracoviště | poskytovatelé | poskytovatelé, zařízení i pracoviště | zařízení (IČZ), sloupec se jmenuje počet PZS |
| Úvazky | ano | ano | chybí u CT/MR | ano | ano | ano | ano |
| Obory | 48 | 48 | 44 samostatně (část slučuje) | 47 | 48 | 48 | 48 |
| Členění sítě | podle nařízení | podle nařízení | podle nařízení | podle nařízení | podle nařízení | podle nařízení | podle nařízení |
| Změny za rok | ano | **ne** | ano | dva stavy vedle sebe, bez vyčíslení | **ne** | **ne** | ano |
| Pojištěnci po území | u oboru, ne samostatně | ano | ano | ano | ano | ano | ano |
| Zájem: členění | jako síť, navíc obce | jako síť | jako síť | jiné než síť (obce, okresy) | jako síť | jen okresy, i u oborů po ORP | až na ORP |
| Zájem: chybí u oborů | 0 | 0 | 0 | 0 | 0 | 5 (= zájem nemá) | 8 (= zájem nemá) |
| Zájem: kolik chybí | úvazky | ne | ne | ne | slovní hodnocení | ne | ne |
| Podíl území se zájmem | 27 % | 38 % | 83 % | 9 % | 60 % | 19 % | 20 % |
| Forma | PDF | PDF | PDF | PDF, neoznačeno jako zpráva | XLSX | Power BI, bez souboru | XLSX a web |

Poslední řádek s procenty je nejsilnější doklad, že „zájem“ neznamená u pojišťoven totéž: ČPZP
ho hlásí v 83 % území, OZP v 9 %. Sítě přitom mají podobné (u praktických lékařů 4 736 a 4 924
pracovišť). Rozdíl není v dostupnosti péče, ale v tom, jak kdo pojem chápe.

Žádná zpráva nesplňuje všech deset sledovaných náležitostí bez výhrady.

## 4. Co z toho plyne pro srovnání

- **Srovnatelné:** které území pojišťovna označila (ano/ne), počty pracovišť tam, kde pojišťovna
  pracoviště uvádí, a pojištěnci.
- **Srovnatelné s výhradou:** úvazky (různý okruh osob), počty u ZPŠ a RBP (poskytovatelé, ne pracoviště).
- **Nesrovnatelné:** míra zájmu mezi pojišťovnami; meziroční změny (má je jen část).
- **Nelze sčítat:** pracoviště ani úvazky přes pojišťovny. Tentýž lékař je ve zprávě každé
  pojišťovny, se kterou má smlouvu.

Stránka proto u území ukazuje, **kolik pojišťoven** zájem hlásí, a rozpětí jejich sítí, ne součet.
Jako nezávislý jmenovatel přidává počet míst poskytování z registru ÚZIS (NRPZS). Registr eviduje
oprávnění, ne smlouvy; je to kontext, ne kontrola.

## 5. Návrh žádosti: Ministerstvo zdravotnictví

Adresát: Ministerstvo zdravotnictví, podatelna nebo datová schránka. Žadatel doplní své údaje
podle § 14 odst. 2 zákona č. 106/1999 Sb.

> **Žádost o poskytnutí informací podle zákona č. 106/1999 Sb.**
>
> Zdravotní pojišťovny letos poprvé zveřejnily zprávy o síti smluvních poskytovatelů podle § 52a
> zákona č. 48/1997 Sb. Zprávy se liší jednotkou (poskytovatel, zařízení, pracoviště), okruhem osob,
> jejichž úvazky uvádějí, členěním území se zájmem o smlouvu i formou (PDF, XLSX, interaktivní
> report bez souboru ke stažení). Tři ze sedmi zpráv neobsahují změny v síti za období
> 1. 10. 2025 až 30. 9. 2026. Žádám proto o tyto informace:
>
> 1. Vydalo ministerstvo k § 52a metodický pokyn, výklad, vzor zprávy nebo jiný dokument určený
>    pojišťovnám? Pokud ano, žádám o jeho kopii a datum, kdy byl pojišťovnám zaslán.
> 2. Pokud ne: připravuje ho, a v jakém termínu?
> 3. Projednávalo ministerstvo obsah nebo tvar zprávy s pojišťovnami nebo jejich svazem před
>    30. 11. 2026? Žádám o zápisy nebo jiné záznamy z těchto jednání.
> 4. Kontrolovalo nebo bude ministerstvo kontrolovat, zda zprávy obsahují náležitosti podle
>    § 52a odst. 1 a 2? S jakým výsledkem? Zahájilo v souvislosti se zprávami za rok 2026 řízení
>    o přestupku podle § 44 odst. 5 písm. g), který projednává podle § 44a písm. b)?
> 5. Co ministerstvo považuje za „smluvního poskytovatele“ ve smyslu § 52a: poskytovatele (IČO),
>    zařízení (IČZ), nebo pracoviště (IČP)?
> 6. Paragraf 52a odst. 2 písm. a) žádá úvazky lékařů, zubních lékařů a nelékařských
>    zdravotnických pracovníků, jde-li o nositele výkonu. Část zpráv uvádí jen úvazky lékařů.
>    Z jakého zdroje a jakým přepočtem mají pojišťovny úvazky podle ministerstva určit?
> 7. Má ministerstvo zprávy všech sedmi pojišťoven ve strojově čitelné podobě? Pokud ano, žádám
>    o ně v této podobě.
> 8. Využívá ministerstvo zprávy při hodnocení místní dostupnosti podle nařízení vlády
>    č. 307/2012 Sb.? Jakým způsobem?
>
> Informace žádám elektronicky.

## 6. Návrh žádosti: zdravotní pojišťovna

Jeden text se společnou částí a odstavcem podle pojišťovny. Před odesláním ověřit, že je pojišťovna
povinným subjektem podle § 2 odst. 1 zákona č. 106/1999 Sb. (veřejná instituce); u zaměstnaneckých
pojišťoven to vyplývá z judikatury, kterou jsme v této rešerši neověřovali.

> **Žádost o poskytnutí informací podle zákona č. 106/1999 Sb.**
>
> Žádost se týká zprávy o síti smluvních poskytovatelů, kterou jste zveřejnili podle § 52a zákona
> č. 48/1997 Sb. se stavem k 1. 10. 2026.
>
> 1. Co ve zprávě počítáte jako smluvního poskytovatele: poskytovatele (IČO), zařízení (IČZ),
>    nebo pracoviště (IČP)? Pokud jinou jednotku než ostatní pojišťovny, z jakého důvodu?
> 2. Čí úvazky zpráva uvádí a z jakého zdroje (příloha č. 2 smlouvy, jiný)?
> 3. Podle jakého pravidla označujete území jako území se zájmem o novou smlouvu? Žádám o vnitřní
>    předpis, metodiku nebo jiný dokument, který pravidlo popisuje.
> 4. Postupovali jste podle metodiky ministerstva nebo dohody mezi pojišťovnami? Pokud ano,
>    žádám o její kopii.
> 5. Žádám o data zprávy ve strojově čitelném formátu (CSV nebo XLSX) v členění, ve kterém jste
>    je zveřejnili.
> 6. *(odstavec podle pojišťovny, viz níže)*
>
> Informace žádám elektronicky.

Odstavec 6 podle pojišťovny:

| Pojišťovna | Otázka |
|---|---|
| VZP | Proč zpráva uvádí pracoviště s hlavním místem poskytování, ne počet poskytovatelů? Žádám o počty pojištěnců po ORP, okresech a krajích v samostatné tabulce. |
| VoZP | Zpráva neobsahuje změny v síti za období 1. 10. 2025 až 30. 9. 2026 (§ 52a odst. 1). Žádám o ně v členění zprávy. |
| ČPZP | U počítačové tomografie a magnetické rezonance chybí úvazky. Žádám o ně. Zájem hlásíte v 83 % území; žádám o pravidlo, podle kterého je území takto označeno. |
| OZP | Dokumenty nejsou označené jako zpráva o síti a neodkazují na § 52a: jde o zprávu podle tohoto ustanovení? Chybí obor počítačová tomografie a magnetická rezonance. Území se zájmem jsou v jiném členění než síť. Žádám o vyčíslení změn v síti. |
| ZPŠ | Zpráva neobsahuje změny v síti za období 1. 10. 2025 až 30. 9. 2026. Žádám o ně v členění zprávy. |
| ZP MV ČR | Zpráva je jen interaktivní report bez souboru ke stažení. Území se zájmem uvádíte po okresech i u oborů, které se sledují po ORP, a u pěti oborů chybí. Zpráva neobsahuje změny v síti. Žádám o doplnění. |
| RBP | U osmi oborů chybí území se zájmem o smlouvu. Žádám o ně, nebo o sdělení, že zájem v těchto oborech nemáte. |

## 7. Dvě dřívější rozpracované žádosti

V e-mailu vydavatele jsou z 30. 11. dva koncepty (VoZP, ZPŠ) s dotazem, kde zpráva je. Obě
pojišťovny ji mezitím zveřejnily, koncepty jsou obsahem zastaralé a je namístě je smazat.

## 8. Jak data obnovit

```bash
npm run data:pojistovny-zpravy-siti            # weby pojišťoven + Power BI (asi 25 minut)
npm run data:pojistovny-zpravy-siti-registr    # registr ÚZIS, číselník IČZ, vazba ČSÚ (asi 100 MB stahování)
```

Registr se stahuje do `ingest/cache/` a do repa jdou jen výstupy:
`data/pojistovny-zpravy-siti-registr.json`, `data/pojistovny-zpravy-siti-mista-*.json`, `data/obce-uzemi.json`.

## 9. Co přišlo (doplněno 23. 12. 2026)

Strukturovaný přepis je v `05_M1_Starter/ingest/mapping/pojistovny_zpravy_siti_odpovedi.json`, na webu
na stránce [`pojistovny-mapy-siti.html`](../05_M1_Starter/pojistovny-mapy-siti.html). Dopisy samotné v repu
nejsou, obsahují osobní údaje žadatele.

| Kdo | Datum | Č. j. | Výsledek | Co počítá | Podle čeho má území „zájem“ |
|---|---|---|---|---|---|
| VZP | 14. 12. | VZP-26-07871806-Z721 | poskytnuto | pracoviště (IČP) | vícekriteriální analýza, váhy a prahy nezveřejněné |
| VoZP | 14. 12. | 2499268-2026 | poskytnuto, XLSX | pracoviště (IČP) | preference regionálních poboček, předpis nemá |
| ČPZP | 17. 12. | CPZP/2938933/2026 | poskytnuto | zařízení i pracoviště | pracoviště na pojištěnce proti republikové hodnotě (neuvedla ji) a individuální posouzení |
| OZP | 17. 12. | OZP-2026-03986321 | poskytnuto | poskytovatelé i pracoviště | pravidlo neuvedla |
| ZPŠ | 14. 12. | 242023/26-G-0002, -0003 | část odmítnuta | přímo neodpověděla | více hledisek, předpis nemá |
| ZP MV ČR | 15. 12. | ZPMV/1533843/2026 | poskytnuto, XLSX | poskytovatel (IČO), report má i IČZ a IČP | nařízení vlády, věk lékařů, požadavky pojištěnců |
| RBP | 21. 12. | PO/26/687024/lv | část odmítnuta | zařízení (IČZ) | předpis má, vydat ho odmítla (§ 11 odst. 1 písm. a) |
| Ministerstvo | 22. 12. | MZDR 33933/2026-3/MIN/KAN | poskytnuto | zákon žádá poskytovatele; pro území IČP | metodiku nevydalo a nepřipravuje |

Co z toho plyne pro data:

1. **RBP a ZP MV ČR: prázdné obory = zájem nemá.** Dataset má teď u všech sedmi pojišťoven ano, nebo ne ve
   331 z 336 dvojic pojišťovna × obor. Zbylých pět jsou obory sloučené s jiným (ČPZP 4, OZP 1).
2. **ZP MV ČR: zájem v okrese platí pro všechna jeho ORP.** Praktiky, zubaře a dětské lékaře tak jde ukázat po ORP.
3. **OZP: CT a MR jsou v radiologii (809).** Není to chybějící obor, ale sloučený.
4. **RBP počítá zařízení, ne poskytovatele.** Přejmenováno; do srovnání pracovišť nepatří.
5. **Naše čtení je přesné.** XLSX od VoZP (pracoviště, úvazky, pojištěnci) a ZP MV ČR (pracoviště) sedí ve všech
   2 826 dvojicích obor × území u každé z nich.

## 10. Jde to teď interpretovat?

| Otázka | Odpověď |
|---|---|
| Kde která pojišťovna hledá | ano, u všech oborů a území |
| Kolika lidí se to týká | ano, pojištěnci se sčítat smějí |
| Kde nemá smlouvu nikdo | ano, nula znamená totéž v každé jednotce |
| Kde se pojišťovny shodují | jen od šesti hlasů; tři hlasy vycházejí stejně často jako při náhodném rozmístění |
| Kdo má větší zájem | ne, každá si hranici určuje sama |
| Kde péče chybí | ne, zprávy popisují smlouvy |
| Počty pracovišť mezi pojišťovnami | s výhradou, u pěti z nich |
| Úvazky mezi pojišťovnami | ne přímo; jiný okruh lidí a jiný zdroj |
| Meziroční změny | uvnitř VZP, OZP a RBP; mezi sebou ne |
