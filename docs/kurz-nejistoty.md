# Kurz: otevřené body k ověření

Body, které autoři modulů nedokázali ověřit z primárního zdroje (21. 12. 2026).
Do veřejného textu kurzu se nedostaly; vydavatel je projde a rozhodne.

## Stav po druhé revizi (21. 12. 2026)

Všech osm modulů prošlo nezávislou revizí proti primárním zdrojům. Nalezené chyby jsou opravené
a tvrzení bez dohledatelného zdroje vypuštěná. Rozpory v explainerech, které zmiňují oddíly níže,
jsou vyřešené (viz `docs/decisions-log.md`, záznam z 21. 12. 2026).

Vypuštěno jako nedoložené: počet hlasů ve 3. čtení zákona 273/2026 Sb., podíl dvou krajů na růstu
doplatků (70 %), počet pojišťoven v 90. letech (27), nezdrojované věty o zastáncích a kriticích
přerozdělení, „většina výpadků má registrovanou náhradu“, tvrzení, že stát nebuduje žádné centrální
úložiště dat, srovnání národních čísel ÚZIS s průměrem OECD u infarktu a mamografie, odpovědnost
pojišťoven za pohotovost „podle důvodové zprávy“, podmínka nepřeregistrace u fondu prevence.
Vybrané pojistné tří pojišťoven za rok 2024 je zaokrouhleno, protože přesnou roční hodnotu MZ neuvádí.

Zůstává ověřeno jen přes články webu nebo datový kontrakt, primární dokument se nepodařilo otevřít:
datové sady ÚZIS na nzip.cz (centrové léky 43,8 mld. Kč, OIS-11-20, PPS-08-03, NR-28-02), otevřená
data SÚKL (1 420 výpadků), OECD SHA (2,7 % na prevenci) a počet konzultací, Eurostat (platby z kapsy,
hlth_cd_asdr2), kontrolní závěr NKÚ 25/07, sněmovní tisk 373, data nařízení (EU) 2021/2282 pro roky
2028 a 2030, plný text vyhlášky 205/2026 Sb. Zda ministerstvo někdy uložilo pojišťovně pokutu
podle § 44 odst. 5 písm. e) zákona 48/1997 Sb., se nepodařilo zjistit; kurz to tak i říká.

## Modul 1: Kudy tečou peníze

- Počet 6,016 mil. státních pojištěnců pro rok 2027 a čísla ze sněmovního tisku 280 byly převzaty ze sekundárních zdrojů (HSPA články a důvodová zpráva), originální PDF se nepodařilo otevřít.
- Schválení Senátem 25. 11. 2026 je z ČTK, vyhlášení 18. 12. 2026 z textu ve Sbírce. Obsah ostatních článků zákona č. 273/2026 Sb. nebyl zkontrolován.
- Rozdělení pojistného zaměstnavatel/zaměstnanec (9 % a 4,5 %) nebylo v zákoně ověřeno a v textu není.
- Znění zákonů bylo čteno přes databázi DirectCase, protože zakonyprolidi.cz nebylo dostupné. Zákaz příspěvků z fondu prevence pro dospělé s dluhem od 1. 1. 2026 nebyl znovu ověřen.
- Číslo vyhlášky 205/2026 Sb. pochází z newsletteru HSPA a v textu se neuvádí. Použit je jen tisk. zpráva MZ.
- Podíly pojišťoven jsou redakční odvození z měsíčních výsledků přerozdělování. Ministerstvo je samo nezveřejňuje.
- Podíl státu na toku peněz (asi 30 %) je vlastní výpočet 151,5 / 498,1 z údajů MZ.
- Platby z kapsy za rok 2024: ČSÚ uvádí 13,6 % (předběžně), Eurostat 14,06 %.
- Počet pojišťoven v 90. letech a hodnota podílu VZP 74 % pocházejí z druhotného zdroje.
- Výsledek hospodaření za rok 2025 není k 21. 12. 2026 znám, plán 2026 je pouze plán.
- Údaje v explainerech na webu (VZP 60 %, platba státu 2 050 Kč, deficit 15,5 / −12,7 mld. Kč, rezervy 47,7 na 41,7 mld. Kč) neodpovídají novějším zdrojům a nebyly použity.

## Modul 2: Jak se platí za péči

- Znění § 17 zákona č. 48/1997 Sb. bylo čteno v databázi Paragrafiq (znění k 21. 12. 2026, složené z přijatých novel včetně zákona č. 197/2026 Sb.). Konsolidované znění v e-Sbírce nebylo porovnáno, vydavatel by ho měl před zveřejněním ověřit.
- Plný text vyhlášky č. 205/2026 Sb. se nepodařilo číst (na esipa.cz je dostupná jen hlavička a ukázka). Parametry roku 2027 vycházejí z důvodové zprávy ministerstva z listopadu 2026 a z jeho tiskové zprávy. Drobné odchylky mezi důvodovou zprávou a vyhlášlým textem nejsou vyloučeny.
- Kapitační sazby jsou uvedeny pro rok 2026 (vyhláška č. 432/2025 Sb.). Sazby pro rok 2027 jsem nezjišťoval, známý je jen průměrný růst úhrad praktických lékařů o asi 5,3 % a růst úhrady za epizodu péče na 90 Kč.
- Počet segmentů s dohodou je ověřen pro roky 2025 (3 ze 14), 2026 (3 z 15) a 2027 (11 plus jedna částečná dohoda z 15) podle důvodových zpráv ministerstva. Starší roky a tvrzení náměstka ministra, že se shoda na většině prostředků podařila jen jednou, jsou neověřené, jde o názor v newsletteru Občan v síti.
- Propočet Asociace českých a moravských nemocnic (3,9 mld. Kč) a tabulky relativních vah a úhrad u hypertenze pocházejí z newsletteru Občan v síti. Aritmetika (relativní váha krát 84 000 Kč) odpovídá, váhy samotné jsem neověřil v definičním manuálu CZ-DRG. Vzorec úhrady v CZ-DRG (relativní váha krát základní sazba) potvrzuje newsletter, ne portál drg.uzis.cz, který vzorec neuvádí.
- Stav novely zákona o pojistném (mimořádná valorizace platby za státní pojištěnce o 13 mld. Kč) a novely zákona o rozhodčím panelu a víceletých dohodách k 21. 12. 2026 jsem neověřil. Text je formuluje jako očekávané a připravované.
- Odkaz na prohlížeč MKN-10 (mkn10.uzis.cz) se nepodařilo načíst, převzat je z explaineru mkn_10. Výrok o tom, že se diagnózy zapisují kódy MKN-10, by měl vydavatel ověřit na stránce ÚZIS.
- Soudní rozhodnutí v případu jsou převzata z kauzovníku webu a z databáze DirectCase. Nálezy jsem nečetl celé, u Pl. ÚS 5/15 a Pl. ÚS 49/18 vychází popis z právních vět. Nález Pl. ÚS 19/16 je v případu uveden jen stručně.
- Explainery webu obsahují údaje, které neodpovídají primárním zdrojům. Explainer dohodovaci_rizeni uvádí pro rok 2026 dohodu v „6 z 15“ segmentů a ve vyhlášce „9 z 15“, odůvodnění vyhlášky uvádí 3 z 15. Explainer cz_drg uvádí variabilitu základní sazby mezi kraji kolem 1,7krát, vyhláška 2027 ale pracuje se sazbami podle typu poskytovatele. Tyto údaje jsem do modulu nepřevzal, vydavatel by měl explainery opravit.
- Seznam zdravotních výkonů: počet výkonů (explainer uvádí asi 6 000), novela s 112 novými výkony od ledna 2027 a tvrzení o bodových hodnotách beze změny od roku 1998 jsem do modulu nezahrnul, protože je nemám ověřené v primárním zdroji.

## Modul 3: Léky a nové technologie

- Znění zákonů 48/1997 Sb., 378/2007 Sb., 372/2011 Sb. a vyhlášky 376/2011 Sb. bylo čteno v databázi Paragrafiq (znění k 21. 12. 2026, u zákona 48/1997 Sb. složené po 197/2026 Sb.), ne v oficiální e-Sbírce. Vydavatel by měl před zveřejněním paragrafy pohledem v e-Sbírce zkontrolovat.
- Explainery lpod_lekovy_trh_2026, sukl, hta a specializovana_centra obsahují údaje, které neodpovídají čtenému zákonu, a do modulu nebyly převzaty: čísla paragrafů u LPOD (§ 33b–33f a sankce 50 mil. Kč), povinnost dodávek „30–60 dní“ (zákon: jedna nebo dvě průměrné měsíční dodávky, § 33a), označení „kondicionální úhrada od 2022“ u přípravků podle § 39d (dnes dočasná úhrada, znění od 1. 1. 2026), „reaudit každé 4 roky“ u center (zákon: status na 5 let) a pacientské organizace v § 39g odst. 9. Doporučujeme explainery opravit.
- Přesné znění ustanovení o automatickém zákazu vývozu při označení „omezená dostupnost“ jsme nečetli (nástroj pro čtení zákonů přestal být dostupný). MZ a SÚKL popisují, že označený přípravek je chráněn před vývozem. Výši pokut za porušení povinností k LPOD proto modul neuvádí.
- Hodnota prahu 1,2 mil. Kč za QALY pochází z komentáře ministerstva z roku 2019. Aktuální hodnotu pro rok 2026/2027 ani interní postup SÚKL (SP-CAU-028, Postup pro posuzování analýzy nákladové efektivity) se nepodařilo otevřít a ověřit. Text proto netvrdí, jak se k hodnotě SÚKL staví v konkrétním rozhodnutí.
- Data zahájení společných klinických hodnocení pro vzácná onemocnění (13. 1. 2028) a pro všechny nové přípravky (13. 1. 2030) vycházejí z nařízení 2021/2282, ale text nařízení na EUR-Lex nebyl dostupný. Stránka Evropské komise potvrzuje použitelnost od 12. 1. 2025. Zmínka o zprávě o společném hodnocení v § 39f zákona 48/1997 Sb. vychází z úryvku, ne z přečtení celého ustanovení.
- Skutečnou průměrnou délku řízení o úhradě jsme z primárního zdroje neověřili. Explainery uvádějí 12 až 18 měsíců podle analýzy průmyslové asociace, to modul nepřebírá.
- Počet aktivních výpadků 1 420 je z indikátoru vypadky_leciv_aktivni (otevřená data SÚKL, stav k 1. 10. 2026). Hodnota 43,8 mld. Kč u centrových léků je v datech webu označena jako počáteční (seed) a měla by být před zveřejněním ověřena u ÚZIS.
- Data potvrzení pokut ÚOHS v kauze kartelu se mezi zdroji liší (rozhodnutí předsedy 12. 11. 2007, právní moc 13. 11. 2007, tisková zpráva 15. 11. 2007); text uvádí jen listopad 2007.
- Modul se nezabývá úhradou zdravotnických prostředků používaných při výkonech ani úhradami v dohodovacím řízení.

## Modul 4: Kdo opravdu rozhoduje

- Správní rada VZP: v explaineru pojistovny na webu je poměr obrácený (10 PS a 20 vláda) a odkazuje na § 10 zákona 551/1991. Platné znění od 1. 1. 2026 (§ 20 odst. 2) říká 10 členů jmenuje vláda a 20 volí Poslanecká sněmovna. Explainer je potřeba opravit.
- Explainer profesni_komory na webu uvádí dohled ministerstva podle „§ 4 zákona 220/1991“, disciplinární ustanovení „§ 13 až 18“ a rozhodnutí Pl. ÚS 40/06. V platném znění zákona 220/1991 jsem takové ustanovení o dohledu ministerstva nenašel a rozhodnutí ÚS jsem neověřoval. V modulu proto nic z toho není. Čísla členů komor (56 000, 9 000, 13 000) jsem nedohledal a nepoužil.
- Seznam organizací zřízených MZ pochází z března 2023. Celkový počet 67 je můj součet položek na stránce, stránka počet sama neuvádí. Aktuální počet je potřeba ověřit u ministerstva.
- Čísla o poradních orgánech (103, 45, 994, 511, 53 a pravidlo o vetu v pracovní skupině k SZV) pocházejí z dat webu (ppo.json, stav k 1. 6. 2026, a analýzy z 22. 8. 2026). Originální statut a jednací řád PS k SZV (PDF na ppo.mzcr.cz) se z prostředí nepodařilo stáhnout, takže pravidlo o dvou hlasech proti je převzato z analýzy webu.
- Zda zákon 159/2006 Sb. dopadá na členy poradních orgánů MZ, je výklad: v § 2 nejsou vyjmenováni a nepatří ani mezi členy orgánů právnických osob zřízených zákonem. Vychází z textu zákona a z analýzy webu, ne z rozhodnutí soudu či Ministerstva spravedlnosti.
- Zřizování nemocnic kraji (obecně) vychází z § 14 odst. 3 zákona 129/2000 Sb. o oprávnění zřizovat právnické osoby, konkrétní zřizovatelské vztahy k nemocnicím jsem v primárních zdrojích neověřoval (explainer sit_nemocnic je neověřený). Číslo paragrafu jsem určil z pořadí v textu.
- U pohotovostní služby jsem nenašel zákonné ustanovení, které by ukládalo kraji ji zřizovat. Text proto jen popisuje definici (§ 7a zákona 372/2011) a roli kraje jako zřizovatele nemocnic. Roli krajů při zajištění pohotovostí je třeba ověřit u krajů nebo v koncepci MZ.
- Číslo odstavce u pacientských organizací ve věcech úhrad léčiv vzácných onemocnění (§ 39da zákona 48/1997 Sb.) jsem určil z textu zákona, ne z oficiální sbírky. U počtu pacientských organizací na seznamu MZ (explainer uvádí asi 140) jsem aktuální číslo nedohledal.
- Případ odvolávání ředitelů vychází z kauzníku webu (kauzy.json) a jeho zdrojů (tiskové zprávy MZ, ČT24). Rozsudek městského soudu z dubna 2025 je podle kauzníku nepravomocný, aktuální stav řízení jsem neověřoval.

## Modul 5: Síť a dostupnost péče

- Vysvětlující texty webu (nv_307_2012, dostupnost_pravni_ramec, odpovednost_dostupnost, pohotovosti_2026, specializovana_centra, sit_nemocnic) jsou s platným zněním NV 307/2012 Sb. v rozporu: uvádějí např. 35 minut ke specialistům, 30 týdnů na endoprotézu, 12 měsíců na elektivní výkony, pokutu do 10 mil. Kč podle § 45a zákona 48/1997 Sb. a zmocnění § 46 odst. 2. Platné znění (příloha 1: 35/45/60/90/120 minut; příloha 2: kyčel a koleno 52 týdnů, katarakta 30 týdnů) a absence § 45a jsem ověřil, ale doporučuji tyto explainery před publikací opravit.
- Neověřil jsem v plném rozsahu zákon 48/1997 Sb. na existenci jiné sankce pro pojišťovnu za porušení § 46 (např. v dohledových ustanoveních o ministerstvu); tvrzení o absenci pokuty je omezeno na to, co jsem v platném znění nenašel. Také jsem neověřil, kdo a jakým postupem nad pojišťovnami vykonává dohled nad plněním dostupnosti.
- Kdo je ze zákona odpovědný za pohotovosti od 2026, jsem převzal z tiskové zprávy VZP (7). Přesnou legislativní konstrukci (zda se mění § 110 zákona 372/2011, jak uvádí explainer pohotovosti_2026, nebo se jedná o jiné ustanovení) jsem v textu zákonů neověřil. Údaj o počtu dětských pracovišť (82 nebo 80) a počtu míst povinné sítě (96, 97, 99) se v pramenech VZP liší.
- Počty center vysoce specializované péče (kardiocentra, iktová centra, traumacentra, perinatologická centra) z explaineru specializovana_centra a lhůta reaudítu 4 roky jsem neověřil a v modulu je neuvádím. Zákon (§ 112) hovoří o pěti letech platnosti statusu. Počet 16 onkologických center a spádová odpovědnost od 1. 1. 2027 vychází z článku HSPA Monitoru o tiskové zprávě MZ, nikoli přímo z výzvy.
- Rozdělení nemocnic podle zřizovatele (kraje, města, soukromé a církevní) a podíl soukromých sítí jsem nedohledal v primárním zdroji. Uvádím jen ministerstvem zřizované nemocnice (11 fakultních, Homolka, 13 psychiatrických) ze seznamu MZ.
- Zdroje 11 a 14 až 17 jsou články vlastního webu a mají relativní URL, protože úplná veřejná adresa nebyla v podkladech k dispozici. Vydavatel musí doplnit absolutní adresy a u údajů z NKÚ 25/07, Eurostatu a ÚZIS vložit přímé odkazy na primární datové sady.
- Průměrné čekací doby (65 týdnů kyčel, 43 až 115 týdnů koleno podle krajů) pocházejí z dotazníkového šetření ÚZIS zprostředkovaného iROZHLAS; 15 procent zařízení neodpovědělo a primární výkaz jsem nestahoval. Indikátor cekaci_doba_kycel je na webu označen jako preliminary.
- Údaje v kauze Vrchlabí jsou z let 2011 a 2015 a pocházejí z jednoho vydavatele (E15, ČT24). Výsledek sporu po roce 2015 není znám.
- Počet sedmi zdravotních pojišťoven je obecně známý údaj (§ 40 odst. 1 zákona 48/1997 Sb. je vyjmenovává), ale konkrétní výčet jsem v textu nečetl.
- Zprávy o síti podle § 52a, které pojišťovny měly zveřejnit do 30. 11. 2026, jsem nekontroloval, zda je všechny zveřejnily a v jaké kvalitě.
- Zdroj 11 byl relativní odkaz, převeden na https://skorezdravotnictvi.cz/clanek-audit-urgentnich-prijmu-2026; ověřit.
- Zdroj 14 byl relativní odkaz, převeden na https://skorezdravotnictvi.cz/clanek-sousede-dostupnost; ověřit.
- Zdroj 15 byl relativní odkaz, převeden na https://skorezdravotnictvi.cz/clanek-onkologie-spadova-odpovednost-koc-2027; ověřit.
- Zdroj 16 byl relativní odkaz, převeden na https://skorezdravotnictvi.cz/clanek-diabetes-senzory-kraje-2025; ověřit.
- Zdroj 17 byl relativní odkaz, převeden na https://skorezdravotnictvi.cz/clanek-geripro-geriatricke-ambulance-2026; ověřit.

## Modul 6: Primární péče a prevence

- Číslo 44,2 % praktiků pro dospělé nad 60 let (NR-ZP k 31. 12. 2022, 6 905 aktivních) je převzaté z článku HSPA Monitoru o reformě primární péče, který na ÚZIS odkazuje; původní tabulku jsem neotevřel a novější hodnotu (2024 nebo 2025) jsem nenašel. Údaj o podílu 65+ a 60+ u dětských praktiků je ze Zdravotnického deníku (data ÚZIS), ne přímo z ÚZIS.
- Datové sady ÚZIS na nzip.cz a datanzis.uzis.gov.cz (OIS-11-20, PPS-08-03, NR-28-02) nebyly z mého prostředí dostupné. Čísla 1 538, 1 491, 5 354, 5 521, 8,23 mil., 1 394 a 1 716 (OIS-11-20), údaj o krajských rozdílech prohlídek 49,9 až 60,5 % (PPS-08-03) a 24,6 % očkovaných proti chřipce (NR-28-02) jsou převzatá z článků webu, které na sady odkazují. Čísla 57,5 % a 49,8 % u prohlídek jsem ověřil v tiskové zprávě MZ ze 7. 12. 2026.
- Tvrzení, že data o prohlídkách vycházejí z vykázaných výkonů (NRHZS), pochází z článku webu k datové sadě PPS-08-03. Samotnou datovou sadu jsem nemohl otevřít.
- Sněmovní tisk 373 (poslanecký návrh na očkování v lékárnách, doručen 20. 11. 2026, rozsah 18 až 64 let, chřipka a covid-19) je doložen jen článkem HSPA Monitoru. Server psp.cz byl z mého prostředí nedostupný, takže jsem neověřil obsah tisku ani jeho stav po 2. 12. 2026. Stejně tak jsem znovu neotevřel záznam o námitce České lékařské komory ve VeKLEP; pochází z předkládací zprávy popsané ve stejném článku.
- Podíly 6,4 % (praktici), 54,6 % (lůžková péče) a 0,8 % (fond prevence) jsou moje výpočty z tabulky v důvodové zprávě k úhradové vyhlášce 2027 (řádky 1.2, 2 a II, celkové náklady 583,66 a 604,94 mld. Kč). Částky jsou odhady nákladů, ne konečné úhrady. Explainer primarni_pece a článek o reformě primární péče uvádějí podíl praktiků 4 až 5 % (zhruba 25 mld. Kč) a ten s důvodovou zprávou nesouhlasí; vydavatel by měl text opravit.
- Čísla o počtech praktiků, zubařů a gynekologů (5 500, 7 700, 1 800) a o tom, že praktik tvoří 4 až 5 % objemu, z článku o reformě primární péče jsem nepoužil, protože je nelze ověřit. Explainer kompetence_nelekarske_2026 má stav needs_verification (verified_at 2026-07-06) a obsahuje tvrzení neověřená v tomto modulu (např. mezinárodní srovnání, harmonogram novel, podíl 30 % praktiků v důchodovém věku); použil jsem jen ověřené údaje z Sbírky zákonů a newsletteru ministerstva.
- Výdaje na prevenci: uvádím OECD (méně než 3 %) a hodnotu 2,7 % (2023) z databáze OECD odkazované z indikátoru webu. Srovnání s průměrem OECD (3,2 %) a tvrzení „o pětinu méně“ jsem nepoužil, protože jsem je neověřil; podle uvedených čísel je rozdíl spíš šestina.
- Údaj ČSÚ o naději dožití se vztahuje k období 2024 až 2025; neověřil jsem, zda jde o dvouletý průměr, ani hodnotu pro Karlovarský kraj. Ústecký kraj a Praha jsou krajní hodnoty podle stránky ČSÚ. Poměr příjmů a zdraví jsem nedokládal vlastním výpočtem a z mapy nelze usuzovat na příčinu.
- Počty případů spalniček (590 v roce 2019, 1 v roce 2023, 34 až 35 v roce 2024) a pokles proočkovanosti dětí do tří let z 98 na 84 procent jsou z médií citujících SZÚ. SZÚ dokument (02/2026) uvádí jen práh 95 % a schéma, ne roční počty. Údaj o nedostatečném vymáhání očkování je hodnocení kauzovníku webu, ne primární zjištění.
- Počet ambulantních kontaktů (9,0 na obyvatele, OECD 8,1 v roce 2024) beru z indikátoru webu, který odkazuje na OECD Health Statistics; přímo jsem datový portál OECD neotevřel. Údaj o 118 až 161 Kč za gynekologickou registrovanou pojištěnku je z European Observatory; hodnoty v úhradové vyhlášce pro gynekology jsem neověřil. Stránka European Observatory také uvádí, že praktici smějí předepisovat zhruba tisíc léků od července 2024, což nesedí s vyhláškou 119/2026 Sb. s účinností od 1. 7. 2026; použil jsem Sbírku zákonů.
- Podmínky bonusu za kvalitu 2026 platí pro vyhlášku 432/2025 Sb. Pětikorunový bonus v textu vyhlášky 205/2026 Sb. nenacházím, což odpovídá důvodové zprávě; Zda pojišťovny vlastními programy bonus nahradí, nevím; u 2027 jde zatím jen o důvodovou zprávu a text vyhlášky.

## Modul 7: Jak poznat, jestli systém funguje

- Zákon 325/2021 Sb. a popis architektury (data zůstávají u poskytovatelů) vycházejí z vysvětlujícího textu webu; zakonyprolidi.cz a text NCEZ se nepodařilo otevřít (NCEZ ukázalo jen názvy služeb) a Paragrafiq neměl kredity. Vydavatel má ověřit konkrétní paragrafy a formulaci „stát nebuduje centrální úložiště“.
- Odstup ročenky NZIS (přes rok) a údaj o ročence za 2023 vyšla v listopadu 2024 jsou z explaineru webu; stránku ÚZIS blokuje robots.txt, neověřeno. Evropské nařízení o EHDS záměrně není v textu, protože EUR-Lex nešel otevřít.
- Rozdíl OECD a Eurostatu u preventabilní úmrtnosti (142 vs. 173,86) a naděje dožití (79,9 vs. 80,1) text pouze konstatuje, příčiny (rok, věk, seznam příčin) neověřeny.
- Průměr OECD naděje dožití (cca 81,1) je dopočet z údaje, že Česko je o 1,2 roku pod průměrem. Skok ukazatele e-zdraví 51,1 na 77,4 (2023 na 2024) nebyl ověřen v metodice zdroje; text jen doporučuje ji zkontrolovat.
- Zařazení indikátorů do čtyř oblastí (ACSC jako procesy, AMI jako výstup) je převzato z klasifikace HSPA Monitoru, ne z textu OECD; ten jsem otevřel jen v abstraktu. Počty 122 indikátorů a 121/59 v dashboardu jsou z webu (hspa-prehled.html).
- URL stránek skorezdravotnictvi.cz (zdroje 2 a 13) jsou odvozeny z názvu souborů repa a domény uvedené na stránkách; vydavatel má potvrdit. Text o INDIKO vychází z tiskové zprávy MZ, na indiko.cz jsem viděl jen název; příklad s 12 pacienty je hypotetický výpočet.
- Zdroje 14 a 15 odkazují na úvodní stránky ÚZIS a Eurostatu, protože indikátory webu neuvádějí hlubší URL; konkrétní datasety: Eurostat hlth_cd_asdr2 a hlth_cd_aro (uvedeno v článku webu).

## Modul 8: Jak vzniká změna

- Zdroj 4, 10: články HSPA Monitoru jsou sekundární. Údaje o časové ose úhradové vyhlášky 2027 (VeKLEP 9. 9., připomínky do 23. 9., podpis 26. 10. 2026) vycházejí z článku a tiskových zpráv MZ z 26. a 27. 10. 2026. Primární tiskovou zprávu MZ jsem neotevřel. URL článků odpovídá souboru v repu, ne ověřené veřejné adrese.
- Čl. 16 odst. 3 Legislativních pravidel vlády dovoluje zkrátit lhůtu u vyhlášek o cenové regulaci na 5 pracovních dnů. Zda se tak týká i úhradové vyhlášky, jsem neověřoval, proto to text netvrdí.
- Údaje o 154 ze 172 hlasech a o datech čtení tisku 798 jsou převzaty z explaineru novela_zakon_290_2025. Stenozáznam (zdroj 19) a historii tisku (zdroj 3) jsem v této relaci neotevřel. Výpočet 326 dní vychází z uvedených dat.
- Zákon 290/2025 Sb. a důvodová zpráva (zdroje 2, 18, 20): obsah je převzat z ověřených textů webu, plné znění jsem znovu nestahoval.
- Údaje o přílepcích (8 z 855) jsou výstupem automatického zpracování otevřených dat Sněmovny k 15. 12. 2026. Soubor sám uvádí, že popisuje postup, ne protiústavnost. Počet se mění s každým novým tiskem.
- Pl. ÚS 19/13 a Pl. ÚS 7/25 (zdroje 15, 17) jsou citovány z kopií v databázi DirectCase a z kauzy uhradove-vyhlasky-soudy, ne z webu Ústavního soudu. Pl. ÚS 77/06 (kritérium věcné souvislosti) jsem znovu neotevřel, text jen cituje Pl. ÚS 24/07.
- Jednací řád Sněmovny: § 93 a 94 (druhé čtení) jsem neověřoval, proto text odkazuje jen na § 90 a § 95. Kvórum a přesné lhůty Legislativní rady vlády text neuvádí.
- Zdroj 9 (VeKLEP): odok.cz/portal/veklep/ je adresa převzatá z dat webu, provozovatele (Úřad vlády) ověřil až obsah legislativa.json. Tvrzení, že VeKLEP provozuje Úřad vlády, by vydavatel měl potvrdit.
- Stav pozdějších fází (zveřejnění podepsané úhradové vyhlášky 2027 ve Sbírce, osud novely úhrad zdravotnických prostředků ve vládě a Sněmovně) se od října a listopadu 2026 mohl změnit.

## Rozpory v explainerech webu (data/explainers.json)

Autoři modulů při ověřování narazili na tvrzení v explainerech, která neodpovídají platnému znění předpisů nebo novějším primárním zdrojům. Do kurzu je nepřevzali. Explainery zůstaly beze změny a čekají na opravu (samostatný PR třídy B).

- `nv_307_2012`, `dostupnost_pravni_ramec`, `odpovednost_dostupnost`: dojezdové doby a čekací lhůty neodpovídají přílohám NV 307/2012 Sb. Dojezd 35 minut platí jen pro praktické lékaře, praktické lékaře pro děti a dorost, gynekologii, zubní lékaře a lékárny, ostatní ambulantní obory mají 45 až 120 minut. Endoprotéza kyčle a kolena má lhůtu 52 týdnů, katarakta 30 týdnů. Pokuta do 10 mil. Kč podle „§ 45a“ zákona 48/1997 Sb. v platném znění není, § 45a tam neexistuje. Explainery si navíc odporují i mezi sebou.
- `pojistovny`: obrácený poměr ve správní radě VZP. Podle § 20 odst. 2 zákona 551/1991 Sb. (znění od 1. 1. 2026) jmenuje vláda 10 členů a Sněmovna volí 20. Dozorčí rada má 13 členů (3 vláda, 10 Sněmovna). Zaměstnanecké pojišťovny: 5 + 5 + 5. Dál zastaralá čísla: podíl VZP „60 %“ (říjen 2026: 57,2 %), platba státu 2 050 Kč (2026: 2 188 Kč, 2027: asi 2 368 Kč).
- `deficit_zdravotniho_pojisteni`: deficit 15,5 mld. / −12,7 mld. a rezervy 47,7 → 41,7 mld. Kč neodpovídají odůvodnění úhradové vyhlášky 2027 (fondy 43,2 mld. Kč k 31. 12. 2025, odhad 33,2 mld. na konci 2026, saldo plánů 2026 kolem −15 mld.).
- `dohodovaci_rizeni`: pro rok 2026 uvádí dohodu „6 z 15“ a jinde „9 z 15“ segmentů. Důvodová zpráva MZ uvádí 3 z 15 (2025: 3 ze 14, 2027: 11 + 1 částečná z 15).
- `cz_drg`: „variabilita základní sazby mezi kraji asi 1,7krát“ neodpovídá vyhlášce 2027, která pracuje se sazbami podle typu poskytovatele (centrální sazba 84 000 Kč).
- `profesni_komory`: dohled MZ podle „§ 4“, disciplinární ustanovení „§ 13–18“ a odkaz na Pl. ÚS 40/06 se v zákoně 220/1991 Sb. nepotvrdily. Disciplinární pravomoc má čestná rada komory (§ 13 a § 18), o opravném prostředku rozhoduje soud. Počty členů komor (56 000, 9 000, 13 000) bez primárního zdroje.
- `lpod_lekovy_trh_2026`: čísla paragrafů § 33b–33f, sankce 50 mil. Kč a „30–60 dní“ dodávek neodpovídají zákonu 378/2007 Sb. (§ 33a jedna až dvě průměrné měsíční dodávky, § 33b příznak omezené dostupnosti). Číslo zákona „456/2025 Sb.“ má být 456/2023 Sb.
- `sukl`: vysoce inovativní přípravky nejsou „kondicionální úhrada od 2022“, ale dočasná úhrada podle § 39d ve znění od 1. 1. 2026. „§ 39g odst. 9“ o pacientských organizacích je špatně, odstavec 9 řeší 30denní zkrácené řízení.
- `hta`: lhůta 75 dnů platí pro samostatné řízení a 165 dnů pro společné řízení o ceně a úhradě (§ 39g odst. 2 zákona 48/1997 Sb.), ne „75 pro cenu a 165 pro úhradu“.
- `specializovana_centra`: „reaudit každé 4 roky“ neplatí, status se podle § 112 zákona 372/2011 Sb. uděluje na 5 let.
- `primarni_pece` a článek `clanek-reforma-primarni-pece-2027`: praktici nedostávají „4–5 % (asi 25 mld. Kč)“, podle důvodové zprávy k úhradové vyhlášce 2027 je to zhruba 6,4 % (37,6 mld. Kč z 583,7 mld.).
- `prevence_jako_politika`: „o pětinu pod OECD“ podle čísel v repu (2,7 % proti 3,2 %) vychází spíš na šestinu.
- `kompetence_nelekarske_2026`: má stav `needs_verification`, kurz z něj nic nepřebírá.
