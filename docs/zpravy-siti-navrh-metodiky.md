# Návrh metodiky: zpráva o síti smluvních poskytovatelů podle § 52a zákona č. 48/1997 Sb.

Pracovní návrh redakce HSPA Monitoru, verze 2 z 23. 12. 2026 (první verze 3. 12. 2026). Že jednotná
metodika neexistuje, už není předpoklad: ministerstvo 22. 12. 2026 odpovědělo, že žádný pokyn, výklad
ani vzor nevydalo a teď ho nepřipravuje, a žádná ze sedmi pojišťoven se na společná pravidla neodvolala
(viz [`zpravy-siti-metodika-a-106.md`](zpravy-siti-metodika-a-106.md)). Není to právní stanovisko.
Kde návrh jde nad text zákona, je to označeno slovem **doporučení**.

## Co se změnilo proti první verzi

| Článek | Změna | Odkud |
|---|---|---|
| 3, 6 | poskytovatel = IČO, do území se zařazuje podle pracoviště (IČP); obě čísla vedle sebe | ministerstvo: zákon žádá poskytovatele, pro území se jako nejvhodnější jeví IČP |
| 6 odst. 6 | zařízení (IČZ) počet poskytovatelů nenahrazuje a sloupec se musí jmenovat podle toho, co počítá | RBP: sloupec „počet PZS“ počítá zařízení |
| 7 odst. 1, 3 a 5 | úvazky jen hlavních nositelů výkonu nestačí; zdrojem je smlouva; CT a MR se nevynechávají | VZP, OZP, ČPZP; ministerstvo: vycházet ze smluv a příloh |
| 8 odst. 5 | zrušena výjimka pro první rok | VoZP, ZPŠ a ZP MV ČR změny vynechaly s odkazem na první zprávu |
| 10 odst. 1 | prázdné pole není odpověď | RBP a ZP MV ČR až na dotaz uvedly, že u 8 a 5 oborů zájem nemají |
| 10 odst. 4 | zveřejnit kritéria, váhy, prahy a to, čím se dělí | VZP bez vah, ČPZP bez hodnoty, RBP předpis odmítla vydat, OZP pravidlo neuvedla |
| 10 odst. 7 | plošný zájem v oboru se označí zvlášť | ZPŠ označila všechna území u 7 oborů, VoZP u 3 |
| 7 odst. 6 | doporučený průměrný věk, s ochranou malých území | ZP MV ČR ho jako jediná zveřejnila |
| 12 odst. 3 | PDF se za strojově čitelný soubor nepočítá | VZP a VoZP ho tak označily |

## Proč metodika a čím se inspiruje

Sedm zpráv za rok 2026 se liší jednotkou, okruhem úvazků, členěním území se zájmem i formou.
Tři neobsahují změny v síti, jedna existuje jen jako interaktivní report. Zprávy tak nejde sečíst
ani porovnat a ministerstvo je nemůže systémově použít.

Stejný problém už ministerstvo jednou řešilo. V úvodu Metodického pokynu pro tvorbu plánu pokrytí
území kraje výjezdovými základnami zdravotnické záchranné služby (Věstník MZ, částka 11/2020) píše,
že jednotná metodika dosud neexistovala, podoba plánů vykazovala značnou krajovou variabilitu
a rozdílné zpracování znemožňovalo ministerstvu jejich systémové využití. Řešením byl obsahově
i formálně jednotný vzor, připravený spolu s asociací poskytovatelů.

Z dokumentů ministerstva přebíráme tři věci:

| Vzor | Co z něj přebíráme |
|---|---|
| Metodický pokyn pro tvorbu plánu pokrytí území kraje výjezdovými základnami ZZS (Věstník MZ 11/2020) | zdůvodnění (variabilita brání využití), jednotný vzor dokumentu s hlavičkou, verzí a zpracovatelem, příprava spolu s těmi, kdo ho budou plnit |
| Metodika sběru a vyplňování vstupních dat pro hlášení tuberkulózy (Věstník MZ 14/2020) | stavbu: úvod, druhy hlášení a lhůty, význam jednotlivých polí, kontakty, zkratky, právní předpisy, přílohy se vzory |
| Metodické stanovisko MZ k platbám pacientů z 8. 10. 2026 | výklad na konkrétních případech („takto ano, takto ne“) |

Právní povahu dokumentu neřešíme. Ministerstvo píše, že po vyhodnocení prvního roku s pojišťovnami
zváží „metodické doporučení nebo jinou formu výkladového stanoviska“. Zda může tvar zprávy závazně
předepsat, jsme neověřovali.

---

## Čl. 1 Účel a působnost

1. Metodika sjednocuje obsah, definice a formu zprávy o síti, kterou zdravotní pojišťovna zveřejňuje
   podle § 52a zákona č. 48/1997 Sb.
2. Cílem je, aby zprávy všech pojišťoven šly položit vedle sebe: stejná jednotka, stejné území,
   stejné obory, stejný význam slova „zájem“.
3. Metodika nemění rozsah povinnosti. Kde zákon říká „vždy alespoň“, popisuje metodika toto minimum
   a doporučené rozšíření odděluje.

## Čl. 2 Právní rámec

1. § 52a odst. 1: zpráva se zveřejňuje na internetových stránkách pojišťovny nejpozději do
   30. listopadu, vychází ze stavu k 1. říjnu a týká se smluvních poskytovatelů ambulantní péče
   v oborech nebo službách uvedených v nařízení vlády o místní a časové dostupnosti (kromě lékáren)
   a domácí péče.
2. § 52a odst. 2: zpráva obsahuje vždy alespoň
   a) počet smluvních poskytovatelů včetně úvazků lékařů, zubních lékařů a nelékařských
      zdravotnických pracovníků, jde-li o nositele výkonu, v členění podle krajů (dojezdová doba
      delší než 60 minut), okresů (45 až 60 minut a domácí péče) a správních obvodů obcí s rozšířenou
      působností (méně než 45 minut);
   b) změny v síti za období od 1. října předchozího roku do 30. září;
   c) počet pojištěnců s evidovaným bydlištěm v příslušném kraji, okresu a správním obvodu obce
      s rozšířenou působností;
   d) území, pro které má pojišťovna zájem na uzavření smlouvy, v členění podle písmene a).
3. § 52a odst. 3: pojišťovna zveřejní pravidla postupu před uzavřením smlouvy a případné další
   podmínky, které dodržuje při hodnocení poskytovatelů nabízejících uzavření smlouvy.
4. § 44 odst. 5 písm. g): nezveřejnění zprávy o síti je přestupek pojišťovny, pokuta do
   10 000 000 Kč (§ 44 odst. 7 písm. c). Přestupek projednává Ministerstvo zdravotnictví
   (§ 44a písm. b).
5. Nařízení vlády č. 307/2012 Sb., o místní a časové dostupnosti zdravotních služeb: seznam oborů
   a dojezdové doby, od kterých se odvíjí členění.

## Čl. 3 Vymezení pojmů

| Pojem | Význam pro účely zprávy |
|---|---|
| Rozhodný den | 1. říjen roku, ve kterém se zpráva zveřejňuje |
| Sledované období | 1. říjen předchozího roku až 30. září |
| Obor | obor nebo služba z přílohy nařízení vlády č. 307/2012 Sb., označený názvem z nařízení a kódy smluvních odborností, které do něj pojišťovna zahrnuje |
| Smluvní poskytovatel | poskytovatel zdravotních služeb (IČO), který má k rozhodnému dni s pojišťovnou účinnou smlouvu o poskytování a úhradě hrazených služeb v daném oboru. Není to zařízení (IČZ) ani pracoviště (IČP); stejně pojem vykládá ministerstvo v odpovědi z 22. 12. 2026 |
| Zařízení | zdravotnické zařízení poskytovatele (IČZ); ve zprávě se samostatně nevyžaduje |
| Místo poskytování | adresa, na které poskytovatel v daném oboru péči poskytuje; u domácí péče sídlo pracoviště, ze kterého vyjíždí |
| Pracoviště | smluvní pracoviště poskytovatele (IČP) v daném oboru |
| Nositel výkonu | lékař, zubní lékař nebo nelékařský zdravotnický pracovník, který je podle seznamu zdravotních výkonů nositelem výkonu a je uveden ve smlouvě |
| Úvazek | smluvně sjednaná týdenní kapacita nositele výkonu na pracovišti vyjádřená jako podíl stanovené týdenní pracovní doby (1,00 = plný úvazek) |
| Území | kraj, okres nebo správní obvod obce s rozšířenou působností (ORP) podle číselníků ČSÚ, podle dojezdové doby oboru |
| Území se zájmem | území, ve kterém pojišťovna k rozhodnému dni vyhodnotila potřebu doplnit síť v daném oboru a je připravena jednat o nové smlouvě nebo o rozšíření stávající |

## Čl. 4 Obory

1. Zpráva obsahuje všechny obory z nařízení vlády, každý samostatně. Obory se neslučují.
   Pokud pojišťovna dvě odbornosti smluvně nerozlišuje, uvede to a údaj rozdělí odhadem
   s poznámkou; sloučený řádek není přípustný.
2. U každého oboru pojišťovna uvede kódy smluvních odborností, které do něj počítá.
3. Obor, ve kterém pojišťovna nemá žádného smluvního poskytovatele, ve zprávě zůstává s nulami.

Takto ano: „Neurologie (209)“ a „Dětská neurologie (409)“ jako dva řádky.
Takto ne: jeden řádek „Neurologie včetně dětské“.

## Čl. 5 Území

1. Úroveň členění určuje dojezdová doba oboru v nařízení vlády: kraj, okres, nebo ORP.
   Všechny části zprávy (síť, změny, pojištěnci, zájem) používají u oboru stejnou úroveň.
2. Zpráva obsahuje u každého oboru všechna území dané úrovně, tedy i ta, kde pojišťovna nemá
   poskytovatele ani pojištěnce (hodnota 0).
3. Území se označuje názvem a kódem z číselníků ČSÚ (kraj CZ-NUTS 3, okres LAU 1, kód ORP).
   Praha se uvádí jako jedno území na všech úrovních.
4. Poskytovatel se přiřazuje k území podle adresy místa poskytování, ne podle sídla.
5. Co nejde přiřadit k území (poskytovatel bez místa poskytování v ČR, pojištěnec bez bydliště
   v ČR), uvádí se v samostatném řádku „Nezařazeno“. Součet území a řádku „Nezařazeno“ se rovná
   údaji za celou republiku.

## Čl. 6 Počet smluvních poskytovatelů

1. Povinný údaj je **počet smluvních poskytovatelů** (jedinečných IČO), kteří mají v území aspoň jedno
   smluvní pracoviště (IČP) v daném oboru. Území tedy určuje pracoviště, počítá se poskytovatel.
2. **Doporučení, na kterém srovnatelnost stojí:** vedle toho vždy uvést počet pracovišť (IČP).
   Pět ze sedmi zpráv za rok 2026 pracoviště uvádí a ministerstvo považuje IČP pro členění podle území
   za nejvhodnější. Další možný sloupec je počet míst poskytování.
3. Poskytovatel s místy poskytování ve více územích se započte v každém z nich jednou. V součtu
   za republiku se započte jednou; součet území proto může být vyšší než republikový údaj
   a zpráva to uvede.
4. Poskytovatel se smlouvou ve více oborech se započte v každém oboru.
5. Detašované pracoviště se počítá jako samostatné místo poskytování v území, kde leží.
6. Sloupec se jmenuje podle jednotky, kterou počítá: poskytovatelé (IČO), zařízení (IČZ), pracoviště
   (IČP). Počet zařízení počet poskytovatelů nenahrazuje. Kdo počítá jen pracoviště s hlavním místem
   nebo hlavní odborností, uvede to u tabulky.

## Čl. 7 Úvazky

1. Uvádí se součet úvazků **všech** nositelů výkonu podle § 52a odst. 2 písm. a): lékařů,
   zubních lékařů i nelékařských zdravotnických pracovníků. Zpráva jen s úvazky lékařů
   zákonné minimum nesplňuje. Totéž platí pro úvazky jen „hlavních nositelů výkonu“.
2. **Doporučení:** úvazky rozdělit do dvou sloupců, lékaři a zubní lékaři / nelékařští
   zdravotničtí pracovníci.
3. Zdrojem je smlouva platná k rozhodnému dni, konkrétně její příloha č. 2, ne vnitřní evidence
   s jiným obsahem. Zpráva uvede, zda jde o sjednané, nebo přepočtené úvazky a jak se přepočet dělá. Úvazek se počítá u pojišťovny,
   která zprávu vydává; nedělí se mezi pojišťovny. Zpráva proto výslovně uvede, že úvazky různých
   pojišťoven nelze sčítat.
4. Úvazek se přiřazuje k území pracoviště, na kterém je sjednán.
5. Obory, kde se kapacita sjednává jinak než úvazkem nositele (například přístrojová vyšetření),
   se nevynechávají: uvede se úvazek nositelů výkonu ze smlouvy a **doporučeně** počet přístrojů.
   Obava, že by úvazek zkresloval kapacitu, se řeší poznámkou, ne prázdným sloupcem.
6. **Doporučení:** průměrný věk nositelů výkonu v oboru a území. Kde ho tvoří méně než pět lidí,
   uvede se „méně než 5“ bez hodnoty, aby nešlo poznat konkrétního člověka.

## Čl. 8 Změny v síti

1. Za sledované období se u každého oboru a území uvádí
   a) počet poskytovatelů k 1. říjnu předchozího roku a k rozhodnému dni,
   b) počet poskytovatelů, kteří v oboru a území přibyli (jedinečná IČO, která tam k 1. říjnu
      předchozího roku místo poskytování neměla),
   c) počet poskytovatelů, kteří v oboru a území ubyli,
   d) úvazky k oběma dnům.
2. Přírůstek a úbytek se počítá podle sítě, ne podle smluv. Poskytovatel, který dodatkem
   ke stávající smlouvě otevře první pracoviště v dalším území, tam přibyl; poskytovatel, který
   tam zavře poslední pracoviště, ubyl, i když jeho smlouva trvá.
3. Dva stavy vedle sebe bez vyčíslení přírůstků a úbytků nestačí: čistá změna nula může znamenat
   pět poskytovatelů, kteří ubyli, a pět nových.
4. **Doporučení:** zvlášť uvést počet nově uzavřených a ukončených smluv a u ukončených důvod
   v členění ukončení činnosti poskytovatele / výpověď poskytovatele / výpověď pojišťovny /
   převod praxe na nástupce.
5. Změny se uvádějí vždy, i v první zprávě pojišťovny. Kdo nemá loňský stav v členění podle metodiky,
   sestaví změny z evidence smluv (data účinnosti smluv a dodatků). Že loni zpráva nevznikla, není
   důvod změny vynechat: VZP, OZP a RBP je za rok 2026 uvedly nebo umožnily spočítat.

## Čl. 9 Pojištěnci

1. Počet pojištěnců se uvádí k rozhodnému dni podle evidovaného bydliště, v samostatné tabulce
   za kraje, okresy a ORP. Nestačí údaj vložený jen k jednotlivým oborům.
2. Součet území a řádku „Nezařazeno“ se rovná celkovému počtu pojištěnců pojišťovny.
3. **Doporučení:** u oborů s vymezenou populací uvést i odpovídající skupinu (děti a dorost
   u praktických lékařů pro děti a dorost, ženy od 15 let u gynekologie), aby šlo spočítat
   pojištěnce na úvazek.

## Čl. 10 Území se zájmem o uzavření smlouvy

1. U každého oboru a každého území je uveden jeden ze tří stavů: **zájem ano**, **zájem ne**,
   **nevyhodnoceno**. Území se nevynechává a obor také ne: prázdné pole nebo chybějící obor
   neznamená „ne“ a čtenář nemá, jak to poznat.
2. Zájem se uvádí ve stejném členění jako síť (§ 52a odst. 2 písm. d). Uvádět zájem po okresech
   u oboru, který se sleduje po ORP, nebo naopak po obcích, zákonné členění nenahrazuje.
   Podrobnější údaj (obec) je možný jako doplněk.
3. Pojišťovna u stavu „zájem ano“ uvede důvod kódem:

   | Kód | Důvod |
   |---|---|
   | D | není splněna místní dostupnost podle nařízení vlády |
   | K | kapacita sítě je pod referenční hodnotou pojišťovny (počet pojištěnců na úvazek) |
   | V | očekávaný úbytek kapacity (věk nositelů výkonu, ohlášené ukončení praxe) |
   | C | časová dostupnost: čekací doby nad limitem nařízení vlády |
   | J | jiný důvod, popsaný slovně |

4. Spolu se zprávou pojišťovna zveřejní pravidlo, podle kterého zájem určuje, tak, aby výsledek šel
   zopakovat:
   a) seznam kritérií, jejich váhy a prahy,
   b) referenční hodnotu pro každý obor a z čeho je spočítaná,
   c) čím se síť dělí: vlastními pojištěnci, nebo všemi obyvateli území,
   d) kdy a kým se výsledek upravuje ručně (podnět pobočky, stížnosti).
   Slovní popis postupu bez čísel nestačí. Bez nich nejde vysvětlit, proč jedna pojišťovna hlásí zájem
   ve čtyřech pětinách území a jiná v desetině. Pravidlo nepatří jen do vnitřního předpisu, protože
   ten se na žádost nemusí podařit získat (RBP ho v prosinci 2026 odmítla vydat).
5. **Doporučení:** uvést, jakou kapacitu pojišťovna v území hledá (úvazky), a zda jde o novou
   smlouvu, nebo o rozšíření stávající.
6. Pokud pojišťovna v oboru zájem nemá nikde, uvede to výslovně u oboru.
7. Označí-li pojišťovna v oboru všechna území, uvede „plošný zájem“ a důvod za celý obor, a pokud to
   umí, vyznačí území, kde je potřeba největší. Mapa, na které je vybarvené všechno, neříká, kde péče
   chybí.

Takto ano: „ORP Kraslice, praktické lékařství: zájem ano, důvod V, hledáno 1,0 úvazku“.
Takto ne: seznam obcí bez vazby na ORP; věta „pojišťovna síť průběžně vyhodnocuje“.

## Čl. 11 Pravidla pro uzavírání smluv

1. Pravidla podle § 52a odst. 3 se zveřejňují na stejném místě jako zpráva a zpráva na ně odkazuje.
2. **Doporučení:** pravidla obsahují aspoň postup podání nabídky, kritéria hodnocení, lhůtu
   pro odpověď uchazeči a kontakt.

## Čl. 12 Forma zveřejnění

1. Dokument nese název „Zpráva o síti smluvních poskytovatelů podle § 52a zákona č. 48/1997 Sb.“,
   rok, rozhodný den, datum zveřejnění a číslo verze.
2. Zákon formu neurčuje; žádá jen zveřejnění na internetových stránkách pojišťovny. Odstavce
   3 až 5 jsou proto **doporučení**.
3. Zpráva se zveřejňuje jako dokument ke stažení (PDF) a zároveň jako datové soubory
   ve strojově čitelném formátu podle přílohy 1 (CSV nebo XLSX). PDF ani PDF/A za takový soubor
   nepovažujeme: podle § 3a zákona č. 106/1999 Sb. jde o formát, ze kterého program snadno získá
   jednotlivé údaje. Pojišťovna, která tabulky v XLSX má, je zveřejní rovnou. Interaktivní report může zprávu doplnit,
   ne nahradit: nejde archivovat ani doložit, co v něm bylo k 30. listopadu.
4. Zpráva má trvalou adresu. Zprávy z minulých let zůstávají dostupné.
5. Oprava po zveřejnění se provede novou verzí s datem a popisem změny; původní verze zůstane
   dostupná.
6. **Doporučení:** pojišťovna pošle datové soubory ministerstvu, které je zveřejní na jednom místě.

## Čl. 13 Kontroly před zveřejněním

Pojišťovna před zveřejněním ověří:

1. každý obor z nařízení vlády je ve zprávě a má všechna území své úrovně;
2. součet území a řádku „Nezařazeno“ odpovídá republikovému údaji (u pracovišť, úvazků
   a pojištěnců přesně; u poskytovatelů se zdůvodněným rozdílem podle čl. 6 odst. 3);
3. počet poskytovatelů k rozhodnému dni = počet k 1. říjnu předchozího roku + přibylí − ubylí;
4. každé území má u každého oboru stav zájmu;
5. součet pojištěnců odpovídá počtu pojištěnců pojišťovny k rozhodnému dni;
6. kódy území odpovídají platným číselníkům ČSÚ.

## Čl. 14 Zavedení a přezkum

1. Metodika se poprvé použije pro zprávu se stavem k 1. říjnu 2027.
2. Po prvním roce ministerstvo s pojišťovnami vyhodnotí, které doporučené údaje se osvědčily,
   a metodiku upraví.
3. Ministerstvo v odpovědi z 22. 12. 2026 slíbilo zkušenosti z prvního roku vyhodnotit a sporné body
   s pojišťovnami projednat. Termín neuvedlo. Aby pravidla stihla zprávu za rok 2027, měla by být
   hotová před 1. říjnem 2027.

---

## Příloha 1: Datové soubory

Doporučený formát (zákon strojově čitelnou podobu nežádá): CSV, kódování UTF-8, oddělovač středník, desetinná čárka, první řádek názvy sloupců.
Čtyři soubory; klíčem je kód pojišťovny, rok, kód oboru a kód území.

**`sit.csv`** – síť a úvazky (čl. 6 a 7)

| Sloupec | Význam | Povinné |
|---|---|---|
| `zp` | kód pojišťovny (111, 201, 205, 207, 209, 211, 213) | ano |
| `rok` | rok zprávy | ano |
| `obor_kod`, `obor_nazev` | obor podle nařízení vlády | ano |
| `odbornosti` | kódy smluvních odborností zahrnutých do oboru | ano |
| `uroven` | kraj / okres / orp | ano |
| `uzemi_kod`, `uzemi_nazev` | území podle číselníku ČSÚ, nebo „Nezařazeno“ | ano |
| `poskytovatele` | počet smluvních poskytovatelů (IČO) | ano |
| `pracoviste` | počet pracovišť (IČP) | doporučeno |
| `mista` | počet míst poskytování | doporučeno |
| `uvazky_celkem` | úvazky všech nositelů výkonu | ano |
| `uvazky_lekari` | z toho lékaři a zubní lékaři | doporučeno |
| `uvazky_nlzp` | z toho nelékařští zdravotničtí pracovníci | doporučeno |
| `vek_prumer`, `osob` | průměrný věk nositelů výkonu a počet osob; pod pět osob prázdné | doporučeno |

**`zmeny.csv`** – změny za sledované období (čl. 8): klíč jako výše a sloupce
`poskytovatele_predtim`, `poskytovatele_nyni`, `pribyli`, `ubyli`, `uvazky_predtim`, `uvazky_nyni`,
doporučeně `smlouvy_nove`, `smlouvy_ukoncene`, `ukoncene_duvod_*`.

**`pojistenci.csv`** – pojištěnci (čl. 9): `zp`, `rok`, `uroven`, `uzemi_kod`, `uzemi_nazev`,
`pojistenci`, doporučeně `pojistenci_0_18`, `pojistenky_15_plus`.

**`zajem.csv`** – území se zájmem (čl. 10): klíč jako u sítě a sloupce `zajem` (ano / ne /
nevyhodnoceno), `plosny` (ano / ne), `duvod` (D, K, V, C, J), `duvod_popis`, doporučeně `hledane_uvazky`, `typ`
(nová smlouva / rozšíření).

## Příloha 2: Kontrolní seznam náležitostí

| # | Náležitost | Ustanovení |
|---|---|---|
| 1 | Zveřejněno na webu pojišťovny do 30. listopadu | § 52a odst. 1 |
| 2 | Stav k 1. říjnu | § 52a odst. 1 |
| 3 | Všechny obory nařízení vlády a domácí péče | § 52a odst. 1 písm. a), b) |
| 4 | Počet smluvních poskytovatelů | § 52a odst. 2 písm. a) |
| 5 | Úvazky lékařů, zubních lékařů a nelékařských pracovníků (nositelů výkonu) | § 52a odst. 2 písm. a) |
| 6 | Členění kraj / okres / ORP podle dojezdové doby | § 52a odst. 2 písm. a) body 1 až 3 |
| 7 | Změny v síti za 1. 10. až 30. 9. | § 52a odst. 2 písm. b) |
| 8 | Pojištěnci podle bydliště v kraji, okresu a ORP | § 52a odst. 2 písm. c) |
| 9 | Území se zájmem ve stejném členění jako síť | § 52a odst. 2 písm. d) |
| 10 | Zveřejněná pravidla postupu před uzavřením smlouvy | § 52a odst. 3 |

## Příloha 3: Co zprávy za rok 2026 ukázaly a který článek to řeší

| Zjištění u zpráv 2026 | Článek |
|---|---|
| Jedna pojišťovna počítá poskytovatele, jiná pracoviště, další pracoviště s hlavním místem | čl. 3, čl. 6 |
| Úvazky někde jen lékařů; u přístrojových oborů chybí | čl. 7 |
| Dvě odbornosti sloučené do jednoho oboru; obor chybí | čl. 4 |
| Změny v síti chybí, nebo jsou jen dva stavy vedle sebe | čl. 8 |
| Pojištěnci jen u oborů, ne samostatně | čl. 9 |
| Zájem v jiném členění než síť; u části oborů chybí | čl. 10 odst. 1, 2 a 6 |
| Podíl území se zájmem od 9 % do 83 % při podobné síti | čl. 10 odst. 3 a 4 |
| Tři hlasy pojišťoven ze sedmi se na jednom oboru a území sejdou stejně často, jako kdyby je rozmístila náhoda | čl. 10 odst. 4 |
| Zájem ve všech územích oboru (ZPŠ 7 oborů, VoZP 3, OZP 1, ZP MV ČR 1) | čl. 10 odst. 7 |
| Prázdné pole znamenalo „zájem nemáme“, ale zpráva to neříkala | čl. 10 odst. 1 a 6 |
| Zpráva jen jako interaktivní report; dokumenty neoznačené jako zpráva | čl. 12 |
| Součty území nesedí na řádek „Celkem“; poskytovatelé mimo území | čl. 5 odst. 5, čl. 13 |

## Otevřené otázky

- Může ministerstvo metodiku vydat jako závaznou, nebo jen jako doporučení? Neověřeno; samo mluví
  o doporučení nebo výkladovém stanovisku.
- Ministerstvo teď vyhodnocuje, jestli zprávy za rok 2026 mají zákonné náležitosti. Výsledek zatím není.
- Pokuta podle § 44 odst. 5 písm. g) míří na nezveřejnění zprávy. Zda dopadá i na zprávu
  zveřejněnou neúplně, je věc výkladu. Řízení ministerstvo v roce 2026 nezahájilo.
- Název personální přílohy smlouvy a přesná definice nositele výkonu se mají ověřit proti
  rámcovým smlouvám a seznamu zdravotních výkonů.
- Referenční hodnoty pro kód K (pojištěnci na úvazek) metodika záměrně neurčuje; společná
  hodnota by vyžadovala dohodu pojišťoven a ministerstva.
