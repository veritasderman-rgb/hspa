# Decisions log — HSPA Monitor

Záznam strategických rozhodnutí, odstranění a změn, které **NESMÍ být znovu zaváděny** bez explicitního souhlasu uživatele. Pomáhá novým session vyhnout se re-implementaci odstraněných featur.

Formát: každá položka má `Datum`, `PR`, `Co`, `Proč`, `Důsledek`.

---

## 2027-01-01 — Potvrzování odběru, denní strop e-mailů kurzu a token až u zápisu

- **PR**: `claude/bezpecnost-audit`, třída C
- **Co**: Přihláška k newsletteru se zapíše do Breva až po potvrzení odkazem z e-mailu (platí 7 dní, potvrzuje se tlačítkem). Kurz pošle na jednu adresu nejvýš 6 e-mailů o modulech denně, certifikát za celý kurz strop nemá. Připomínky kurzu bez `CRON_SECRET` neběží. Workflow instalují balíčky s `npm ci --ignore-scripts` a token správce dostane až krok, který zapisuje do repa.
- **Proč**: Bezpečnostní audit z 1. 1. 2027.
- **Důsledek**: **Nevracet** jednostupňové přihlášení ani `token:` s `AUTOMERGE_TOKEN` v kroku `actions/checkout`. Nový workflow, který pushuje, si token nastaví v kroku s pushem.

## 2027-01-01 — Srovnávač pojišťoven je veřejný (rozhodnutí vydavatele)

- **PR**: `claude/srovnavac-verejny`, třída C; připravila AI na přímé zadání vydavatele
- **Co**: `middleware.js` s heslem je pryč. Všech 13 stránek srovnávače a dotazník mají `index, follow`, jsou v sitemapě a v hlavní navigaci (sekce Pojišťovny). Poprvé jsou veřejné i Zprávy o síti a Mapy sítě. Zákaz v `robots.txt` je zrušený. Hlavička srovnávače uvádí, že vydavatel je členem Správní rady VZP ČR.
- **Proč**: Repozitář je veřejný, heslo na webu proto data nechránilo (bezpečnostní audit 1. 1. 2027). Ruší rozhodnutí z 21. 11. a 10. 12. 2026.
- **Důsledek**: Heslo ani `noindex` nevracet. Odstavec o ČPZP na Mapách sítě čeká na vyjádření pojišťovny. Ruční hodnocení náležitostí § 52a a přepis odpovědí na žádosti zbývá ověřit proti dokumentům. Semafor zůstává prázdný. Proměnnou `POJISTOVNY_HESLO` ve Vercelu lze smazat.

## 2027-01-01 — Web se všude jmenuje Skóre zdravotnictví

- **PR**: `claude/znacka-skore`
- **Co**: Název „Skóre zdravotnictví“ nahradil „HSPA Monitor“ v hlavičce webu, v titulcích stránek, ve strukturovaných datech (`name`, starý název zůstává v `alternateName`), v RSS, v PWA manifestu, v patičce, v podpisu „redakce Skóre zdravotnictví“ a v nadpisech boxů s indikátory.
- **Proč**: Doména, sociální sítě i newsletter používají Skóre zdravotnictví. Čtenář z Googlu viděl jiné jméno v adrese a jiné na stránce.
- **Důsledek**: Nové stránky a články píšou `· Skóre zdravotnictví` v `<title>` a „redakce Skóre zdravotnictví“ v podpisu. V souvislém textu starších článků, v polích `source` v datech a v interní dokumentaci název HSPA Monitor zůstává, aby se neměnil obsah a citace. Kompas a zkratka HSPA pro metodiku se nemění.

## 2027-01-01 — Pohotovosti se obnovují jednou za měsíc vlastním během

- **PR**: `claude/pohotovosti-mesicne`, třída C
- **Co**: Nový workflow `pohotovosti-mesicne.yml` stáhne ordinační hodiny, jakmile jsou data starší než 21 dní (pokusy 2., 9., 16. a 23. dne v měsíci). Texty na stránkách mluví o měsíční obnově.
- **Proč**: Otevírací doba stará čtvrt roku může poslat člověka k zavřeným dveřím. Čtvrtletní běh 1. 1. 2027 navíc spadl na výpadku ÚZIS a zůstala data z 1. 10. 2026.
- **Důsledek**: Krok pohotovostí v `refresh.yml` zůstává jako pojistka.

## 2027-01-01 — Sitemapa bez šablon osob a pracovních skupin

- **PR**: `claude/sitemapa-bez-sablon`
- **Co**: `scripts/generate-sitemap.js` už nezapisuje `/pracovni-osoba?id=…` (475 adres) a `/pracovni-skupina?id=…` (113 adres). Stránky na webu zůstávají a vedou na ně odkazy z `pracovni-osoby.html` a `pracovni-skupiny.html`.
- **Proč**: Ve zdrojovém HTML mají všechny stejný titulek a prázdný obsah, plní je až JavaScript. Tvořily 588 z 1 395 adres sitemapy. Search Console k 1. 1. 2027: 618 stránek „Discovered – currently not indexed“.
- **Důsledek**: **Nevracet**, dokud stránky nebudou mít vlastní titulek a text už ve zdrojovém HTML.

## 2026-12-26 — Úhradová vyhláška: vyjednávací stůl ve 3D

- **Co**: Na `vyhlaska.html` přibyl nad posuvníky stůl s 15 zástupci segmentů (`src/vyhlaska-stul.js`, scéna `src/vyhlaska-stul-scena.js`, styly `src/vyhlaska-stul.css`). Mince = 1 mld Kč, obrys = kolik chybí do požadavku, postoj zástupce = nálada z výpočtu hry. Centrové léky a zákonné položky leží na vedlejším stolku, protože se o nich nevyjednává.
- **Pravidla**:
  - Stůl je druhý pohled na tytéž posuvníky, ne druhá hra. Pravda je ve formuláři, stůl do něj zapisuje událostí `input`; vlastní výpočet v něm nesmí vzniknout (hlídá `tests/vyhlaska-stul.test.js`).
  - three.js se načítá až dynamickým importem, když je stůl na dohled. Bez WebGL se plátno skryje a hra se dohraje tlačítky.
  - Postavy jsou typizované, bez podoby skutečných lidí.
- **Oprava zastaralých čísel** v `data/vyhlaska-hra.json` podle dnešních indikátorů: náhrada kyčle 65 týdnů (bylo 118 dní), odklad péče kvůli čekací listině 14,2 % (byl medián 28 dní bez dohledatelného zdroje), prohlídky u praktika 57,5 % (bylo 52,6), dojezd ZZS 90,2 % (bylo 94,2), polypragmazie 46,6 % (bylo 51,2). Nevracet.
- **Totéž v Modelu systému** (`data/system-model.json`): uzel Dostupnost péče a hrana o primární péči už neuvádějí medián 28 dní na specialistu ani 118 dní na kyčel a jejich srovnání s OECD (18 a 85 dní), protože se nepodařilo doložit. Nevracet.

## 2026-12-26 — Newsletter: jedna nabídka na celém webu, přihláška v textu, titulek článku jako první

- **PR**: `claude/iterace-ctenost-newsletter`, třída C
- **Co**: (1) `src/newsletter-box.js` vkládá přihlášku asi do poloviny článku, na titulní stranu pod články dne a na poplatky pod kontrolu poplatku. (2) Texty nabídky jsou jen v `NABIDKA` (`src/newsletter-signup.js`). (3) Přihlášení kdekoli odemkne kurz a vypne další nabídky. (4) Popup čeká 25 s, v článku 60 s, a nevyskočí, když čtenář přihlášku už viděl. (5) Na mobilu se v článku nezobrazuje cover a byline AI autorky je jeden řádek pod titulkem. (6) Kontrola poplatku stojí na stránce poplatků před videi. (7) Do Brevo se posílá zdroj přihlášení v atributu `SOURCE` (`hspa:<zdroj>`).
- **Proč**: 30 dní do 25. 12. 2026: 697 návštěvníků z Česka, 71 % odešlo po jedné stránce, seznam má 39 adres a přibývají asi dvě za měsíc. První obrazovka článku na mobilu ukazovala obrázek a představení autorky, titulek byl až pod nimi.
- **Důsledek**: (1) Tvrzení „bez sledovacích pixelů“ **nevracet**, Brevo otevření i kliknutí počítá. (2) Texty nabídky neopisovat do dalších souborů. (3) Články neodkazují na stránky srovnávače, dokud je pod heslem.

## 2026-12-24 — Kauzovník: záznam farmakokorupce stažen, Bulovka bez rozpoznatelných obžalovaných

- **PR**: `claude/kauzovnik-citlive-zaznamy`
- **Co**: Záznam `farmakokorupce-ustecko` je z Kauzovníku pryč celý. Případ v modulu kurzu Střet zájmů zůstává jako obecný výklad bez odkazu na kauzu. U `bulovka-zakazky` je pryč popis obžalovaných, podle kterého šlo spojit nejmenovanou osobu s osobou jmenovanou v jiné větvi, i zdroj, jehož adresa ji prozrazovala.
- **Proč**: Rozhodnutí vydavatele. U zahlazeného odsouzení se na člověka hledí, jako by odsouzen nebyl, a zdroje záznamu ho jmenují. U neskončeného řízení platí presumpce neviny.
- **Důsledek**: **Nevracet.** Nerozepisovat funkce obžalovaných tam, kde stejná kauza jmenuje lidi z jiné větve.

## 2026-12-23 — Série článků „Kde pojišťovny hledají lékaře“ a použití skrytých listů VoZP

- **PR**: `claude/zpravy-siti-mapy-106`, třída C (tvrzení o pojmenovaných institucích)
- **Co**: šest konceptů `clanek-sit-pojistoven-*.html` (pravidla, praktici, věk, shoda, prázdná místa, VoZP a ČPZP) a série `kde-pojistovny-hledaji-lekare`. Grafy a mapy zapéká do HTML `scripts/build-grafy-zpravy-siti.mjs` mezi značky `<!-- graf:id -->`; po změně dat zpráv o síti ho spustit, hlídá test.
- **Proč**: zadání vydavatele. Vydavatel 23. 12. 2026 rozhodl, že vnitřní analýzu ze skrytých listů souboru VoZP použít lze, pojišťovna ji poslala sama v odpovědi na žádost. **Tím končí zákaz z bodu (5) záznamu níže.** Přepis bez jmen je v `data/pojistovny-vozp-analyza-pobocek.json`.
- **Důsledek**: (1) Díl 6 je zadržený přes `_review_note`, dokud v něm nebude vyjádření VoZP a ČPZP; značku DOPLNIT jinak nepustí test. (2) Články jsou veřejné, srovnávač pod heslem: **neodkazovat** z nich na `pojistovny-*`. (3) Každý díl přiznává, že vydavatel je členem Správní rady VZP ČR.

## 2026-12-23 — Mapy sítě pojišťoven a co se změnilo odpověďmi podle 106

- **PR**: `claude/zpravy-siti-mapy-106`, třída C (nová stránka pod heslem, tvrzení o pojmenovaných institucích)
- **Co**: (1) Nová stránka `pojistovny-mapy-siti.html` (mapy ORP, okresů a krajů; `src/zpravy-siti-mapy-engine.js` + `src/pojistovny-mapy-siti.js` + `.css`). (2) `data/cz-mapa-uzemi.json` = hranice ORP, okresů a krajů jako cesty SVG (`scripts/build-cz-mapa-uzemi.mjs`, ČÚZK, CC BY 4.0); použitelné i pro jiné mapy. (3) Transform zpráv o síti promítá odpovědi pojišťoven: prázdné obory RBP a ZP MV ČR = zájem 0, zájem ZP MV ČR v okrese platí pro jeho ORP, OZP má CT/MR v radiologii (`viz`), RBP počítá zařízení. (4) Druhý výstup `data/pojistovny-mapy-siti.json`: loňský stav po území, věk (ZP MV ČR), přepis odpovědí z `ingest/mapping/pojistovny_zpravy_siti_odpovedi.json`. (5) Návrh metodiky verze 2.
- **Proč**: zadání vydavatele; odpovědi ze 14.–22. 12. 2026 vysvětlily, co čísla znamenají.
- **Důsledek**: (1) „Neuvádí“ u RBP a ZP MV ČR **nevracet**, pojišťovny písemně potvrdily, že zájem nemají. (2) Sčítat se smějí jen pojištěnci. Poměr sítě a pojištěnců se počítá jen uvnitř jedné pojišťovny jako pořadí území, nikdy k jejich porovnání. (3) Shoda tří pojišťoven **není signál**, odpovídá náhodě; psát o shodě až od šesti hlasů. (4) Věk se neukazuje tam, kde ho tvoří méně než pět lidí. (5) Do repa nepatří dopisy (osobní údaje žadatele, jména úředníků). XLSX od VoZP má skryté listy s vnitřní analýzou poboček; nečetli jsme je do dat a bez rozhodnutí vydavatele se nepoužijí. (6) Odstavec o ČPZP před zveřejněním poslat pojišťovně k vyjádření.

## 2026-12-23 — Do Not Track vypíná veškeré měření, stará doména přesměruje na www

- **PR**: `claude/peaceful-ride-ftddsb`
- **Co**: Při zapnutém Do Not Track nebo Global Privacy Control se nenačte žádný měřicí skript (GA4 ani Vercel), na hlavním webu i na pohotovost.app. `hspa-cesko.cz` přesměrovává trvale na stejnou cestu na `www.skorezdravotnictvi.cz` (`vercel.json`).
- **Proč**: Stránka O projektu to slibovala, ale vypínaly se jen vlastní události. Stará doména vracela celý web podruhé.
- **Důsledek**: Naměřená návštěvnost od tohoto dne klesne o čtenáře s touto volbou (Brave, DuckDuckGo a další ji posílají samy); není to pokles zájmu. Měřicí skript nenačítat mimo podmínku `odmitaMereni()`.

## 2026-12-23 — Měření: vlastní události i do Vercelu, oprava dočtení článku

- **PR**: `claude/peaceful-ride-ftddsb`
- **Co**: `trackEvent` je v `src/analytics-event.js` a posílá do GA4 i Vercelu. Nové události: `hledani`, `hledani_nic`, `dalsi_klik`, `nastroj_pouzit`, `nasli_jste` (otázka pod článkem). `article_read` funguje na adresách bez `.html`.
- **Proč**: Vercel nedostával žádnou vlastní událost a dočtení se na živém webu nezapsalo nikdy, protože kód čekal adresu s `.html`.
- **Důsledek**: Časté technické události (`JEN_GA4`) do Vercelu neposílat, účtuje se každá. Text hledání smí odejít jen u hledání bez výsledku a jen přes `ocistiDotaz`; u nástrojů se neposílá nic z toho, co čtenář vyplnil. Nová událost se vždy doplní do seznamu na `o-projektu.html`.

## 2026-12-22 — Kurz: samostatné prostředí „Linky“

- **PR**: `claude/kurz-linky`
- **Co**: `kurz.html` má vlastní vzhled (třída `kur-linky` na `<body>`, `src/kurz-linky.css`, písmo Overpass z vlastního serveru): tenká inkoustová lišta místo hlavičky a menu webu, linka lekcí vlevo (na telefonu nahoře), video a výklad jako dvě tlačítka, kvíz po jedné otázce, na úvodu plán šesti linek místo dřívější mapy kurzu a seznamu karet. Vydavatel návrh schválil. Laboratoře a Trasování na vlastních adresách a zbytek webu se nemění.
- **Proč**: Prostředí má být optimalizované na učení: bez rušení, vždy jasné, kde čtenář je a co je dál.
- **Důsledek**: Nevracet do kurzu menu webu, datumový proužek, velkou patičku ani karty modulů. Červená v kurzu znamená jen „tady jste“ a chybnou odpověď, ostatní akcenty nese barva linky. Kvíz je dál jeden formulář: vyhodnocuje, ukládá a posílá se najednou. Menu chybí, `renderModuleNav` se ale volá dál (popupy, značka, JSON-LD). `MAPA_KURZU` zůstává zdrojem linek.

## 2026-12-22 — Kurz: kratší cesta k textu na telefonu, slovníček, cesty podle rad pro praxi

- **PR**: `claude/kurz-uceni`
- **Co**: Na telefonu (do 560 px) je přehrávač lekce jeden řádek „Pustit video“ s odkazem „Raději číst“ a opakovaná mapa pod lekcí je sbalená; na počítači beze změny. Úvod kurzu má slovníček osmi slov. Cesty podle role obsahují lekce, ze kterých čerpá „Co s tím v praxi“ pro tutéž roli, novinář má modul o úhradách a obec se dělí na obec s nemocnicí a bez ní. Inline glosář zná českou hranici slova: skloněný tvar („kolorektálního“) se označí celý, ne jeho půlka.
- **Proč**: Průchod kurzem očima lidí z praxe: text začínal až na konci první obrazovky a cesty míjely lekce, na které odkazovaly vlastní rady.
- **Důsledek**: Nevracet na telefon rozbalený přehrávač nad text. Hranici slova v `wordBoundaryRegex` nevracet na `\w` (české písmeno by zase dělilo slovo).

## 2026-12-22 — Kurz: učební prvky lekcí, čas podle skutečnosti, schody zdola nahoru

- **PR**: `claude/kurz-uceni`
- **Co**: Lekce mohou mít otázku na začátku, průběžnou kontrolu s vysvětlením ke každé volbě, shrnutí a řešený příklad po krocích; kvíz vysvětluje zvolenou i správnou možnost a vrací do lekce; cíle odkazují na lekce. Délka modulu se počítá z videí a textu a píše se jako „video, nebo text“. Schody v obrázcích mají nejnižší stupeň dole. Přibyla cesta „Student nebo úplný začátečník“.
- **Proč**: Průchod kurzem očima studenta a srovnání se zahraničními kurzy: lekce neříkaly, co se v nich člověk dozví, kvíz zkoušel hlavně čísla a slib „po čtvrthodině“ platil jen pro jednu z cest.
- **Důsledek**: Nevracet pole `minut` ani „po čtvrthodině“ (hlídá test). U existující otázky kvízu se nemění index správné možnosti, jinak přestanou platit uložené odpovědi pro certifikát. Průběžná kontrola certifikát nepodmiňuje.

## 2026-12-22 — Kurz: obě hry zapojené do kurzu (Krizový štáb v lekci, Trasování odkazem)

- **PR**: `claude/kurz-hry` (nad `claude/kurz-16-modulu`), třída C (nová stránka `kurz-trasovani.html`)
- **Co**: Krizový štáb je blok „Laboratoř“ u lekce 5 modulu Jak stát hlídá nákazy (`LABORATORE['krizovy-stab']`, druhý vstup `kurz-laborator.html?lab=krizovy-stab`); dočasná stránka `kurz-stab.html` zanikla. Trasování v městečku zůstává na vlastní stránce a vede na ně blok u lekce 3 téhož modulu a odkaz pod městem modulu Ochrana veřejného zdraví (`hra` v `data/kurz-mesto.json`). Osm vět poradců pro ekonomiku je přepsaných věcně (dřív stavěly ztráty firem vedle přetížených nemocnic nebo o provozech mluvily slovy „pohřbíte“, „nepřežijí“).
- **Proč**: Zadání vydavatele z 22. 12. 2026: hry zapojit, zvuk brífinků nezapojovat (nahrávky nikdo neslyšel), projít věty ekonomiky kvůli citlivosti k úmrtím.
- **Důsledek**: **Nevracet a nepřidávat:**
  - `hlas.zaklad` v `data/kurz-stab-brifinky.json` zůstává `null`, dokud nahrávky neposlechne vydavatel (hlídá test). Manifest `data/kurz-stab-hlas.json` nese u každé věty namluvený text; kdo přepíše větu v bance, přesune její záznam do `vyrazeno` (test jinak spadne) a přehrávač starou nahrávku nepustí. Šest takto vyřazených vět je před zapnutím zvuku potřeba namluvit znovu.
  - Hra s vlastními daty má v `data/kurz-laboratore.json` jen prázdný záznam a v `LABORATORE` příznak `vlastniData`; hra na vlastní stránce má `stranka` a blok v lekci je pouhý odkaz. Kód her ani three.js nesmí staticky importovat `kurz.html`, `src/kurz.js`, `src/kurz-lab.js`, `src/kurz-lab-engine.js` ani `src/kurz-stab-registrace.js` (testy).
  - Hry nepodmiňují certifikát a nesahají na postup kurzu (testy). Věty poradců nestavějí úmrtí a přetížení nemocnic naroveň ztrátám firem.

## 2026-12-22 — Kurz: hra Trasování v městečku (laboratoř, 3D město)

- **PR**: `claude/kurz-hry` (původně větev `claude/kurz-trasovani`), třída C (nová stránka webu)
- **Co**: Hra `kurz-trasovani.html` (noindex, mimo navigaci a sitemapu): hráč jako epidemiolog hygienické stanice šetří ohnisko smyšlené nemoci ve smyšleném Vymyšlově. 41 obyvatel, 33 míst, osm dní, jeden rozpočet v hodinách týmu, zpětné a dopředné okno z rozhovoru, společná událost, křivka a strom přenosů. Pravidla `src/kurz-trasovani-jadro.js` (čisté funkce, přehratelné ze seedu a tahů), rozhraní `src/kurz-trasovani.js`, 3D `src/kurz-trasovani-scena.js` + `-stavebnice.js`, 2D náhrada `-mapa.js`, data `data/kurz-trasovani.json`.
- **Proč**: Rozhodnutí vydavatele z 21. 12. 2026: trasování z projektu Tapír („Ósacká horečka“) přestěhovat do městečka z modulu 9, aby bylo součástí webu kurzu. Předloha měla tři různé rozpočty a nejlepší dosažitelný výsledek kolem 40 %.
- **Důsledek**: Postavy, místa a značky ze seriálu, které používá Tapír, se nesmějí vrátit (hlídá test). Hráči se nabízejí jen případy, ve kterých vzorový řešitel získá aspoň 90 bodů a čte přitom jen to, co hráč; po změně obyvatel, rozvrhu nebo pravidel spustit `node scripts/build-trasovani-pripady.mjs`. Budovy modulu 9 stojí ve hře na stejných místech jako v `data/kurz-mesto.json` (hlídá test), klikací město modulu 9 se nezměnilo. Hra nepodmiňuje certifikát, nic neposílá, stav je jen v localStorage. Karanténa jde nařídit jen u člověka se známým stykem; je to výklad lekce o pravomocích, neuvolňovat.

## 2026-12-22 — Kurz: hra Krizový štáb jako laboratoř modulu o nákazách

- **PR**: `claude/kurz-hry` (původně větev `claude/kurz-krizovy-stab`)
- **Co**: Hra na 12 kol po 14 dnech přímo ve webu kurzu (blok „Laboratoř“ přes `src/kurz-stab-registrace.js`; dočasná stránka `kurz-stab.html` zanikla při zapojení, viz záznam výše). Jádro `src/kurz-stab-jadro.js` je převod deterministického SEIR z výukové aplikace vydavatele (Tapír) do ES modulu bez závislostí; shodu hlídají fixtury `tests/fixtures/kurz-stab-tapir.json`. Všechna herní pravidla (důvěra, lůžka, kdo smí co nařídit, vláda a Sněmovna u nouzového stavu, zákon, soud, události) jsou čisté funkce a náhoda se losuje jen ze seedu při založení hry. Poradci: `src/kurz-stab-brifinky.js` + `data/kurz-stab-brifinky.json` (5 rolí × 2 osoby, 580 vět). Rozhraní `src/kurz-stab.js` + `src/kurz-stab.css`, data `data/kurz-stab.json`, testy `tests/kurz-stab.test.js`.
- **Proč**: Rozhodnutí vydavatele z 21. 12. 2026: hru z Tapíra nepsat znovu, ale převzít jádro, zkrátit na 12 kol, brífinky každé kolo jiné a namluvené, poradci se mají střídat, hra je součást webu a certifikát nepodmiňuje. Posudek Tapíra (vyvážení: 1,17 mil. mrtvých při rozumné hře, z toho čtvrt milionu dětí; pravidla v netestovaném skladu rozhraní; „podpis prezidenta“ u krizového opatření; jména poradců s tituly).
- **Důsledek**: (1) Vyvážení je test, ne dojem: tři vzorové strategie musí u každého scénáře ležet v mezích `kalibrace.meze` a nadměrná úmrtí z přetížení se rozdělují podle smrtnosti hospitalizovaných ve věkové skupině, nikdy plošně. Po změně parametrů spustit `node --test tests/kurz-stab.test.js`. (2) Každé opatření s právním aktem má v datech `pravo.zdroje` s citací a zněním ze zakonyprolidi.cz; úroveň `kdo` (bez/khs/mz/vlada/zakon) musí sedět na zdroj (test). Nevracet „premiér přebírá štáb“, „podpis prezidenta“ ani smyšlené orgány; co je výklad redakce (roušky pod § 69 odst. 1 písm. j), zákaz návštěv), je tak v datech označeno. (3) Hráč je hlavní hygienik; štáb poradců je přiznaná herní zkratka. (4) Jména poradců jsou mluvící a bez titulů, věty bez číslic (čísla nese datový řádek), aby šla banka namluvit předem; ve hře se žádná věta nezopakuje (test). Novou větu přidávat přes zdroj banky, ne ručně do JSON s duplicitou. (5) Zvuk je volitelný, nikdy se nespouští sám a soubory nejsou v repu (Vercel Blob, manifest `data/kurz-stab-hlas.json`, adresa v `hlas.zaklad`). (6) Žebříček ani podmínění certifikátu se nezavádí.

## 2026-12-21 — Kauzovník: farmakokorupce bez jména osoby a názvů firem

- **PR**: `claude/kauzovnik-bez-jmena`
- **Co**: U kauzy `farmakokorupce-ustecko` je z názvu, aktérů, časové osy a „co nevíme“ pryč jméno osoby se zahlazeným odsouzením i její pozdější veřejná funkce a názvy obou distribučních firem. Nahradil je popis role.
- **Proč**: Rozhodnutí vydavatele: pokud jméno není nutné, neuvádět ho. Po zahlazení se na pachatele hledí, jako by nebyl odsouzen (§ 106 trestního zákoníku). U firem jsme odsouzení právnické osoby nezjistili (rozsudek 9 To 83/2021 se týká jen fyzických osob, kopie rejstříku trestů právnických osob na Hlídači státu je bez záznamu).
- **Důsledek**: **Nevracet** jméno, funkci, která osobu prozradí, ani názvy firem. Obecně: u zahlazeného odsouzení se jméno neuvádí. Titulky zdrojů, které osobu jmenují nebo prozrazují, se nahrazují neutrálním popisem „<médium>: zpráva o … (<datum>)“ (rozhodnutí vydavatele z 22. 12. 2026). URL zůstávají beze změny, protože je změnit nelze.

## 2026-12-22 — Kurz: 16 modulů, odkazy mezi lekcemi, výzvy, laboratoře, město, úvod a závěr

- **PR**: `claude/kurz-16-modulu`
- **Co**: Kurz má 16 modulů. Moduly 1 až 8 si drží id, pořadí i čísla; nové jsou 9 Ochrana veřejného zdraví, 10 Prevence mimo ordinaci (vznikly rozdělením jednoho textu), 11 Co ovlivňuje zdraví, 12 Jak číst čísla o nemocech, 13 Jak stát hlídá nákazy, 14 Kvalita, bezpečí a práva pacienta, 15 Inovace, 16 Střet zájmů a nezávislost. Přibylo: klikací odkazy mezi lekcemi (značka `{{id-modulu#lekce|text}}`), pojmy z glosáře v textu lekcí, výzvy „Vyzkoušejte si“ (`data/kurz-nastroje.json`), laboratoře ohniska a šíření v modulu 13, 3D město na přehledu modulu 9, mapa kurzu s popisky šipek, úvod „Mapa systému na jedné stránce“ a závěr „Co si odnést“ (`data/kurz-ramec.json`), cesty kurzem podle role, místa pro upoutávku a krátká videa modulů.
- **Proč**: Rozhodnutí vydavatele z noci 21. na 22. 12. 2026: rozšíření kurzu, rozdělení modulu 9, úvod a závěr, mapa kurzu, cesty podle role a barevné Nutri-Score přijaty.
- **Důsledek**: **Nevracet a nepřidávat:**
  - Nové moduly jen **na konec** `data/kurz.json`; moduly prvního vydání (1 až 8, `MODULU_PRVNIHO_VYDANI`) se nepřečíslovávají ani nedělí, jinak přestanou platit vydané certifikáty.
  - Úvod a závěr **nejsou moduly**: nemají kvíz ani certifikát a nesmějí přinést číslo ani tvrzení, které není v lekci (každá položka má oporu s doslovnou citací, `validujRamec`). Cesty podle role jsou jen doporučení; odemykání ani certifikát se podle nich neřídí.
  - Citace map, obrázků, města, rámce a scénářů videí se porovnávají s textem **bez značek** odkazů (`bezZnacek`); kdo přidá nového čtenáře textu lekcí, musí značky odstranit stejně.
  - Výzvy „Vyzkoušejte si“ nesmějí vést na stránky pod heslem (`pojistovn*`, hlídá `jePodHeslem` a test proti `middleware.js`); vnější cíl je jen Nedovařený tapír. Laboratoře ani výzvy nepodmiňují certifikát.
  - **Barva v obrázcích kurzu**: jedinou výjimkou z pravidla „inkoust a tokeny, červená jen pro zvýraznění“ je škála `stupne/skala` s `ramp: "semafor"` (skutečné barvy značení potravin A až E, stejně jako ve videu). Barvu vždy říká i text pod škálou. Jinou rampu validace odmítne.
  - Úvodní stránka kurzu nesmí staticky importovat laboratoře, město ani three.js (dynamický import až u modulu, který je potřebuje).
  - Videa, která říkala starší znění opravených vět (jak-vznika-zmena L4-b, mereni-vykonu L3-d, epidemiologie-cisla L5-b) nebo starý název modulu (determinanty-zdravi L3-a a L5-b), jsou od 22. 12. 2026 přetočená (`docs/kurz-nejistoty.md`). Týž den se kvůli věcným chybám přetočila i penize L5-c, leky-technologie L5-b, sit-dostupnost L4-b a kvalita-bezpeci L3-a: nevracet doplatky 19,7 mld. Kč / 1 803 Kč, „přerušení delší než 20 dnů“ ani přijetí zákona 290/2025 Sb. „v polovině srpna“. Při další opravě mluvené věty se přetáčí celé video jednou nahrávkou, ne jen věta.

## 2026-12-21 — Kauzovník: opravy 13 kauz podle primárních zdrojů z kurzu

- **PR**: `claude/kauzovnik-opravy-z-kurzu`
- **Co**: Kauzy, které kurz používá jako případ modulu nebo na ně odkazuje (moduly 1 až 10, celkem 24 kauz), byly porovnány s textem kurzu a s primárními zdroji. Opraveno nebo doplněno 13 kauz v `data/kauzy.json`; záznam změn je mimo repo (`kauzy-zmeny.json` u podkladů kurzu).
- **Proč**: Při psaní kurzu vyšly najevo rozpory (metanol, regulační poplatky, úhradové vyhlášky) a vydavatel chtěl, aby Kauzovník seděl s kurzem i se zdroji.
- **Důsledek**: **Nevracet:** „prodej lihovin zakázala vláda“ (šlo o mimořádná opatření Ministerstva zdravotnictví podle § 80 odst. 1 písm. g) a § 95 zákona č. 258/2000 Sb.; úřední bilance 47 zemřelých a 132 hospitalizovaných); „poplatky zavedly vláda a ministerstvo“ a „poplatek za lůžko 100 Kč od roku 2012“ (zákon č. 261/2007 Sb.; 100 Kč od 1. 12. 2011 novelou č. 298/2011 Sb.; ostatní poplatky zrušil zákon č. 256/2014 Sb. od 1. 1. 2015); „10 mld. Kč podle ministerstva“ (číslo ČT24, 5 mld. výběr, zbytek úspory); „úhradová vyhláška se vydává, pokud se strany nedohodnou“ (vydává se vždy, § 17 odst. 5); „odklad zrušení vyhlášky 2013 kvůli destabilizaci zdravotnictví“ (body 87–88 nálezu Pl. ÚS 19/13); „nový zákon o léčivech 2024“ (novela č. 456/2023 Sb.); „kontrola NKÚ za roky 2019–2022“ (kontrolované období 2018–2022, KA 22/20); „asi 90 urgentních příjmů“ (VZP: 96 a 82 dětských oddělení). U farmakokorupce je doložen pravomocný výsledek šesti lékařů (MS Praha 9 To 83/2021), jména se neuvádějí, rozsudek je anonymizovaný. Otevřený bod z revize explainerů o kauze `regulacni-poplatky-2008` je tím uzavřen.

## 2026-12-21 — Kurz: obrázky přímo v textu lekcí (grafy, schémata, organigramy, osy)

- **PR**: `claude/kurz-moduly-9-10`
- **Co**: Mezi odstavci lekcí stojí obrázky z `data/kurz-grafiky.json` (klíč = modul; `lekce`, `po_odstavci`, `typ`, `titulek`, `data`, `zdroj`). Jedenáct typů: `sloupce`, `rozpad`, `tok`, `organigram`, `cesta`, `osa`, `stupne` (schody, pyramida, škála), `vypocet`, `karty`, `tabulka`, `cislo`. Kreslí je čistá funkce `grafikaHtml` v `src/kurz-grafika.js` (HTML a inline SVG, žádná knihovna ani canvas); `wireGrafiky` v prohlížeči dokreslí spojnice schémat a jednou nechá vyrůst pruhy (ne při `prefers-reduced-motion`). Styl `.kur-graf*` v `src/kurz.css`, jen tokeny webu. Nadpis nad textem lekce s obrázky zní „Výklad se zdroji a obrázky“.
- **Proč**: Vydavatel: lekce byly video a pod ním dlouhý text; chtěl obraz, který nese argument, „jak by to chtěla Florence Nightingalová“.
- **Důsledek**: Každé číslo v titulku a datech obrázku musí stát v textu TÉŽE lekce a `data` musí mít tvar svého typu (`validujGrafiky` v `src/kurz-engine.js`, tests/kurz.test.js); po úpravě textu lekce se obrázky kontrolují stejně jako mapy a scénáře videí. Obrázek, který neprojde, se z dat vyřadí, neopravuje se potichu. Údaje jsou vždy i jako text (seznam, tabulka, skrytý výčet vazeb), kresba je `aria-hidden`; nepřidávat typ, který by nesl údaj jen barvou nebo jen v SVG. `tok` se na stránce kreslí shora dolů (sloupec z videa = řádek), aby se vešel na mobil. Piktogramy `icon` a typ `vyjev` z videí se na webu nekreslí. Soubor chybí nebo modul v něm není = lekce se vykreslí bez obrázků.

## 2026-12-21 — Kurz po krocích a klikací mapy (UX modulů)

- **PR**: `claude/kurz-ux-kroky`
- **Co**: Odemčený modul už není jedna stránka dlouhá přes 20 000 px. Prochází se po krocích: přehled, pět lekcí, „omyly, případ, praxe“, kvíz s certifikátem. Krok je v adrese (`?k=l2`), osnova modulu je vlevo (na mobilu rozbalovací lišta s ukazatelem), poslední krok si prohlížeč pamatuje. V lekci je nahoře jeden přehrávač se seznamem videí (po dohrání naskočí další), text je pod ním. Zdroje jsou rozbalovací blok pod každým krokem; odkaz na zdroj ho rozbalí. Nově klikací mapy: mapa kurzu na úvodu, mapa modulu na přehledu a v každé lekci se zvýrazněním „tady jste“ (`data/kurz-mapy.json`, `src/kurz-mapa.js`).
- **Proč**: Vydavatel: obsah a videa dobré, řazení působí divně a chybí obrázky, na které jde klikat (Komenský, Orbis pictus). Videa stála pod zdí textu naskládaná pod sebou, kvíz byl na konci dlouhého scrollu, nikde nebylo vidět, kde čtenář je.
- **Důsledek**: Nevracet modul do jedné stránky ani videa pod sebe. Každý uzel mapy musí mít `citace` doslova z textu své lekce a číslo v `hodnota` musí být v citaci (`validujMapu`, tests/kurz.test.js); po úpravě textu lekce se mapa kontroluje stejně jako scénáře videí. Šipky a popisy uzlů test neověřuje, čte je člověk. Kvíz zůstává v DOM, takže rozpracované odpovědi přežijí návrat do lekce.

## 2026-12-21 — Certifikáty kurzu, e-maily o postupu a připomínky (Brevo, bez databáze)

- **PR**: `claude/kurz-certifikat`, třída C (nové API s osobními údaji, e-maily účastníkům, cron)
- **Co**: Po složeném kvízu (server ho vyhodnotí znovu, aspoň 4 z 5) si účastník nechá poslat průběžné osvědčení (PDF, A4 na šířku) a po osmém modulu certifikát o absolvování. Kdo kurz začal a nedokončil, dostane nejvýš tři připomínky (7, 14 a 28 dní od poslední aktivity). Endpointy `api/kurz-postup.js`, `api/kurz-certifikat.js`, `api/kurz-pripominky.js` (cron `41 7 * * *`), sdílená logika `api/_kurz.js`, generátor PDF `api/_kurz-certifikat.js` (pdf-lib, písma Source Serif 4 a Inter v `api/_fonts/`, OFL). Popis v `docs/kurz-certifikaty.md`.
- **Proč**: Zadání vydavatele z 21. 12. 2026: certifikát na zeď, průběžný certifikát po každém modulu s e-mailem a týdenní upomínky, aby lidé kurz dokončili.
- **Důsledek**: Stav účastníka drží Brevo v atributech kontaktu `KURZ_*` a v seznamu „Kurz – účastníci“ (ne v newsletterovém seznamu). Certifikát se vyrábí jen z podepsaného odkazu (HMAC), takže jméno a e-mail jsou v URL odkazu; odkaz platí napořád. Odpověď API stojí jen na modulech doložených v požadavku, ne na stavu v Brevu, aby neprozradila, zda adresa v kurzu je. Změna `KURZ_SECRET` nebo klíče Breva (bez `KURZ_SECRET`) zneplatní všechny rozeslané odkazy. Nevracet na databázi bez důvodu.

## 2026-12-21 — Kurz „Jak funguje české zdravotnictví“ (kurz.html)

- **PR**: `claude/kurz-jak-funguje-zdravotnictvi`, třída C (nová stránka webu, sběr e-mailů)
- **Co**: Bezplatný kurz pro lidi z praxe (management zařízení, úřady a politika, novináři a NGO): 8 modulů v `data/kurz.json` (výklad se zdroji [n], klíčová čísla, omyly, případ z Kauzovníku, „co s tím v praxi“ pro tři skupiny, kvíz o 5 otázkách, odkazy na explainery, indikátory, články a kauzy). První modul volně, ostatní se odemknou přihlášením k newsletteru přes existující `/api/subscribe` (zdroj `kurz`, souhlas povinný). Odemčení a postup jen v localStorage, nic dalšího se neukládá. Odkaz v navigaci pod „Jak funguje“ a v souvisejících na `jak-funguje.html`.
- **Proč**: Rozhodnutí vydavatele z 21. 12. 2026: kurz s přidanou hodnotou pro praxi, zdarma za e-mail, všech 8 modulů najednou, videa až později.
- **Důsledek**: Brána je měkká (klientská), text všech modulů je veřejně v `data/kurz.json`; jde o lead magnet newsletteru, ne o ochranu obsahu. Otevřené body a rozpory v explainerech zjištěné při psaní jsou v `docs/kurz-nejistoty.md`; do veřejného textu kurzu se nedostaly. Kurz se reviduje jednou ročně po vydání úhradové vyhlášky.

## 2026-12-16 — Skripty v /src se revalidují při každém načtení (incident: web bez dat)

Po nasazení PR #1576 zůstala na iPadu homepage bez navigace, článků i čísel. Moduly v `/src` měly `Cache-Control: public, max-age=3600` a v názvu nemají otisk obsahu. Prohlížeč tak smíchal nové moduly se starými z cache: nový `page-shared.js` importoval `HONEYPOT_HTML` z `newsletter-signup.js`, stará kopie z cache ho neměla, celý graf importů spadl a nenaběhl žádný skript. **Oprava:** `/src/*` má `public, max-age=0, must-revalidate` (ve `vercel.json` i v `scripts/build-pohotovosti-site.js`); prohlížeč se ptá přes ETag a dostane levné 304. Hlídá `tests/src-cache-revalidate.test.js`. **Nevracet** delší cache u `/src`, dokud moduly nemají otisk v názvu.

## 2026-12-16 — 41 ověřených seed indikátorů napojeno na živé zdroje

- **PR**: `claude/loving-shannon-7tk6mr`, třída B
- **Co**: Hodnoty ručně ověřené podzimním auditem (`docs/seed-audit.md`) dostaly fetcher, aby je obnovoval kvartální ingest: ČSÚ DataStat 4, Eurostat 19, OECD SDMX 13, ÚZIS přes `data.mzcr.cz` 5. `origin: live` má nově 148 z 270 indikátorů (dřív 107). `csu.js` čte sady DataStatu se stabilním kódem (dřív volal neexistující endpointy), `eurostat.js` umí odvozené ukazatele (`derive`), `max_year`, `trend_years` a `round`, `oecd_sdmx2.js` má `scale`, `round`, `require_all`, `year_from` a `benchmark: false`, `nzip_opendata.js` bere pevnou distribuci (`dist_id` + `file`), `.csv.gz` a je zapojený do `ingest/run.js` (bez mikrodat). U `unmet_need_medical` Eurostat přejmenoval dimenzi `quantile` → `quant_inc`.
- **Proč**: Hodnoty byly správně, ale ručně zapsané; při dalším vydání dat by zastaraly bez povšimnutí.
- **Důsledek**: Nebyl to nový audit. Živá hodnota i řada sedí s kontraktem; novější rok 2024 přibyl jen u `pci_koronarni_intervence_100k`, `laparoskopicka_apendektomie_podil`, `podil_generik_objem`, `luzka_psychiatricka_per_1000` a `vydaje_dlouhodoba_pece_hdp`. Ruční benchmarky (prosté průměry) zůstaly — proto `benchmark: false` v mappingu, **neodstraňovat**. `zdravotni_info_online` drží `max_year: 2024`, rok 2025 má v Eurostatu zlom řady (57,2 %); strop zrušit až po rozhodnutí redakce. **`vydaje_prevence_pct` zůstává záměrně neaktivované** (`_blocked` v mappingu: aktivace mění tezi pěti článků). **Nenapojeno pro rozpor s auditem**: `demence_prevalence_lecena` (bod 2020: 52,1 vs. živě 51,7, nejasný jmenovatel), `centralizace_velmi_predcasnych_porodu` (2023: 88,4 vs. 89,0, sada přiřazuje typ porodnice zpětně), `nadmerna_umrtnost_schizofrenie` (3,0 z MZ vs. OECD 3,4). Sady na `datanzis.uzis.gov.cz` a souhrny na `www.nzip.cz` nejsou z prostředí agenta dosažitelné (screeningy PPS, SHNU, místo úmrtí, NR-29-01, rodičky) — napojit je jde jen z prostředí, které na ně dosáhne. Ukazatele dohodovacího řízení (OIS-11-xx) nemají v transformu extraktor. DataStat nemá sady pro `vydaje_dusevni_zdravi_pct`, pečovatelskou službu ani neuspokojené žádosti; `prispevek_na_peci_prijemci` by šel ze SZB09, ale ta měří stav v prosinci, ne roční průměr.

## 2026-12-16 — Styl psaní bez AI vzorců a druhá persona: glosátor Ignác

- **PR**: `claude/styl-psani-glosator-ignac`, třída C (prompty rutiny a editora)
- **Co**: Nový `docs/styl-psani.md` (jak psát, aby text nezněl jako stroj; tabulka zakázaných vzorců), závazný pro všechny texty rutiny. Nová persona **Ignác**, AI glosátor pojmenovaný po Ignáci Semmelweisovi: karta `docs/persona-ignac.md`, stránka `autor-ignac.html`, byline v `src/clanky.js` podle `<meta name="hspa-author" content="ignac">`, blok rutiny § 8.8 (úterý a pátek, nejvýš 1 glosa k už vydanému článku Florence), kontrola editora B2.
- **Proč**: Vydavatel chtěl, aby texty nezněly jako AI, a aby redakční články Florence doplňoval glosátor, který píše výrazně drsněji.
- **Důsledek**: Florence zůstává věcná; ostrý tón patří jen glosám. **Glosa nepřináší nová fakta** (čísla jen ze zdrojového článku a registru tvrzení), kritizuje rozhodnutí a instituce, ne lidi, a nepřisuzuje úmysl. Glosy o VZP a zdravotních pojišťovnách (střet zájmů vydavatele), glosy jmenující osobu a první tři glosy vůbec jdou do karantény `_review_note` a vydává je až vydavatel. Glosa se nepočítá do stropu 1 článku za běh a neposouvá frontu.

## 2026-12-11 — Kauzovník: kauzy a krize zdravotnictví od roku 1989 (nová stránka kauzy.html)

- **PR**: `claude/kauzovnik`, třída C (nová stránka webu, data o osobách)
- **Co**: Nová stránka `kauzy.html` s 109 kauzami a krizemi (zakázky a korupce, pojišťovny, covid, krize veřejného zdraví, lidská práva, léky, kyberútoky, systémové krize; 90. léta až 2026). Data `data/kauzy.json` (veřejný export rešerše, bez interních polí), čisté funkce `src/kauzy-engine.js`, stránka `src/kauzy.js` + `src/kauzy.css`, statický prerender `scripts/build-kauzy.js`. Prolinkováno z homepage (pás „Kauzovník“), navigace (Barometr → Kauzovník), `hlasy.html` (Sledované kauzy), spisu tagu na `hlasy-tema.html` (pole `hlasy_tagy`, přiřazuje redakce), `nastroje.html`, `barometr.html`, `SITE_TOOLS` a sitemapy.
- **Proč**: Vydavatel chtěl na portálu přehled největších kauz českého zdravotnictví od roku 1989 včetně krizí, s procesním stavem a systémovou lekcí.
- **Důsledek**: **Pravidlo jmen je tvrdé**: `jmeno_verejne` jen u stavů `pravomocně_odsouzen`, `dohoda_o_vině_schválena` a `netrestní_role` (strany sporu, firmy); hlídá `tests/kauzy.test.js`. Jména neodsouzených se do repozitáře nedávají vůbec (interní rešerše je mimo repo). Titulky zdrojů se jménem neodsouzené osoby jsou nahrazeny „Článek – médium, datum“. Kauza s jediným zdrojem do exportu nejde. Po úpravě `data/kauzy.json` vždy `node scripts/build-kauzy.js` (test hlídá zastaralý prerender). Stav řízení se mění: kauzy ve stavu vyšetřování / před soudem je potřeba průběžně přeověřovat (Motol, A Pharm, Příbram, ÚVN, Bulovka).

## 2026-12-10 — Ověření dat stránky Ochrana veřejného zdraví proti zdrojům: tři opravy

- **PR**: `claude/overeni-ochrana-zdravi`
- **Co**: Všechna čísla stránky přepočítána nezávislým skriptem z čerstvě stažených zdrojů a porovnána s nezávislými údaji (roční tabulky SZÚ 2016–2025, zpráva SZÚ o pitné vodě 2024, rozhodnutí SZÚ/07723/2025, popis výkazu H (MZ) 2-01 na ČSÚ, týdenní čísla ARI z tisku). Opraveno: (1) hlukové mapy přiřazovaly 40 středočeských obcí pražské aglomerace Praze, protože se kraj bral ze sloupce `Misto` místo `Kraj` (Praha 20,41 → 19,84 %, Středočeský 2,65 → 3,18 %); (2) skok boreliózy 2025 má vysvětlení přímo v datech: sloupec `EWS` (automatizované hlášení od července 2025) tvoří 6 744 z 11 384 případů, stránka i díl 4 série to teď říkají; (3) texty: hlukové mapy v aglomeracích letiště a průmysl zahrnují, výkaz H (MZ) 2-01 neobsahuje pokuty, legionelózu (A48.1) SZÚ zveřejňuje zvlášť, počet hodnocených koupacích lokalit v datech roste (144 → 301).
- **Proč**: Vydavatel požádal o ověření všech tvrzení a dat na stránce.
- **Důsledek**: U hlukových map brát kraj vždy ze sloupce `Kraj`. U ISIN od roku 2025 vždy ukazovat podíl hlášení z EWS, když je aspoň pětina; meziroční a krajská srovnání boreliózy a planých neštovic jsou jím zkreslená. Celostátní součet hluku je horní odhad (vrstvy se sčítají). Nejnižší q krajských souvislostí je po opravě 0,26.

## 2026-12-10 — Přepisy bulletinu MZd: nový převod, grafy, zdroje ze zemí, provoz bez vydavatele

- **PR**: `claude/zpravy-mzd-format-zdroje`, třída C (brána, workflow, prompt rutiny)
- **Co**: Převod PDF přepsán z `pdftotext -bbox-layout` na `pdftohtml -xml`. Z polohy a písma skládá tabulky, řady čísel s popisky, tučné úvody odstavců jako mezititulky, pořadí sloupců, odstavce přes zlom strany a zachovává odkazy z PDF. Stránka přepisu kreslí pruhy z tabulek, křivku vývoje přes čísla bulletinu a rozpočítává velká čísla. Přibyl ruční výběr původních zdrojů a zpravodajství ze zemí, kde se věc děje (`data/zpravy-mzd-zdroje.json`). Brána řadí přepisy do třídy A, workflow běží každý pracovní den s `AUTOMERGE_TOKEN`, rutina píše ke každému číslu rozbor (§ 8.1a).
- **Proč**: Vydavatel chtěl čitelnější stránku, čísla jako grafy, odkazy na původní informace a aby nová čísla i články k nim vznikaly bez něj.
- **Důsledek**: Nová stránka `zprava-mzd-*.html` už není třída C. Je to strojový přepis úředního díla bez vlastního textu, stejná logika jako přehled debat. Rozbor rutiny zůstává třída B (editor). Grafy ministerstva nepřebíráme; kreslíme jen z čísel, která jsou v textu, a stránka to říká. Odkaz ve zdrojích bez ověření načtením se nezapisuje. Nevracet převod na `pdftotext`: neumí tučnost ani odkazy a tabulky rozsype do odstavců.

## 2026-12-10 — Přepisy Týdenního monitoringu zdravotních hrozeb MZd, okénko „Co se děje“, pryč „Další krok“

- **PR**: `claude/zpravy-infekce`, třída C (nový workflow)
- **Co**: Fetcher `ingest/fetchers/mzd_monitoring.js` a generátor `scripts/build-zpravy-mzd.js` převádějí bulletin MZd z PDF na statické stránky `zprava-mzd-<slug>.html` (přepis po stranách s odkazem na stránku originálu, poděkování MZd, citace). Na `ochrana-zdravi.html` přibylo nahoře okénko „Co se děje“ s posledním číslem a archivem. Workflow `zpravy-mzd.yml` každý pátek otevře PR s novým číslem. Ze sekce „Co stát má, ale nezveřejňuje“ zmizel řádek „Další krok“ (pole `krok` v `CHYBI` i v datech).
- **Proč**: Přání vydavatele: místo veřejně slibovaných kroků (žádosti podle 106) ukázat, co stát zveřejňuje, a ocenit to. Přepis dělá z PDF text, který jde číst na mobilu, hledat a odkazovat.
- **Důsledek**: Nevracet `krok` do sekce „Chybí“ bez souhlasu vydavatele. Přepis je strojový a vždy musí mít viditelný odkaz na originál a poděkování MZd. Krátkou zprávu „Česká republika“ z druhé strany automaticky nevytahovat (prolínání sloupců lepí text z vedlejšího sloupce). Článek `clanek-data-ktera-stat-nezverejnuje.html` (díl 7 série, draft) dál mluví o záměru podat žádosti podle 106; rozhodnutí o něm je na vydavateli.

## 2026-12-10 — Ochrana veřejného zdraví: data hygienické služby jako živá vrstva

- **PR**: `claude/ochrana-verejneho-zdravi`, třída B
- **Co**: Nový fetcher `ingest/fetchers/ochrana_zdravi.js` a výpočet `ingest/build_ochrana_zdravi.js` (`npm run data:ochrana-zdravi`, zapojeno i do `ingest/run.js`). Zdroje: ArcGIS REST geoportálu MZd (koupací vody s historií hodnocení od 2004, týdenní ARI/ILI po krajích od sezóny 2001/02, strategické hlukové mapy 2022), ISIN otevřená data ÚZIS, datové souhrny KAPR a NRNP z NZIP, ČSÚ ZPR10/ZPR14. 13 nových indikátorů, 11 krajských datasetů, stránka `ochrana-zdravi.html` a nový typ zdroje `mzcr_ochrana_zdravi` v transformu. `klistova_encefalitida` a `spalnicky` přešly ze seedu na ISIN.
- **Proč**: zadání vydavatele: napojit maximum dat hygienické služby a dát je do souvislostí. SZÚ a MZd je publikují jako PDF a mapy bez stažení; geoportál MZd přitom má za mapami dotazovatelné vrstvy.
- **Důsledek**: (1) `pertuse_incidence` **zůstává na seedu**: karta je definovaná na A37.0, otevřená data ISIN mají jen třímístné A37 (vč. parapertuse), hodnoty se liší. Nepřepínat bez úpravy definice. (2) Spalničky: dřívější hodnoty z ECDC se od ISIN liší řádově (2023: 0,9 vs. 0,01 na 100 tis.); karta nese `_review_note` pro editora. (3) Krajské korelace se publikují **jen s q-hodnotou po Benjamini–Hochberg**; bez korekce se nezveřejňují a nikdy se nepopisují jako příčina. (4) Kraje se v matici **nesčítají do složeného indexu** (různé jednotky a rizika). (5) Extrakty leží v `data/ochrana-zdravi-extrakty.json`, aby je commitoval i `refresh.yml`; surová data `ingest/cache/ochrana_zdravi_raw.json` v repu nejsou. Když zdroj selže, build převezme jeho blok z předchozího snímku (pole `aktualizace` drží čas stažení každého bloku) a extrakty jen doplňuje. (6) Vrstva táborů na geoportálu je mimo sezónu prázdná; sběr táborů patří do letního běhu.

## 2026-11-27 — Newsletter: pevný čas pátek 11:00 i přes MCP, kampaň se plánuje hned (rozhodnutí vydavatele)

- **PR**: `claude/cool-thompson-fapvnb`
- **Co**: Každé vydání odchází v pátek v 11:00 Europe/Prague, ať ho zakládá workflow `newsletter-weekly.yml`, nebo rutina přes MCP Brevo (fallback B v bloku J `PROMPT_ROUTINE.md`). Čas je konstanta `SEND_TIME` ve `scripts/newsletter-run.js`. Přesný řetězec pro Brevo vypíše `node scripts/newsletter-run.js --print-scheduled-at --friday=RRRR-MM-DD`. Rutina kampaň založí nástrojem `create_email_campaign` (ten zakládá jen koncept) a hned ji naplánuje přes `update_email_campaign` se `scheduledAt`. Pak zpětným GET ověří stav `queued`.
- **Proč**: Workflow od 5. 11. 2026 padá na chybějících secretech `ANTHROPIC_API_KEY`/`BREVO_API_KEY`. Fallback přes MCP nechával kampaně jako koncept, který měl vydavatel naplánovat ručně. Vydání 6. a 13. 11. tak neodešla vůbec, vydání 20. 11. odejde až 29. 11.
- **Důsledek**: Koncept čekající na ruční naplánování **nevracet**. Rutina neplánuje na jiný čas než 11:00 a nikdy neposílá hned. Čas, který vydavatel u kampaně ručně posunul, nepřepisuje. Po 10:00 místního času vydání nezakládá.

## 2026-12-03 — Zprávy o síti: celý report ZP MV ČR, registr ÚZIS a „Moje území“

- **PR**: `claude/optimistic-ptolemy-xux9fw`, třída B
- **Co**: (1) Report Power BI ZP MV ČR se prochází celý (tlačítko Regiony, rolování tabulek): síť po území u 48 oborů místo 2, kontrolních součtů 281 místo 186. (2) Nový builder spojuje registr ÚZIS (NRPZS), číselník smluvních zařízení a převodník obcí; stránka má sekci „Moje území“ (obec → kdo tu koho hledá, kdo tu ordinuje) a vysvětlení se schématem. (3) `docs/zpravy-siti-metodika-a-106.md`: srovnatelnost zpráv a návrhy žádostí podle zákona č. 106/1999 Sb.
- **Proč**: zadání vydavatele: ověřit, že je načteno vše, získat srovnatelná data po území, vysvětlit čtenáři, na co se dívá, a napojit registr.
- **Důsledek**: (1) Do reportu Power BI se **neposílají vlastní dotazy**; fetcher jen kliká a roluje jako čtenář. (2) Počet míst z registru **není norma ani kontrola smluv**: registr eviduje oprávnění. Nepsat „mělo by jich být“. (3) Seznamy míst jsou v `data/pojistovny-zpravy-siti-mista-<okres>.json`, aby zůstaly za heslem srovnávače. (4) Název kraje ze zpráv se srovnává na kanonický (VZP píše „Královehradecký“).

## 2026-11-30 — Srovnávač: zprávy o síti podle § 52a jako strojově čtený dataset

- **PR**: `claude/optimistic-ptolemy-xux9fw`, třída C (nová stránka pod heslem, tvrzení o pojmenovaných institucích)
- **Co**: nová stránka `pojistovny-zpravy-siti.html`. Zprávy o síti pěti pojišťoven (VZP 48 PDF, ČPZP 47 PDF, OZP 4 PDF, RBP XLSX a webový filtr, ZP MV ČR report Power BI) převádí na text a parsuje skript; výsledek je `data/pojistovny-zpravy-siti.json` (48 oborů × území × pojišťovna). VoZP a ZPŠ zprávu 30. 11. 2026 na webu neměly. Součástí je inventář náležitostí § 52a.
- **Proč**: zadání vydavatele: velká data nemá číst jazykový model, ale engine. Každý součet se kontroluje proti řádku „Celkem“ ve zprávě (186 kontrol), nerozpoznaný řádek shodí transform.
- **Důsledek**: (1) Čísla se **nepřepočítávají na pojištěnce** ani mezi pojišťovnami neřadí jako kapacita: tentýž lékař má smlouvu s více pojišťovnami. (2) Kontrola náležitostí je inventář („nalezeno / částečně / nenalezeno“), **ne právní posudek**; ruční hodnocení žije v `ingest/mapping/pojistovny_zpravy_siti.json` a před zveřejněním ho má potvrdit člověk. (3) Z reportu ZP MV ČR se bere jen výchozí zobrazení; vlastní dotazy do jeho datového modelu se **neposílají** (model nese i sloupce, které report neukazuje). (5) **Doplněno 2. 12. 2026:** VoZP (51 PDF) a ZPŠ (6 XLSX) zprávu zveřejnily 30. 11. až během dne na adrese `/zprava-o-siti`, která ráno vracela 404. Dataset má od té doby všech sedm pojišťoven; adresu zkoušet znovu i po termínu, než se pojišťovna označí jako „nenalezena“. Žebříček okresů se řadí podle shody **většiny** pojišťoven (`oboru_vetsina`), ne podle pevného prahu tří: se sedmi zprávami by práh tří označil skoro každý okres. (4) RBP zprávu má na stránce Smluvní vztahy, ne pod názvem „zpráva o síti“; při hledání zpráv dalších let projít i tyto stránky, než se pojišťovna označí jako „nenalezena“.

## 2026-11-21 — Srovnávač pojišťoven zpět pod heslem (rozhodnutí vydavatele)

- **PR**: `claude/serene-gauss-8nxppu`, třída C (`middleware.js`, `page-shared.js`)
- **Co**: vydavatel 21. 11. 2026 nechal srovnávač znovu skrýt. Vrácen `middleware.js` (HTTP Basic Auth, heslo z proměnné `POJISTOVNY_HESLO` ve Vercelu; chrání `/pojistovny*`, `/pojistovna*` a `/data/pojistovny*.json`, bez proměnné vrací 503). Dvanáct stránek včetně dotazníku k aplikacím má `noindex`, pásek a titulky „pracovní verze“, stránky jsou pryč ze `STATIC_PAGES`, sitemapy a hlavní navigace. Oznamovací článek `clanek-srovnavac-pojistoven-zverejnen` má `published: false`.
- **Proč**: rozhodnutí vydavatele; ruší zveřejnění z 16. 11. 2026 (záznam níže), včetně jeho věty „heslo ani `noindex` nevracet“.
- **Důsledek**: heslo se **nikdy** nezapisuje do repa (repo je veřejné) — nastavuje ho vydavatel ve Vercelu pro Production i Preview. Dotazník k aplikacím je za heslem také; respondent bez hesla ho nevyplní. Znovuzveřejnění = krok P5.1 plánu, třída C.

## 2026-11-20 — Videa na sociální sítě smí mluvit: hlasy, dialog, hudba a efekty z ElevenLabs

- **PR**: `claude/serene-gauss-8nxppu`
- **Co**: Vydavatel má roční tarif ElevenLabs (≈ 160 000 kreditů měsíčně) a chce ho využít pro videa na sítě: čeština, výrazné hlasy, víc postav, náročnější vysvětlování, 1–2 videa denně. Renderer proto smí hlas i na výšku (mluvené video až 60 s, na šířku 90 s), ve stylu Kompík přibyl **host** (`speaker`: Florence nebo role sestra, lékař, pacient, senior, úředník, záchranář) s vlastní bublinou, jmenovkou a hlasem, podkres a efekty jdou ze souboru (`music`, `sfx`, knihovna `social/reels/audio/`), `--fit-voice` nastaví délky beatů podle řeči. Obsazení drží `social/reels/voices.json`. Pilot: `duo-sestry-absolventi` (Kompík a Florence, 43 s). `PROMPT_ROUTINE.md` blok V vyrábí denně dialog + sólo.
- **Proč**: Hlas a spor dvou postav unesou delší vysvětlení než němý patnáctivteřinový skeč. Naměřené ceny (hlas ≈ 1 kredit za znak, podkres ≈ 900, efekt ≈ 17 za sekundu) dávají dvě videa denně za zhruba 70 000 kreditů měsíčně.
- **Důsledek**: Ruší se pravidlo „na sociální sítě bez hlasu“ z 13. 10. 2026. **NEVRACET** klonování: jen hlasy z knihovny nebo navržené z textového popisu, žádná imitace skutečné osoby, žádný dětský hlas. Hlas je vždy přiznaný (`voice_credit` na kartě, „Animace, text a hlasy: AI“ v popisku). `spoken` hlídá validátor na čísla stejně jako `line`; repliky s číslem se ověřují přepisem. Video musí dávat smysl i bez zvuku. Rutina má strop 4 000 kreditů za běh a nesmí měnit `voices.json`.
- **Hlasy (21. 11. 2026)**: vydavatel poslechem vybral vlastní hlasy navržené z textového popisu — Kompík varianta A, Florence varianta B. Jsou uložené v ElevenLabs a zapsané ve `voices.json` (`origin: designed`); pilot je přegenerovaný s nimi.
- **Otevřené (vydavatel)**: (2) MP4 v gitu: dvě videa denně ≈ 3 GB ročně, přesun mimo repo (Vercel Blob / R2) je potřeba rozhodnout do několika týdnů; (3) dva sloty denně na kanál v Bufferu; (4) zbylých ≈ 90 000 kreditů měsíčně: zvukové verze článků, týdenní delší vysvětlení na šířku, nebo nechat ležet. Generované video (Veo, Kling, Seedance) redakce nedoporučuje — fotorealistické záběry lidí u datového webu podkopávají důvěru.

## 2026-11-16 — Srovnávač pojišťoven zveřejněn, nová sekce Pojišťovny v navigaci (rozhodnutí vydavatele)

- **PR**: „zveřejnění srovnávače pojišťoven“, třída C (odstranění `middleware.js`, `page-shared.js`, stránky do indexu); připravila AI na přímé zadání vydavatele, merguje vydavatel
- **Co**: krok P5.1 z `PLAN-SROVNAVAC-POJISTOVEN.md`. (1) `middleware.js` s HTTP Basic Auth (`POJISTOVNY_HESLO`) smazán; stránky i `data/pojistovny*.json` jsou veřejné. (2) Jedenáct stránek (`pojistovny.html`, devět podstránek, `pojistovna.html`) má `robots: index, follow`, z titulků zmizelo „pracovní verze“. (3) Pásek v hlavičce srovnávače zní „První veřejná verze“ a dál říká, že čísla z výročních zpráv čekají na druhé ověření. (4) Stránky jsou v `STATIC_PAGES` a v `sitemap.xml`. (5) Hlavní navigace má desátou položku **Pojišťovny** s osmi odkazy; mezery mezi položkami jsou na šířkách 721–1480 px zúžené, aby se hlavička nezalomila. (6) Z přehledu odstraněna interní věta o hledání názvu projektu.
- **Proč**: vydavatel 16. 11. 2026 rozhodl stránku zveřejnit. Plán původně vázal zveřejnění na rozhodnutí pracovní skupiny; vydavatel to rozhodnutí převzal.
- **Důsledek**: heslo ani `noindex` na stránky srovnávače nevracet. Proměnná `POJISTOVNY_HESLO` ve Vercelu je nepoužitá a dá se smazat. Semafor zůstává prázdný („zatím nehodnoceno“) a `data/pojistovny-semafor.json` je dál třída C: verdikty o jmenovaných pojišťovnách vznikají až po právu na odpověď. Stav datasetu `pracovni-navrh` v `data/pojistovny.json` se zveřejněním nemění, mění ho až druhé ověření čísel. Přidání další položky do hlavní navigace už se na jeden řádek nevejde.

## 2026-11-12 — Příspěvky pojišťoven: audit nároku, stropů a pořadí podmínek

- **PR**: „audit stránky Příspěvky“, třída B podle `npm run pr:gate` (data a kód stránky pod heslem; reviduje editor)
- **Co**: (1) `stavNaroku` bral víc situací u jednoho příspěvku jako „stačí jedna“. Student bez diagnózy tak dostal do součtu dietu pro celiaky, každé miminko příspěvek pro nedonošené, každý dárce krve příspěvek pro dárce z bezpečnostních sborů. Nově: z životních fází (těhotná, po porodu, novorozenec) stačí jedna, každá další situace je podmínka navíc. (2) Doplněny stropy `pocet` = 1 tam, kde web říká „buď, nebo“ (VZP diety a aktivní/neaktivní dárce, RBP pásma podle počtu odběrů, ZPŠ celiakie student/dospělý, ZP MV prvodárce/dlouhodobý dárce) a redakční strop u ocenění dárců (VoZP, ČPZP). (3) Dárci kostní dřeně a orgánů mají navíc situaci `jine`, aby se nepočítali každému dárci krve. (4) Tabulka ukazuje všechny podmínky (dřív jen první čtyři), seřazené `seradPodminky`: preventivní prohlídka → souběh → diagnóza a potvrzení → ostatní → doklady → podání žádosti. Řádky v tématu jdou od nejvyšší částky.
- **Proč**: zadání vydavatele 12. 11. 2026 („ověř, že jsou tam správně informace, nastavené limity na výše a správně seřazené podmínky“).
- **Důsledek**: (a) nevracet `req.some(...)` v `stavNaroku`; (b) „buď A, nebo B“ patří do `stropy[]`, ne jen do textu podmínky, jinak se obojí sečte; (c) `druh: "navyseni"` u stropu = limit navýšený převodem od jiných pojištěnců, do součtu se nepočítá a nesmí na něj vést `strop_id`; (d) podmínky se v tabulce neořezávají.

## 2026-11-12 — Srovnávač pojišťoven: stránka Příspěvky (katalog příspěvků a pohled domácnosti)

- **PR**: „stránka Příspěvky“, třída C (nová stránka, částky u pojmenovaných institucí; merguje vydavatel)
- **Co**: `pojistovny-prispevky.html` + `data/pojistovny-prispevky.json` (494 příspěvků 7 ZP na rok 2026 z jejich webů) + `src/prispevky-engine.js`. Čtenář složí domácnost a u vybrané pojišťovny vidí tabulku příspěvků, kdo z domácnosti je může čerpat a součet nejvyšších možných částek.
- **Proč**: zadání vydavatele 12. 11. 2026 („kolik mohu čerpat já, otec tří dětí, když budeme všichni u této ZP“; pohledy těhotná, rodina, psychické potíže, stomatologie…).
- **Důsledek**: (1) každá částka má `url` a doslovnou `citace`; bez ověření `node ingest/verify-pojistovny-prispevky.js` se dataset nemění. (2) Do součtu jdou **jen peníze vyplácené pojištěnci**: věcné dary a výkony, které pojišťovna hradí poskytovateli, mají `castka_kc: null` (redakční úpravy nesou `uprava_redakce: true`). (3) Součet je strop, ne očekávané čerpání; **není to hodnocení pojišťovny** a přehled sedmi ZP se **neřadí podle částky** (pořadí kódu), v souladu s rozhodnutím PS 7. 10. 2026. (4) Kreditní systém OZP nemá veřejný kurz kreditů na Kč, proto jsou jeho programy bez částky a nesčítají se.

## 2026-11-05 — Třída A merguje GitHub auto-merge, ne editor

- **PR**: „brána: auto-merge třídy A“, třída C (merguje vydavatel; mění `GOVERNANCE.md` § 3 a `pr-gate.yml`)
- **Co**: krok `Auto-merge třídy A` v `.github/workflows/pr-gate.yml`: u labelu `brana-auto` zapne `gh pr merge --auto --merge` tokenem ze secretu `AUTOMERGE_TOKEN` (fine-grained PAT vydavatele), GitHub PR zmerguje po zelených povinných checkách rulesetu (`check`, `e2e`, `Brána PR`). Krok napřed ověří přes `repos/{repo}/rules/branches/main`, že ruleset všechny tři checky vyžaduje; jinak (i bez tokenu, u PR z forku) jen zapíše důvod do shrnutí a PR nechá editorovi. Kill switch čte vždy z `main` jako crony: při „pozastaveno“ auto-merge nezapne a zapnutý vypne. Po pushi, který PR vyřadí z třídy A, nebo při pozastavení, auto-merge vypne **a vypnutí ověří** (`auto_merge` v REST objektu PR); když se ověřit nepovede, krok spadne a brána jako povinný check PR zablokuje — push autora s právem zápisu auto-merge sám nevypíná a B/C změny by jinak prošly bez revize (nález Codex review). Pauza zapnutá v okně mezi zapnutím auto-merge a doběhnutím CI je pokrytá z druhé strany: `ai-provoz.yml` při `pozastavit` vypne auto-merge na všech otevřených PR a ověří to (červený běh = vypnout ručně); po `obnovit` se auto-merge sám nezapne, zapne ho další push do PR nebo PR zmerguje editor.
- **Proč**: vydavatel mergoval ručně všech 25 posledních PR včetně třídy B; editor (`HSPA – editor`) byl vypnutý a ruleset nikdy neimportovaný. Třída A je mechanická a podle ústavy o ní rozhoduje CI, lidské kliknutí tam nemá co dělat.
- **Důsledek**: **NEPOUŽÍVAT `GITHUB_TOKEN`** pro merge do `main` — push jeho jménem nespustí `regenerate-artifacts.yml`, Vercel build obsahového merge přeskočí (`vercel-ignore-build.sh`) a web se nenasadí. **NEZAPÍNAT auto-merge bez rulesetu** s povinnými checky (PR by se zmergoval před testy). Rozšíření na třídu B je změna ústavy (§ 12: až po 4 týdnech běhu editora s nejvýš jedním S2), ne jen řádek ve workflow.

## 2026-11-02 — Neon projekt `hspa-dotazniky` založen, migrace spuštěny

Na pokyn vydavatele založen Neon projekt `hspa-dotazniky` (org vydavatele, `aws-eu-central-1`,
Postgres 18, databáze `dotazniky`), větve `main` (produkce) a `test` (Preview/zkoušky),
migrace `api/migrations/0001_dotaznik.sql` a `0002_agregace.sql` spuštěny na obou větvích a
ověřeny. `DATABASE_URL` ve Vercelu nastavuje vydavatel ručně (konektor nemá oprávnění).
Podrobnosti: `05_M1_Starter/api/migrations/README.md`.

## 2026-11-02 — Srovnávač pojišťoven: P0.1 (validace, Neon, ochrana podkladů, brána semaforu)

- **PR**: balíček P0.1 z `05_M1_Starter/PLAN-SROVNAVAC-POJISTOVEN.md`, třída C (merguje vydavatel)
- **Co**: `validate:pojistovny` ve `validate:all`; závislost `@neondatabase/serverless` pro `api/dotaznik.js`; `.vercelignore` s celým `ingest/` (z `src/`, `api/` ani HTML se za běhu `ingest/` nečte, takže matcher `middleware.js` se nerozšiřuje); pravidlo `semafor-pojistoven` v `scripts/pr-gate.js` (`data/pojistovny-semafor.json` = C); workflow `visual-a11y.yml` přidává snímky do indexu před kontrolou změn, aby se commitla i baseline nové stránky.
- **Proč**: ruční podklady v `ingest/manual/pojistovny/` by se na Vercelu servírovaly mimo Basic Auth; verdikty semaforu jsou soudy o jmenovaných institucích (metodika § 6), brána je ale zařazuje podle cesty.
- **Důsledek**: verdikty semaforu patří do samostatného souboru `data/pojistovny-semafor.json`, **ne** do klíče `semafor` v `data/pojistovny.json` (ten by brána pustila jako B). Něco z `ingest/` číst za běhu = nejdřív zúžit `.vercelignore`. Nenasazeno, ochranu `ingest/` ověří vydavatel `curl -I` na produkci.

---

## 2026-11-02 — Srovnávač pojišťoven: věková standardizace „Kč na pojištěnce“ (P3.3), váhy zatím placeholder

- **PR**: balíček P3.3 z `05_M1_Starter/PLAN-SROVNAVAC-POJISTOVEN.md`
- **Co**: `ingest/transform_pojistovny_crp.js` agreguje CSV OIS 11-47 na `data/pojistovny-vek.json` (ZP × 19 pásem × pohlaví, CRP 2025); `ingest/lib/standardizace.js` + `ingest/transform_pojistovny_standardizace.js` doplňují `hospodareni.naklady_na_pojistence_std_kc` a `fond_prevence_na_pojistence_std_kc` s faktorem E_ČR / E_ZP z nákladových vah (`ingest/manual/pojistovny/nakladove-indexy-2024.json`). Postup v `docs/metodika-srovnavac-pojistoven.md` § 4.1 podrobně.
- **Proč**: metodika § 4.1 vyžaduje standardizaci na strukturu ČR; VZP má 22,9 % pojištěnců 65+, ČPZP 16,8 %.
- **Důsledek**: doložené nákladové indexy pro rok 2024 v repu nejsou, proto `stav: placeholder-bez-vah`, všechny váhy = 1, faktor 1, standardizovaná hodnota = nestandardizovaná. **NEVYMÝŠLET** váhy (ani z orientačních čísel v draftu o přerozdělení); doplní je až potvrzení odborné skupiny (otevřené otázky v metodice).

---

## 2026-11-02 — Jedna paleta pojišťoven (`--zp-*`): VZP přestává být červená

- **PR**: balíček P1.1 z `05_M1_Starter/PLAN-SROVNAVAC-POJISTOVEN.md`
- **Co**: Atlas pojištěnců (`ZP_COLORS`, VZP brand červená `#b8361e`) a Srovnávač (`ZP_COLOR`, VZP v `--ink`) měly dvě různé palety bez dark varianty. Nahrazeno jednou paletou sedmi tokenů `--zp-111 … --zp-213` (light v `:root`, dark v `:root[data-theme="dark"]`) + `--zp-neutral`; logika v `src/zp-palette.js`. Atlas čte přeložené hodnoty tokenů a po přepnutí tématu překresluje grafy; natvrdo zapsaný inkoust, pozadí tooltipů a font Inter v `pojistenci.js` nahrazeny tokeny `--ink`, `--paper`, `--rule2`, `--sans`.
- **Proč**: `--red` patří hrotu kompasu a stavu bad (`--bad`); červená VZP v Atlasu kolidovala s významem „špatně“ a čtenář se musel mezi stránkami učit barvy znovu. Stará paleta Srovnávače padala na validátoru palety (lightness, chroma), stará paleta Atlasu na CVD (ΔE 3,5). V tmavém režimu zůstával v Atlasu světlý/nečitelný tooltip a tmavý text na tmavém pozadí.
- **Důsledek**: **NEVRACET** červenou VZP ani barvy pojišťoven jako hex v JS. Nová pojišťovna = nový token v obou tématech + řádek v `ZP` (pořadí podle kódu, nerecyklovat). Text se barvou série nebarví, identitu nese tečka.

---

## 2026-11-02 — Paleta pojišťoven: brandové odstíny místo referenční dataviz palety (rozhodnutí vydavatele)

- **PR**: úprava balíčku P1.1 z `05_M1_Starter/PLAN-SROVNAVAC-POJISTOVEN.md` § 2.3
- **Co**: tokeny `--zp-111 … --zp-213` byly z referenční kategorické palety dataviz (VZP modrá, RBP fialová). Vydavatel: „držet barvy napříč celou stránkou podle pojišťovny, paletu udělat víc podle jejich brandu (VZP má třeba červenou)“. Každá pojišťovna má teď odstín svého loga stažený z webu (vzp.cz červená `#e6300e`, vozp.cz zelená `#166937`, cpzp.cz azurová `#00aee7`, ozp.cz fialová `#702082`, zpskoda.cz oranžová `#f36f21`, zpmvcr.cz navy `#283796`, rbp213.cz azurová `#00a3e0`), upravený ve světlosti/sytosti pro validátor dataviz (light i dark). Brand originály a zdroje v `ZP[].brand` (`src/zp-palette.js`), tabulka v `docs/visual-components.md` → „Paleta pojišťoven“.
- **Proč**: čtenář má poznat pojišťovnu po barvě napříč Atlasem, Srovnávačem i podstránkami; referenční paleta s brandem nesouvisela (RBP není fialová ani červená, je azurová; VZP je červená).
- **Důsledek**: VZP je červená rodina (malinová/karmín), ale **ne stavová `--red`** — ΔE v OKLab ≥ 15 (light 15,7, dark 15,0), hlídá `tests/zp-palette.test.js`; `--red` zůstává hrotu kompasu a stavu bad. **Série = brand rodina, stavy = ikona + text**, nikdy barva sama. Dark VZP (`#b30420`) má kontrast 2,6 : 1 na pozadí (WARN, relief = popisky/tabulka), ZPŠ dark vs dark `--red` ΔE 10,0 je nejtěsnější místo palety. Při změně odstínu vždy znovu validátor v obou režimech + ΔE vůči `--red`/`--good`/`--warn`. **NEVRACET** referenční paletu (VZP modrá) ani červenou VZP v hex podobě `--red`. Popisky uvnitř segmentů (`--zpv-on-*` v sekci zp-viz) závisejí na jasu série a po změně palety je nutné je přepočítat.

---

## 2026-11-02 — Seed-audit, dávka 3: ambulantní kontakty, sestry, lékaři 55+, antibiotika, HPV, odvratitelné hospitalizace

- **PR**: `claude/gallant-heisenberg-wibiow` (dávka 3, `docs/seed-audit.md`)
- **Co**: Živě z OECD nově `ambulantni_kontakty_per_capita` (11,2 → 9,0 konzultace na obyvatele, OECD 8,1), `sestry_per_1000` (9,09, OECD 9,64, EU 8,56) a `podil_prakticti_lekari` (17,17 %, OECD 22,5). Ručně opraveno `podil_lekaru_55plus` (41 → 40,1 % 2024, OECD 29,8, EU 33,7), u `spotreba_antibiotik` hodnota 15,0 (ECDC ESAC-Net, komunitní; OECD primární péče 15,4, průměr 15,7) bez neověřené řady, u `vakcinace_hpv` nový rok 2024 (68,3 %) bez benchmarku, u `hospitalizace_acsc` rok 2023 a řada z OECD HCQI. Ověřeno beze změny: prevalence duševních poruch (NÚDZ), centrové léky (OIS-11-06), incidence karcinomu prsu (Country Cancer Profile).
- **Proč**: „Češi chodí k lékaři dvakrát častěji než Evropané“ neplatí (OECD: o desetinu víc); HPV „OECD 75 %“ a antibiotika „trend klesá“ neměly zdroj — celková spotřeba antibiotik po pandemii roste.
- **Důsledek**: **NEVRACET** „11,2 kontaktu“, „OECD 6,8“, „OECD 75 %“ u HPV. Citace OECD Health at a Glance 2025 s rokem 2023 (lékaři 4,2 / 3,9, sestry 9,0 / 9,2, antibiotika 15 / 16) jsou platné a nepřepisovat je na čísla 2024 bez uvedení roku.

---

## 2026-11-02 — Seed-audit, dávka 2: léky, lékaři, psychiatrie, císařské řezy, dětská obezita, nemocniční infekce, pneumokoky

- **PR**: `claude/gallant-heisenberg-wibiow` (dávka 2 auditu seed indikátorů, `docs/seed-audit.md`)
- **Co**: Sedm indikátorů opraveno proti primárním zdrojům. Živě z OECD (nové mapování v `ingest/mapping/oecd_sdmx2_codes.json`): `vydaje_leky_hdp` 1,7 → 1,16 % HDP (SHA HC.5.1, OECD 1,28, EU 1,32; přejmenováno na „mimo nemocnice“), `lekari_per_1000` 4,2 → 4,29 (OECD 4,02, EU 4,36), `psychiatrie_prumerna_delka_hospitalizace` 43 → 38,8 dne (2022, OECD 28,5, EU 23,4). Ručně ověřeno: `cezarsky_rez_pct` 28,3 → 26,3 na 100 živě narozených (OECD 27,3, EU 30,8), `deti_obezita_cosi` 26,3 % (2019) → 21,0 % (COSI 6. kolo, 2023; region WHO Europe 25 %), `infekce_nosokomialni` 6,5 → 6,7 % (ECDC PPS 2022–2023, medián EU/EHP 6,8; 2016–2017 také 6,7), `vakcinace_pneumokok_65` 5,5 → 28,6 % (ÚZIS NZIS 2025, bez benchmarku). Ověřeno beze změny hodnoty: `vakcinace_hexa_deti`, `polypragmazie_65plus`, `spokojenost_pece` (75 %, OECD 64; EU 67 a řada odstraněny). Opravené články nesou viditelnou poznámku „Oprava · 2. listopadu 2026“.
- **Proč**: Hodnoty, řady i benchmarky seedů neměly zdroj a v několika případech obracely závěr článků: léky „nad průměrem OECD“ (jsou pod), pneumokoky „19 z 20 seniorů neočkováno, OECD 50 %“ (očkovaná je zhruba třetina, OECD údaj nevede), dětská obezita „soustavně roste“ (studie z dat COSI změnu 2008–2019 nenašla), lékaři „víc než průměrná evropská země“ (jsou pod průměrem EU). Zápis z 30. 10. 2026 výše, že „léky % HDP sedí“, byl chybný — srovnání tehdy neproběhlo proti SHA HC.5.1.
- **Důsledek**: **NEVRACET** seed hodnoty ani benchmarky „OECD 50 %“ (pneumokoky), „OECD 5,5 % / EU 5,9 %“ (HAI), „OECD 19 dní“ (psychiatrie), „průměr 29,8 %“ (COSI), „EU 67 %“ (spokojenost). Pneumokoky nemají mezinárodní benchmark — nevymýšlet ho. COSI má zatím jediný bod podle definic WHO; rostoucí řadu nedoplňovat bez zdroje. `cezarsky_rez_pct` má v kartě `oecd_sdmx2` bez mapování (fetcher neumí měřítko na 100), hodnotu při kvartálním refreshi aktualizovat ručně.

---

## 2026-10-30 — Délka hospitalizace a zubaři podle OECD; průměr OECD pod 10 na dvě desetinná místa

- **PR**: `claude/gallant-heisenberg-wibiow` (navazuje na opravu CT/MR)
- **Co**: `prumerna_delka_hospitalizace` přešla ze seedu 7 dní (akutní + následná péče) proti OECD 6,5 na OECD `DF_KEY_INDIC`, léčebná péče HC.1: 5,7 dne proti průměru OECD 6,55 (2024), signál warn → good. `stomatologove_per_1000` ze seedu 0,78 („nadprůměr“, OECD 0,71) na OECD `DF_DNST`: 0,76, průměr OECD 0,76, EU 0,88, signál good → warn. Opraveny čtyři články s viditelnou poznámkou (domácí péče, hospitalizujeme nejvíc, občan v síti, okresní nemocnice), u přesunu péče z lůžek aktualizace. Fetcher `oecd_sdmx2` zaokrouhloval průměr OECD vždy na jedno desetinné místo (0,756 → 0,8) — pod 10 nově na dvě. Statické stránky `indikator-*.html` přegenerovány (zaostávaly i u CT/MR).
- **Proč**: Seed nebyl srovnatelný s benchmarkem a obracel signál. Ostatních osm seed indikátorů ověřených týž den proti OECD (lékaři, sestry, výdaje % HDP, léky % HDP, přímé platby, psychiatrická lůžka, podíl praktiků, lékaři 55+) sedí; rozdíly v EU benchmarku jsou dané váženým agregátem EU27 vs. prostým průměrem, ne chybou.
- **Důsledek**: **NEVRACET** tvrzení „Češi leží v nemocnici déle než průměr OECD“ — akutní pobyt je kratší. Nadužívání lůžek dokládá počet hospitalizací, ne jejich délka. Průměr EU u nových OECD indikátorů = prostý průměr členských zemí EU v datech OECD, napsat to do `benchmark_source.note`.

---

## 2026-10-30 — CT a MR na milion obyvatel: živá data OECD místo seedu, oprava čtyř článků

- **PR**: `claude/gallant-heisenberg-wibiow` (doladění dat DŘ + covery s grafy)
- **Co**: `ct_per_milion` a `mri_per_milion` přešly ze seedu (CT 28 / OECD 26 / EU 24, MR 12 / OECD 16 / EU 14,5) na OECD SDMX `DSD_HEALTH_REAC_HOSP@DF_MED_TECH` (mapping v `ingest/mapping/oecd_sdmx2_codes.json`): CT 16,41 proti průměru OECD 28,8, MR 13,48 proti 19,9 (2024). Hodnoty sedí s ÚZIS SSS-04-02 (179 CT, 147 MR). Opraveny publikované články `clanek-zobrazovaci-metody-ct-mri` (přepsán, padla teze „CT nad průměrem“), `clanek-rakovina-tlusteho-streva`, `clanek-mri-vysetreni-cesko` (115 přístrojů z TZ VZP není celý park) a `clanek-mamografy-nejmene-v-eu-2026`; každý má viditelnou poznámku o opravě.
- **Proč**: Seed hodnoty neodpovídaly žádnému zdroji a ověřovací protokol z 20. 8. 2026 je mylně připsal ÚZIS. Publikované chybné číslo je incident (GOVERNANCE § 9) — zápis do `docs/incidents.md` patří editorovi.
- **Důsledek**: **NEVRACET** seed hodnoty ani benchmark EU (fetcher ho nepočítá; při příštím ingestu by zmizel). Tvrzení „Česko má CT nad průměrem OECD“ je nepravdivé. Při ověřování indikátoru se hodnota vždy dohledá v primárním souboru, ne v `data/indicators.json`.

---

## 2026-10-14 — Esej ve stylu Gladwella jako forma článku, když to data unesou

- **PR**: `claude/determined-mayer-y0gud5` (vydání série „Co čísla neříkají“ + úprava rutiny)
- **Co**: Vydavatel schválil a pustil do publikační fronty čtyři eseje série „Co čísla neříkají“ (`co-cisla-nerikaji`: praktik, zeměpis péče, Roseto, prevence). `PROMPT_ROUTINE.md` § 8.2a: nad datovým rámcem rutina rozhodne o formě. Esej píše jen tehdy, když má doloženou scénu, obrat v recenzované studii i ověřená česká data. Jinak píše dosavadní článek podle § 8.3.
- **Proč**: Vydavatel: „tohle je způsob, jak se ty příběhy mají vyprávět, pokud jsou k tomu data“. Esej s obratem a přiznanými limity čtenáři vysvětlí mechanismus lépe než výčet čísel.
- **Důsledek**: Málo dat se **NEPŘIKRÝVÁ** vyprávěním. Bez doložené scény nebo bez obratu se esej nepíše. Žádné vymyšlené osoby ani citáty, modelová situace jen výslovně označená. Seed a „Ilustrativní“ hodnoty nikdy jako fakt. Nové eseje se řadí jako další díly série `co-cisla-nerikaji`.

## 2026-10-13 — Webová videa na šířku smí mít syntetický český hlas (ElevenLabs)

- **PR**: `claude/determined-mayer-y0gud5` (videa k `poplatky.html`)
- **Co**: Renderer animovaných příspěvků umí `"format": "landscape"` (16:9 1920×1080, do 40 s) a dva nové beaty: `board` (Kompíkova tabule „smí / nesmí“) a `step` (Florence provádí krok za krokem). Vydavatel pro tato webová videa výslovně povolil syntetický český hlas z ElevenLabs („v tomto případě povoluji Eleven Labs pro český hlas, tady to dává smysl“). Beat nese `voice` (mp3 v `social/reels/voice/<slug>/`), scénář `voice_credit`, který koncová karta i přepis pod videem uvádějí. Použity jsou hlasy z knihovny („Pavel“ pro Kompíka, „Eva“ pro Florence), žádný klon.
- **Proč**: Video vložené do stránky jako průvodce (stížnost krok za krokem) se poslouchá jako výklad. Na webu velikost souboru nevadí, takže se drží plná kvalita (`crf` 22).
- **Důsledek**: Hlas je **jen** u `format: landscape`. Validátor ho jinde odmítne a sociální sítě zůstávají bez hlasu (pravidla skillu). Nikdy neklonovat hlas skutečné osoby. Florence je vždy označená jako AI. Nové hlasové repliky stojí kredity ElevenLabs a generují se jen na pokyn vydavatele.

## 2026-10-12 — Fronta Bufferu jen z videí, rutina vyrábí 1 video denně

- **PR**: `claude/quirky-planck-byh0j6` (úprava rutiny)
- **Co**: Vydavatel nechal smazat celou frontu Bufferu (27 obrázkových příspěvků) a nahradit ji 15 video příspěvky (5 videí × FB, IG, X). `PROMPT_ROUTINE.md`: blok B plní frontu **výhradně video příspěvky** (IG a FB reel, X video, `isAiGenerated`, UTM `utm_campaign=reels`, „Animace a text: AI" v textu). Nový blok **V — Video dne** vyrobí podle skillu `animovane-prispevky` jedno video za běh a střídá styly Kompík a Florence. Blok K audituje fakta scénáře. `social-publish.yml` (Notion → Buffer) běží jen ručně. `render.js --poster-time` vrací `thumbnailOffset`.
- **Proč**: Vydavatel chce na sítích místo fotografických karet animované příspěvky („jen videa"). Kdyby fronta nedostávala nová videa, vyprázdnila by se za pár dní, proto je výroba součástí denní rutiny.
- **Důsledek**: **NEDOPLŇOVAT** frontu obrázkovými kartami ani Story grafikami, ani když je krátká. Nahlásí se „čeká na videa". Video jde do fronty až po merge a nasazení (HTTP 200). Repo roste o ~2–2,5 MB denně (~0,8 GB ročně). Pokud to začne vadit, je to rozhodnutí pro vydavatele (Git LFS nebo externí hosting videí). Statické karty (`scripts/generate-ig-cards.js`) zůstávají jako kostra pro výběr čísel do videí.

---

## 2026-10-12 — Druhý styl animovaných příspěvků: „Florence komentuje"

- **PR**: `claude/quirky-planck-byh0j6` (navazuje na Kompíka)
- **Co**: AI autorka Florence jako animovaná postava (`social/reels/characters/florence.js`) a samostatný styl `"style": "florence"` (`social/reels/lib/florence-scene.js`): tmavá scéna s lampou, titulky po kouscích (TikTok), číslo nasvícené lampou, noční podkres. Volbu stylu řeší `lib/styles.js`; společná kontrola faktů je v `lib/facts.js`. Tvář a modelový list jsou v `assets/brand/maskot/florence-*`. Ve stejném PR vznikla další tři videa s Kompíkem (nenaplněná potřeba péče, odvratitelné hospitalizace, očkování seniorů proti pneumokokům) a pilot Florence (čekání na specialistu).
- **Proč**: Vydavatel chtěl vedle vysvětlujícího Kompíka „separátní styl, který má hlavně zaujmout", s Florence jako tváří. Florence má být krásná a mít šarm, protože to je potenciál pro sítě.
- **Důsledek**: Florence je vždy viditelně AI: odznak „AI" na klopě, štítek „FLORENCE · AI AUTORKA" na každém snímku, „Text a animace: AI" na kartě. Test to hlídá, **NEODSTRAŇOVAT**. Je půvabná, ale ne lascivní (žádný výstřih ani vyzývavé pózy). Ironie míří na paradoxy systému, ne na lidi. Fakta podléhají stejné kázni jako u Kompíka.

---

## 2026-10-12 — Animované příspěvky s maskotem Kompíkem (Reels/Stories)

- **PR**: `claude/quirky-planck-byh0j6`
- **Co**: Nový formát sociálních příspěvků — 10–20s vertikální animace (9:16) s maskotem **Kompík** (živý kompas HSPA Monitoru, střelka na hlavě = ukazovátko a měřič nálady) a postavičkami místo grafů a fotek. Renderer `05_M1_Starter/social/reels/` (SVG → resvg → ffmpeg, syntetizovaný zvuk, offline), scénáře `social/reels/scripts/<slug>.json`, výstup `assets/social/reels/<slug>.mp4` (cesta, kterou už čte vertikální slot v `PROMPT_ROUTINE.md` blok B). Tvář a logo série v `assets/brand/maskot/` (`npm run brand:maskot`). Postup a pravidla: skill `.claude/skills/animovane-prispevky/`. Pilot: `clanek-absolventi-osetrovatelstvi`.
- **Proč**: Vydavatel chce místo statických (fotografických) karet virální animované příspěvky s rozpoznatelnou tváří. Postavičky ukážou číslo tělem (dav 16 vs. 35), což je čitelné bez zvuku i bez grafu. Mění dřívější bod `MARKETING-PLAN.md` „žádné Story/Reels".
- **Důsledek**:
  - Každé číslo ve videu musí mít `facts[].quote` = doslovnou větu z článku (test `tests/reels-engine.test.js` ji v článku hledá); počet postaviček × `per` se od hodnoty liší nejvýš o 10 %; pointa má `basis`. **NEOBCHÁZET** validátor.
  - Červená jen na hrotu střelky (brand), žádné skutečné osoby ani loga, Kompík nemluví lidským hlasem (žvatlá, text nese bublina), koncová karta vždy nese zdroj a „Animace a text: AI".
  - Videa jsou v gitu: ≤ 3 MB, kadence doporučeně 2–3 týdně. Zapojení výroby do denní rutiny (`PROMPT_ROUTINE.md`) je samostatné rozhodnutí vydavatele.

---

## 2026-10-05 — Herní stránky bez časových popupů; newsletter až po verdiktu

- **PR**: `claude/sleepy-rubin-5ud558` (vyhláška v3, Tři židle)
- **Co**: `renderModuleNav(id, { popups: 'manual' })` na `vyhlaska.html`, `reditel.html`, `pribeh-pacienta.html`, `hra.html` a `porovnani.html` vypíná časový newsletter popup i popup Týdne zdraví / veder. Newsletter si herní stránky vyvolají samy (`src/hra-newsletter.js` → `requestNewsletterPopup({ variant: 'hra' })`) až po prvním verdiktu a ~15 s bez interakce, s textem navázaným na hru (`vyhlaska-hra.json → newsletter_hook`, datovaný `valid_until` s fallbackem). Session limit popupu je per varianta (`newsletter-popup.js → sessionBlocks`): generická nejvýš 1× za návštěvu a nikdy po herní, herní nejvýš 1× nezávisle na generické; 30denní stopka a „subscribed" platí pro obě.
- **Proč**: Priorita „Týden zdraví > vedra > newsletter" umlčela newsletter na celém webu od 23. 9. (ohlášení Dne srdce) nejméně do 11. 10. (Den duševního zdraví) a při hustém podzimním kalendáři prakticky do 1. 11. — vlastník si na hře popup přál, a zjistilo se, že nevyskakuje nikde. Zároveň je 10 s od načtení u hry se 17 posuvníky nejhorší možný okamžik (přeruší tahání) a kampaň Týdne zdraví uprostřed dělení 40 miliard nedává smysl. Herní popup má navíc hák („skutečná vyhláška vyjde do konce října — pošleme srovnání"), který generický text nemá.
- **Důsledek**: **NEVRACET** časový popup ani Týden zdraví na herní stránky přes `renderModuleNav` bez `popups: 'manual'`; nový herní akt musí volat `armGameNewsletter` sám. Priorita popupů na ostatních stránkách se nemění. Hook v datech má `valid_until` — po termínu ho buď aktualizovat (nový hák), nebo nechat spadnout na fallback; validátor `validate-vyhlaska-hra.js` hlídá úplnost.

---

## 2026-09-13 — Jedna rutina agenta (`PROMPT_ROUTINE.md`) místo šesti

- **PR**: `claude/emergency-services-map-cz-1errdv` (konsolidace rutin)
- **Co**: Sloučeny prompt soubory `PROMPT_DAILY_ROUTINE.md`, `05_M1_Starter/PROMPT_NIGHTLY_ROUTINE.md`, `PROMPT_SOCIAL_ROUTINE.md`, `PROMPT_NEWSLETTER_ROUTINE.md`, `PROMPT_AWARENESS_ROUTINE.md` a prompt Routine „HSPA - indikatory" (žil jen v UI) do **jediného** `PROMPT_ROUTINE.md` v kořeni repa. Jedna Routine (`HSPA – rutina`, cron `0 1 * * *` UTC) projde bloky A–L s kalendářem uvnitř souboru (indikátor pondělí, evidence-audit neděle, newsletter kontrola pátek, revize korpusu jen 2.–8. den čtvrtletí, Týdny zdraví 42 dní dopředu). Staré soubory smazány, odkazy přesměrovány.
- **Proč**: Šest paralelních běhů generovalo šum — až tři PR za noc, denní issues, a hlavně **272 zacommitovaných souborů** `discovery/*.md` (kořen + `05_M1_Starter/`) s discovery reporty, routingem, datovými rámci a auditními protokoly, které nikdo nečetl. Redakce chtěla ráno jednu věc ke schválení.
- **Důsledek**:
  - **NEVRACET** samostatné rutiny ani per-run soubory. Report běhu je **tělo PR** (`<details>` sekce); pracovní soubory jen v gitignored `reports/`. Adresáře `discovery/` jsou zmrazený archiv a jsou gitignored (nové soubory se nepřidají ani omylem).
  - Šum má tvrdé stropy (§ 0 souboru): 1 větev `claude/rutina-RRRR-MM-DD`, ≤ 1 PR, ≤ 1 issue (existující `rutina …` issue mladší 7 dní se doplňuje komentářem), žádné komentáře na GitHubu.
  - Nový indikátor **není denní** (dřív rutina „HSPA - indikatory" dodávala PR s indikátorem + článkem každý den): pondělí nebo reaktivně, když discovery najde nový dataset. Změna kadence = jeden řádek v § 3.
  - Newsletter zůstává na GitHub Actions `newsletter-weekly.yml`; rutina v pátek jen ověřuje a má fallback. Kvartální `nightly-scan.yml` zůstává jako nezávislý reportér.
  - Konvence commit zpráv rutiny: `content(clanky)`, `feat(indikator)`, `data(legislativa|barometr|evidence-audit)`, `fix(clanky)`, `chore(audit)`.

---

## 2026-07-06 — Legacy OECD fetcher (`oecd.js`) retirován, konsolidace na `oecd_sdmx2.js`

- **PR**: U4 (`claude/web-audit-roadmap-kmnl5r`)
- **Co**: Odstraněn `ingest/fetchers/oecd.js` (+ osiřelý `ingest/mapping/oecd_codes.json`, `tests/oecd.test.js`, npm skript `ingest:oecd`, krok „OECD Health" v `ingest/run.js`). Legacy fetcher volal zrušený endpoint `stats.oecd.org/SDMX-JSON` → **404 při každém běhu ingestu**. Jediná OECD cesta je nyní `oecd_sdmx2.js` (nový Data Explorer endpoint `sdmx.oecd.org`, SDMX-JSON 2.0, benchmark JEN z 38 členů `OECD_MEMBERS`).
- **Proč**: Endpoint mrtvý, `oecd_sdmx2.js` je jeho hotová náhrada. Všech 8 indikátorů staré `oecd_codes.json` už mělo jiný primární zdroj (Eurostat / ÚZIS NRH+NRZP / ČSÚ SHA / EHIS-SZÚ), takže žádnou OECD hodnotu neztrácíme — jde o čistou konsolidaci.
- **Důsledek**: **NEVRACET** `oecd.js`, `oecd_codes.json` ani `stats.oecd.org` do pipeline. Nový OECD indikátor = řádek do `ingest/mapping/oecd_sdmx2_codes.json` + karta `type: oecd_sdmx2`. `alkohol_spotreba` **ponecháno seed záměrně**: OECD recorded consumption 11,2 l (2023) je nesouměřitelné s národním odhadem 14,4 l (vč. neregistrované spotřeby) — swap by byl tichá záměna metriky; doloženo v `indicators/alkohol_spotreba.json` → `limitations`. `spokojenost_pece` je survey (Gallup/Eurobarometer) bez strojového SDMX dataflow → zůstává seed/ilustrativní. Pozn.: `ingest/lib/sdmx.js` + `tests/sdmx.test.js` (legacy SDMX-JSON parser) a `config.oecd.base` ponechány jako neškodný osamocený util — netahat je zpět do fetcheru.

---

## 2026-06-10 — Korekce katarakty: 35,8 % → 98,7 % (signal flip bad→good)

- **PR**: #566
- **Co**: Indikátor `jednodenni_chirurgie_katarakta` a publikovaný článek tvrdily, že ČR provádí ambulantně jen 35,8 % kataraktových operací. Ověření primárního OECD dataflow `DSD_HEALTH_PROC@DF_SURG_PROC` ukázalo opak: **98,7 %** výkonů bez přenocování (2022; 143 173 výkonů, jen 1 841 s hospitalizací), OECD ⌀ 94,5 %.
- **Proč**: Stará řada počítala jen nemocniční day cases a míjela ambulantní oční centra, kde se v ČR provádí většina kataraktové chirurgie.
- **Důsledek**: **NEVRACET** hodnoty ~35 % ani narativ „Česko zaostává v ambulantní kataraktě" — je vyvrácený primárními daty. Článek je přepsán jako korekční analýza; otevřená otázka zní „proč se ambulantní model neprosadil u dalších výkonů".

---

## 2026-06-10 — OECD benchmark jen z členských zemí

- **PR**: #566
- **Co**: `oecd_sdmx2.js` počítá „OECD průměr" výhradně z 38 členských zemí (konstanta `OECD_MEMBERS`); dataflows obsahují i partnerské země (BGR, ROU, HRV, PER…), které průměr zkreslovaly.
- **Důsledek**: Nový OECD benchmark vždy přes tento fetcher (members-only). Nepřidávat benchmarky počítané ze všech REF_AREA.

---

## 2026-06-10 — Výpadky léčiv: aktivní = jen přerušení (P), ne ukončení (K)

- **PR**: #566
- **Co**: `vypadky_leciv_aktivni` počítá jen aktivní **přerušení** dodávek (1 378 k 10. 6. 2026). Trvalá **ukončení** (K) se od 2007 kumulují (12 700+ LP) a nejsou „výpadek", ale stažení z trhu — drží se zvlášť (`discontinued_total`). Historický trend se rekonstruuje přehráním kumulativního feedu k 31. 12. (`yearEndTrend`).
- **Důsledek**: Nezahrnovat K do aktivních výpadků (nafouklo by metriku o řád). Seed hodnota 2 210 byla neověřitelná — nevracet.

---

## 2026-05-27 — Plán Kvalita péče (PUK + INDIKO)

- **PR**: #418 (`docs(plan): plán implementace „Kvalita péče"`)
- **Co**: Living spec `05_M1_Starter/PLAN-KVALITA-PECE.md` — nová podstránka s klinickými indikátory z PUK (KZP) a INDIKO (FBMI ČVUT).
- **Stav**:
  - Souhlas k re-publikaci dat: ✅ KZP, ✅ FBMI ČVUT
  - Datová akvizice: **scraping** (oba portály bez API)
  - 5 fází (Fáze 0 submenu → Fáze 4 scrapery) + 3 nové fáze před publikací (Verifikace, Grafika, Publication)
  - Estimace: ~9–11 večerů
- **Důsledek pro novou session**: Pokud uživatel řekne „pokračujeme s Kvalitou péče", začni PR-1 (Fáze 0 — submenu architektura).

---

## 2026-05-27 — GA4 fix: analytics_storage 'denied' → 'granted'

- **PR**: #415
- **Co**: V `src/analytics.js` změněn default `analytics_storage` na `granted`.
- **Proč**: GA Admin hlásil „No data received" — Consent Mode v2 s default-denied posílá jen modelované cookieless pings, neviditelné ve verifikaci.
- **Důsledek**: Reklamní storage (`ad_storage`, `ad_user_data`, `ad_personalization`) zůstávají **denied** — nevracet! Pouze analytická vrstva je povolená.

---

## 2026-05-26 — Articles hub: cover obrázek vlevo + text vpravo

- **PR**: #407
- **Co**: `clanky.html` má grid layout — cover image left (320px), text right (full-width column).
- **Důsledek**: Před publikací nového článku **vždy vygeneruj cover** přes `node ingest/scripts/generate-article-cover.js {id}`. 40+ článků již má, scraper-fallback collapse grid na single-column pokud cover chybí.

---

## 2026-05-26 — Editorial dot před „Články" v menu

- **PR**: #413
- **Co**: 5×5 px červený puntík před „Články" v top nav (CSS `.module-tab-editorial::before`).
- **Proč**: Decent vizuální signál „redakční srdce portálu" bez kolize s `.active` state.
- **Důsledek**: Pokud bude další sekce signalizovaná jako „editorial heart", **nezavádět druhý marker** — používat existující třídu nebo navrhnout jiný indikátor.

---

## 2026-05-26 — Persona switcher (Veřejnost/Odborník/Politik) ODSTRANĚN

- **PR**: #402 + cleanup #405
- **Co**: Top-nav switcher 3 person + `tldr_expert` / `tldr_policy` rendering odstraněn z UI.
- **Proč**: „Nemělo to žádnou funkci" — buttons neměly měřitelný dopad, persona text byl pro většinu uživatelů neviditelný.
- **Důsledek**:
  - **NEVRACET** persona switcher.
  - `tldr_expert` a `tldr_policy` zůstávají v `data/explainers.json` a `data/strategies.json` jako **dead content** (validátor je stále vyžaduje, ale UI je nezobrazí — vrací jen `tldr_public` přes `audienceText()`).
  - `filterExplainers()` prohledává jen `tldr_public` (PR #405 fix proti phantom search matches).
  - Pokud někdy persona switcher vrátíme, schéma se nemění — jen se zapne UI vrstva.

---

## 2026-05-25 — Score widget v hlavičce ODSTRANĚN

- **PR**: #402
- **Co**: `<span class="masthead-score">Skóre českého zdravotnictví: 28/100 · OECD průměr 71</span>` smazán z 95 HTML souborů.
- **Proč**: „Nemělo to žádnou funkci" — ozdobný widget bez interakce, mlžil sdělení.
- **Důsledek**:
  - **NEVRACET** widget.
  - `#czScore` element už neexistuje — `renderHSPAScore()` v `page-shared.js` ho nereferencuje (PR #405 cleanup).
  - `applyDataStats()` stále plní `[data-stat="X"]` placeholdery v `o-projektu.html`, `hspa-prehled.html` (statistiky o počtu indikátorů, ne skóre).

---

## 2026-05-25 — § 16b limity doplatků opraveny

- **PR**: #409
- **Co**: V `clanek-narok-pojistence-1-co-to-je.html` chybný text „200 / 500 / 1 000 / 5 000 Kč" opraven na **500 / 1 000 / 5 000 Kč** (skutečné kategorie dle aktuálního znění § 16b ZVZP).
- **Důsledek**: Limit 200 Kč v zákoně 48/1997 Sb. **NEEXISTUJE**. Pokud bude článek tématicky znovu řešen, ověř proti aktuálnímu znění + tisková zpráva ZP MV ČR.

---

## 2026-05-25 — Ředitel ÚZIS = Ladislav Dušek (NE Petr)

- **PR**: #409
- **Co**: V `clanek-narok-pojistence-2-demograficky-tlak.html` opraveno chybné jméno.
- **Důsledek**: Při zmínce ředitele ÚZIS vždy `prof. RNDr. Ladislav Dušek, Ph.D.` (od 2014). Žádný Petr.

---

## 2026-05-25 — OECD Health at a Glance 2025 aktualizace

- **PR**: #400
- **Co**: 9 OECD benchmarků aktualizováno podle HAaG 2025:
  - `alkohol_spotreba`: oecd 8.9 (zachováno kvůli WHO metodice)
  - `hospitalizace_acsc`: 580 → 592, oecd 480 → 473
  - `obezita_prevalence`: oecd 19.4 → 19
  - `sebevrazdy_per_100k`: oecd 10.5 → 11 (signal bad → warn)
  - `spotreba_antibiotik`: oecd 17.5 → 16, eu 18.5 → 18.3
  - `unmet_need_medical`: oecd 2.4 → 3
  - + glosář, explainery, timeline
- **Důsledek**: Pokud bude další HAaG (2027), opakovat patternem — vyhledat „Health at a Glance 2024" a „Health at a Glance 2023" reference a aktualizovat.

---

## 2026-05-25 — „Příbuzné sekce" napříč webem

- **PR**: #401
- **Co**: Hub stránky (16) + článkové stránky (65) mají dolní sekci „Příbuzné sekce" — cross-link cards.
- **Mechanismus**:
  - Hub stránky: statické cards v HTML
  - Článkové stránky: dynamicky generuje `src/article-related.js` z metadat (`linked_indicators`, `linked_prevention_themes`, `topics`)
- **Důsledek**: Při přidání nové top-level stránky **doplnit „Příbuzné sekce" sekci** do alespoň 3-5 souvisejících stránek + zvážit cross-link z dynamického generátoru pro články.

---

## 2026-05-25 — Nová strategie NIKEZ + explainer INDIKO

- **PR**: #406
- **Co**: V `data/strategies.json` nová entry `nikez_zdravotnictvi`; v `data/explainers.json` nová entry `indiko_portal`. Nový článek `clanek-data-leci-cesko-2026.html`.
- **Důsledek**:
  - Nově vznikající strategie patří do `data/strategies.json` s konzistentním `scope` (framework/program/action_plan/strategy/guideline — **NE `institutional`!**).
  - Při příští aktualizaci dashboardu o klinické indikátory (PUK, INDIKO) zachovat cross-link na tyto entries.

---

## 2026-05-?? — Daily routine cron (06:00 UTC)

- **Co**: GitHub Actions cron spouští `npm run ingest` + commituje `data/snapshot-YYYY-MM-DD.json` + `discovery/discovery-YYYY-MM-DD.md` + `discovery/routing-YYYY-MM-DD.md`.
- **Důsledek**:
  - `data/snapshot-*.json` a `discovery/*.md` jsou auto-generated. Nepatří do manuálních PR.
  - Pokud cron selže, signál je v `discovery/routing-YYYY-MM-DD.md` (selhání ingestu/transformu).

---

## Aktualizační pravidla pro tento log

1. Po každém merged PR s **strategickou** změnou (odstranění feature, nový plán, oprava chyby s implikací) přidej záznam.
2. Format: datum (YYYY-MM-DD) + PR # + Co/Proč/Důsledek.
3. Drobné PR (typo, formátovací oprava, single-article edit) **NEZAZNAMENÁVAT**.
4. Verze tohoto souboru = datum posledního záznamu nahoře.

**Účel**: nová Claude session přečte tento log a vyhne se 2 typům chyb:
- Re-implementovat odstraněnou feature („přidám persona switcher")
- Re-zavést opravenou chybu („v § 16b je 200 Kč limit")

## 2026-09-12 — Pohotovosti jako druhý výstup repa (samostatná doména)

**Rozhodnutí:** vyhledávání pohotovostí + 75 okresních stránek se vyvádí na vlastní doménu (výchozí
`kdejepohotovost.cz`, konfigurace `data/pohotovosti-site.json`) jako druhý build téhož repa
(`npm run build:pohotovosti-site` → `dist-pohotovosti/`, druhý Vercel projekt). Ne jako oddělený projekt —
data, engine i okresní builder zůstávají jedny. HSPA Monitor si nechává analýzu (dojezd, pokrytí, minimum vyhlášky).

**Proč:** uživatel pohotovostí je ve stresu a na mobilu; shell dashboardu (navigace, masthead, newsletter, popupy)
mu škodí. Servisní značka bez watchdog kontextu se dá nabídnout krajům, ZZS a NZIP k odkazování.

**Nevracet:** shell samostatného webu nesmí importovat `page-shared.js` (popupy, newsletter, sdílená data) —
v distu ho nahrazuje `src/pohotovosti-shell.js` se stejnými exporty (hlídá `tests/pohotovosti-site.test.js`).
Přesměrování 301 z HSPA Monitoru se zapne až samostatným PR po ověření, že doména odpovídá (PLAN-POHOTOVOSTI-DOMENA.md).

## 2026-10-06 — AI-first provoz: ústava, brána tříd A/B/C, kill switch, čtyři role

**Rozhodnutí:** projekt přechází na provoz řízený AI v oddělených rolích (autorka · editor ·
porada · ombudsman) pod odpovědností fyzické osoby Josefa Pavlovice. **Žádná právnická
osoba nevzniká.** Nadřazeným dokumentem je `GOVERNANCE.md`; mění se jen PR, který merguje
vydavatel osobně.

**Mechanismy:** `scripts/pr-gate.js` zařazuje PR mechanicky podle cest do třídy A (auto),
B (editor merguje po adversariální revizi), C (merguje jen vydavatel: ústava, prompty,
workflows, osoby, pohotovosti, nové stránky, závislosti, soukromí). `data/ai-provoz.json`
+ `scripts/ai-provoz.js` je kill switch, který čtou crony i rutiny jako první krok.
Incidenty S1/S2 jdou do `docs/incidents.md` do 24 h.

**Proč:** z posledních 123 commitů bylo 72 od Claude, 33 od bota a 18 od vydavatele — všechny
merge. Jediná denní lidská činnost bylo kliknutí na merge; zbytek lidské práce (priority,
vnější vztahy, rozhodnutí) byl nárazový a nedokumentovaný.

**Nevracet:** editor nikdy neopravuje obsah sám a nikdy nemerguje třídu C; autorka nikdy
nemerguje; nikdo nenastavuje `published: true` ručně; rozšíření pravomocí (B → A) jen
po 4 týdnech s ≤ 1 incidentem S2 a jen změnou ústavy + brány. Neznámá cesta v bráně
= třída C, ne B.

**Mimo repo (vydavatel):** workflows `pr-gate.yml` a `ai-provoz.yml` + kill-switch krok
v šesti cronech (sandbox session je odmítl zapsat), branch protection, Routines editor /
porada / ombudsman — checklist v `docs/ai-first-rollout.md`.

## 2026-12-14 — Zdravotnictví dnes: titulní stranu řadí události, ne váha titulku

**Co:** hlavní zprávu a číslované zprávy na `hlasy.html` vybírá `rozvrhTitulni` z událostí
(`src/hlasy-udalosti.js`): titulky různých zdrojů o téže věci jsou nahoře jednou a o pořadí
rozhoduje hlavně počet zdrojů. U každé zprávy je vidět, proč je nahoře. Funkce `nejdulezitejsi`
(výběr podle váhy) zanikla. Pole `vaha` v datech zůstává a řadí řeku titulků; homepage
(`src/home.js`) podle něj zatím vybírá telegraf.

**Proč:** 13. 12. 2026 byla hlavní zprávou výstava v Chebu a výpadek eReceptu s pěti zdroji
ležel v telegrafu. Váha počítala slova v jednom titulku; víc redakcí o téže věci neviděla.
Rozhodnutí vydavatele z 14. 12. 2026. Metodika: `docs/metodika-barometr.md` § 8.16.

**Nevracet:** výběr hlavní zprávy podle váhy jednoho titulku; shodu kmene „vlád“ bez omezení
na tvary slova vláda; počítání sdělení instituce jako důležitého, dokud o něm nepíše nikdo další.

**Otevřené:** zahraniční zprávy pravidla neodliší; premiér není v seznamu osob; případný výběr
hlavní zprávy editorem (jazykový model) je samostatné rozhodnutí vydavatele.


## 2026-12-21 — Explainery a kurz: revize proti primárním zdrojům, nedoložené vypuštěno

**Co:** 13 explainerů (`nv_307_2012`, `dostupnost_pravni_ramec`, `odpovednost_dostupnost`,
`specializovana_centra`, `pojistovny`, `deficit_zdravotniho_pojisteni`, `dohodovaci_rizeni`,
`cz_drg`, `lpod_lekovy_trh_2026`, `sukl`, `hta`, `profesni_komory`, `prevence_jako_politika`)
opraveno proti zákonům, vyhláškám a důvodovým zprávám; všech 8 modulů kurzu prošlo druhou,
nezávislou revizí. Citáty a čísla, která se nepodařilo doložit, jsou pryč (pokyn vydavatele
z 21. 12. 2026: „co nejsme schopni doložit, vypustit“). Opravené explainery mají
`verification_status: needs_verification` a `verified_at: 2026-12-21`. Článek
`clanek-reforma-primarni-pece-2027.html` má viditelnou opravu podílu praktických lékařů.

**Proč:** při psaní kurzu se ukázalo, že explainery odporují primárním zdrojům.

**Nevracet:**
- „§ 45a zákona 48/1997 Sb.“ a tvrzení, že pojišťovně za nedostupnost žádná pokuta nehrozí.
  Přestupek je v § 44 odst. 5 písm. e), pokuta do 10 mil. Kč v § 44 odst. 7 písm. c), projednává MZ (§ 44a).
- „reaudit center každé 4 roky“. Status centra se uděluje na 5 let (§ 112 odst. 3 zákona 372/2011 Sb.).
  Pozor: LawGPT má u zákona 372/2011 Sb. znění z roku 2022, kde pětiletá doba chybí.
- „novela LPOD 456/2025 Sb.“. Správně 456/2023 Sb.; 456/2025 Sb. je nařízení vlády o kratomu.
- zmocnění k NV 307/2012 Sb. v „§ 46 odst. 2“. Je v § 40 odst. 3 zákona 48/1997 Sb.
- podíl praktických lékařů „4–5 %, 25 mld. Kč“. Důvodová zpráva k ÚV 2027: 37,6 z 583,7 mld. Kč, tedy 6,4 %.
- vypuštěné citáty (NKÚ 18/30, Asociace krajů, výroční zprávy ČSK a AZZS, volby ČLK 2024, analýzy AIFP
  a KCE, výrok o kolapsu pojištění, −4 % / +10 % v dohodovacím řízení, podíl LPOD 5,4 % a cíl pod 4 %,
  počty center, 98 % pPCI) bez odkazu na konkrétní dokument.

**Otevřené:** `pohotovosti_2026` a ostatní explainery mimo těchto 13 revizí neprošly; drafty
`drafts/clanek-novela-leciva-lpod-2026.html` a `drafts/clanek-vzacna-onemocneni-strategie.html`
stojí na „456/2025 Sb.“; kauza `regulacni-poplatky-2008` v `kauzy.json` má nepřesné formulace.

## 2026-12-21 — Videa ke kurzu: styl „výklad“, hlas vydavatele, soubory ve Vercel Blob

**Co:** renderer animovaných příspěvků má třetí styl `vyklad` (`social/reels/lib/vyklad-scene.js`):
16:9, mluvený komentář, grafy a schémata místo postav, titulky podle časů slov z ElevenLabs.
Scénáře jsou v `social/reels/kurz/`, hotová videa a hlasové stopy v repu nejsou (stovky MB).
Videa leží ve Vercel Blob `hspa-kurz-videa`, adresy drží `data/kurz-videa.json` a `kurz.html`
je ukazuje pod lekcí s textovým přepisem. Nahrává `scripts/kurz-videa-upload.mjs` přes
`api/kurz-videa-token.js` (token na jeden soubor, klíč mimo repo). CSP dostalo `media-src`
a `img-src` pro `*.public.blob.vercel-storage.com`.

**Proč:** vydavatel chtěl ke kurzu krátká vysvětlující videa ke každé části lekce, s grafy
a ukázkami, odkud se čísla berou, a namluvená vlastním hlasem.

**Výjimka z pravidla o hlasech:** videa kurzu mluví klonovaným hlasem vydavatele („Josef own“,
`vydavatel` ve `voices.json`). Je to jeho vlastní hlas, požádal o něj 21. 12. 2026. Koncová karta
i přepis ho přiznávají. Pravidlo „nikdy klon hlasu cizí osoby“ platí dál beze změny.

**Nevracet:** hlas vydavatele na sociální sítě nebo do dialogů Kompíka a Florence; videa kurzu
do gitu; graf, který na jednu osu dává různé jednotky, roky nebo základy (patří do karet);
číslo ve videu, které není v doslovné citaci z `data/kurz.json` (hlídá validátor stylu).

**Otevřené:** resvg neuvolňuje paměť (≈ 9 MB na snímek 1920×1080), delší videa proto kreslí
podprocesy po 150 snímcích; preview nasazení větví `claude/**` je vypnuté, nahrávání do Blob
tedy jde až po merge do main.


## 2026-12-21 · Videa kurzu: všech osm modulů, opravy textu po revizi

- Text kurzu prošel revizí po modulech proti primárním zdrojům: 110 oprav (chybné paragrafy a data, nedoložená tvrzení vypuštěna, doplněné odkazy a roky, dvě kvízové položky). Dvě navržené opravy o pohotovosti jsme zamítli, vycházely ze znění zákona před novelou č. 290/2025 Sb.
- 112 videí (16:9, hlas vydavatele, ElevenLabs v4 s režijními tagy). Přechodový „švih“ mezi scénami byl odstraněn na pokyn vydavatele (zněl jako odfrknutí); nevracet.
- Videa citují věty kurzu doslova, proto se oprava textu a scénáře mění vždy v jednom PR.


## 2026-12-22 — Laboratoře kurzu: převzaté jádro z Tapíra, rozhraní ve stylu webu

**Co:** kurz má dvě laboratoře jako líně načítané ES moduly (`src/kurz-lab.js` exportuje
`labHtml(id)` a `wireLab(prvek, id)`). Laboratoř šíření počítá holý SEIR/SEIRV
(`src/kurz-lab-seir.js`), přeložený z `simulation-core` výukové aplikace vydavatele
(Nedovařený tapír); shodu s původním jádrem hlídá test nad uloženými výstupy
(`tests/fixtures/kurz-lab-tapir.json`). Laboratoř ohniska je Záhada z Oyster Bay přepsaná
do kroků vyšetřování ohniska tak, jak je jmenuje lekce. Data `data/kurz-laboratore.json`,
dočasný vstup `kurz-laborator.html?lab=<id>` (noindex, mimo navigaci a sitemapu).

**Proč:** vydavatel nechtěl hry jako odkaz mimo web. React, Tailwind, Recharts ani Supabase
se nepřenášejí, web zůstává bez frameworku a bez nových závislostí.

**Co se proti Tapírovi změnilo:** z případu zmizela smyšlená jména členů domácnosti, vymyšlené
novinové články s citáty a počty u starších domácností, které neseděly se Soperovou zprávou
z roku 1907 (původní hra uváděla 7, 11 a 9 nemocných tam, kde zpráva uvádí 1, 1 a 7 z 9).
Otázky stojí u dokumentu téhož kroku a další blok se ukáže až po rozhodnutí. Tabulka „kdo co
jedl“ a dny čtyř prostředních případů jsou označené jako cvičné, protože je prameny neuvádějí.

**Nevracet:** laboratoř jako podmínku certifikátu nebo zápis do postupu kurzu (vlastní klíč
`hspa-kurz-laboratore`); jména žijících osob a firem; hodnoty R0 jiných nemocí než spalniček
12 až 18 podle ECDC, dokud je nemá text lekce; větu, která by model vydávala za předpověď;
vlastní barvy v `src/kurz-lab.css` (jen tokeny).

**Otevřené:** modul `epidemiologie-nakazy` v této větvi v `data/kurz.json` ještě není, blok
„Laboratoř“ proto v lekcích zapojený není. Tři řádky do `src/kurz.js` jsou popsané v hlavičce
`src/kurz-lab.js`.


## 2026-12-23 · Pracovní skupiny MZ: nové zápisy z portálu a oprava odkazů

- Na pokyn vydavatele doplněno 10 nových skupin a 68 jednání z ppo.mzd.gov.cz (stav k 23. 12. 2026).
  Přístrojová komise (66) zůstává vynechaná.
- Po stěhování portálu v září 2026 staré adresy ppo.mzcr.cz končí na úvodní stránce. V datech jsou
  přepsané na nové podle shody názvu souboru. Kde soubor na portálu už není, zůstala stará adresa.
- Skupina 86 má na portálu cizí zápisy (lékový sbor, screening aorty, seznam výkonů, stravování,
  domácí péče). Do její analýzy se nepočítají, zápis o stravování patří skupině 205.
- Pravidlo o střetu zájmů má nově 12 ze 71 statutů. Článek „Střet zájmů v poradních orgánech“ uvádí
  stav z léta 2026 (5 z 57), text se neměnil.
- Složení dříve existujících skupin se neaktualizovalo (na portálu se změnilo u 25 z nich).
- `analyza-merge.js` nad celou složkou nespouštět: přepsal by ruční opravy ve starších souborech.

## 2026-12-27 · Krajská čísla bez zdroje se přepočítávají, neskrývají

- Na pokyn vydavatele se 40 krajských sad bez zdroje postupně přepočítá stejně jako prooperovanost
  (zadání, vstup, skript, druhý přepočet, protokol). První dávka: `ingest/vypocty/kraje-csu` (15 ukazatelů).
- Staré hodnoty byly odhady. **Nevracet**, ani když v některém kraji vypadají „rozumněji“.
- Preventovatelná úmrtnost za kraje spočítat nejde (ČSÚ dává jen zkrácený seznam příčin). Místo ní je
  `predcasna_umrtnost_75_kraje`. Příjmová chudoba je jen za regiony soudržnosti.
- Druhá dávka: `ingest/vypocty/kraje-uzis` (14 ukazatelů). Sada `screening_kolorektalni_ucast_2r` zrušena jako druhá verze téhož.
- Korelace na stránce Ochrana zdraví stojí už jen na sadách se zdrojem: 154 dvojic místo 187, PM2,5, kouření a obezita
  jsou vyřazené. Dřívější nejsilnější shoda (hepatitida A × MMR, −0,79) stála na hodnotách MMR bez zdroje, skutečná je −0,41.
  V článcích je oprava. Natočený kurz a reel citují původní čísla, text kurzu to vysvětluje.
- Dojezd záchranky: rok 2025 se **nezobrazuje** (chyba hlášení Zlínského kraje, 5 % místo 95 %). Nevracet 90,23 %,
  dokud ÚZIS data neopraví.
- Krajské mapy obezity, denního kouření a spotřeby alkoholu jsou na pokyn vydavatele **stažené**. Šetření EHIS 2025 (ČSÚ)
  ani NAUTA 2025 (SZÚ, 1 873 lidí) výsledky za kraje nezveřejňují. Nevracet bez zdroje, celostátní ukazatele zůstávají.
- Třetí dávka: `ingest/vypocty/kraje-ovzdusi-opioidy` (PM2,5 vážené obyvateli, hrazené opioidy). Opioidů bere nejméně Praha, stará mapa tvrdila opak.
- Mapa dárců orgánů zrušena: KST má dárce jen podle transplantačních center a odhady jeho údajům odporovaly. Článek o dárcovství opraven.
- Mapy polypragmazie, pracovníků dlouhodobé péče a výdajů na prevenci jsou na pokyn vydavatele stažené, z veřejných dat je spočítat nejde (důvody v zadání třetí dávky). Tím mají zdroj všechny krajské mapy.
- Celostátní ukazatele: první dávka `ingest/vypocty/ukazatele-uzis` (16 ukazatelů, celé řady). Karta nese pole `vypocet` s odkazem na skript.
- Druhá dávka `ingest/vypocty/ukazatele-leky-organy` (8 ukazatelů) našla chybu: spotřeba antidiabetik, antidepresiv a opioidů z dat SÚKL DIS-13 byla asi o 0,8 % vyšší. Vratky mají ve zdroji záporné znaménko, **neodečítat je, jen sčítat**. Články a karty jsou opravené.
- Třetí dávka `ingest/vypocty/ukazatele-ruzne` (19 ukazatelů). Předávkování drogami za rok 2022 opraveno z 8,0 na 9,0. Velmi předčasné porody a asistovaná reprodukce se nově počítají z otevřených dat ÚZIS, ne z ročenky a z přibližných bodů, **starší řady nevracet**.
- Čtvrtá dávka `ukazatele-dalsi` (19 ukazatelů z otevřených dat) a `ukazatele-opsane` (50 ukazatelů z publikací, každý rok s citátem, který ve zdroji hledá skript). Opraveno: kybernetické incidenty 2020 16 místo 17, konopí 2011 42,3 místo 43 %. **Hodnotu z publikace přidávej jen přes `ukazatele-opsane/vstup/opisy.json`.** Spotřeba antibiotik zůstává na roce 2023, rok 2024 má podle ECDC jiný sběr dat.
- Ruční opisy v datových souborech: `ingest/vypocty/strategie-opisy/over.py` hledá výchozí a cílové hodnoty strategií v jejich PDF, `ingest/vypocty/citace/over.py` hledá doslovné citace v datech pojišťoven na uvedených adresách. **Shrnutí vlastními slovy nese `"doslova": false` a web ho ukazuje bez uvozovek**, do uvozovek jen doslovný text.
- Citace a odkazy: `ingest/vypocty/citace/over.py` pokrývá i příspěvky, bilance fondů prevence a kalkulačku péče (přes tisíc citací), co skript nepřečte, je v `rucne.json` i s textem citace. `odkazy.py` hlídá odkazy na zdroje; mrtvý je jen 404 a 410, zbytek může blokovat prostředí. `doi.py` ověřuje, že DOI v článcích a kartách existují a vedou na studii, o které text mluví (590 DOI, žádné vymyšlené, jedno vedlo na jinou studii).
- **Věky a intervaly v `data/personal-checks.json` jsou podle platných předpisů, nevracet:** kolorektální screening 45–74 let (od 2026), plicní 50–79 let (od 1. 1. 2027), zubní prohlídka dospělých 1× ročně (vyhláška 70/2012 Sb. § 6 odst. 2), HPV test v 35, 45 a 55 letech.
- **28. 12. 2026, rozhodnutí vydavatele:** `nadeje_doziti_vzdelani_gap_muzi` přešel z knihy z roku 2018 (asi 13 let, věk 25) na ČSÚ 2025 (13,8 roku, při narození); hodnoty se nesrovnávají v čase. Článek o preventivních prohlídkách má titulek „Čtyři z deseti dospělých na preventivní prohlídku nechodí“ podle dat za rok 2025 (57,5 %).
