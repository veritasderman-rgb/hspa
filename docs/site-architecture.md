# HSPA Monitor — Site Architecture

Mapa kompletního webu `05_M1_Starter/`: sitemap, per-page popis, JS moduly,
CSS namespace průvodce. Pro každou stránku: účel · uživatel · data · moduly · CSS.

## Sitemap

```
zdrave-cesko.cz/
├── /                       index.html              (Homepage)
├── /clanky                 clanky.html             (Hub článků)
├── /clanek-{slug}          clanek-*.html × 65      (Long-form články)
├── /hspa-prehled           hspa-prehled.html       (HSPA rámec přehled)
├── /tematicke-linie        tematicke-linie.html    (8 tematických linií)
├── /kraje                  kraje.html              (Krajský dashboard)
├── /ochrana-zdravi         ochrana-zdravi.html     (Ochrana veřejného zdraví: respirační sezóna, infekce, koupací vody, hluk, práce, voda)
├── /dohodovaci-rizeni      dohodovaci-rizeni.html  (Datová podpora dohod. řízení — 44 sad)
├── /pojistenci             pojistenci.html         (OIS 11-47 — atlas, dětská stránka výše)
├── /prevence               prevence.html           (Vakcinace + screeningy)
├── /pohotovosti            pohotovosti.html        (Nejbližší pohotovost — hledání podle obce/polohy, otevřeno teď)
├── /strategie              strategie.html          (Národní strategie)
├── /legislativa            legislativa.html        (Legislativní radar — VeKLEP)
├── /pracovni-skupiny       pracovni-skupiny.html   (Pracovní skupiny MZ — síť PPO)
├── /pracovni-skupina?id=…  pracovni-skupina.html   (detail jedné skupiny)
├── /pracovni-osoba?id=…    pracovni-osoba.html     (profil osoby: členství, externí odkazy)
├── /pracovni-osoby         pracovni-osoby.html     (Kdo je kdo: adresář osob + dvojrole)
├── /pracovni-ukoly         pracovni-ukoly.html     (dashboard úkolů z jednání: hledání, termíny, časová osa)
├── /barometr               barometr.html           (Barometr politických prohlášení)
├── /hlasy                  hlasy.html              (Zdravotnictví dnes: přehled debat + Hlasy ze zdravotnictví)
├── /hlasy-tema             hlasy-tema.html         (Sledované téma: ?tag=<id> = titulky, texty s daty a vystoupení k jednomu tagu na časové ose, ?osoba=<id> = totéž pro osobu, bez parametru rejstřík tagů, ?pohled=kdo-o-cem = členové výboru × témata; RSS každého tagu na /api/hlasy-feed, odběr tagu e-mailem přes /api/hlasy-odber)
├── /hlasy-tyden            hlasy-tyden.html        (Týden v číslech: generovaná statická stránka s počty za sedm dní, zdroj faktů pátečního videa; scripts/build-hlasy-tyden.js → data/hlasy-tyden.json)
├── /hlasy-snemovna         hlasy-snemovna.html     (Ze Sněmovny: rejstřík bodů pořadu, ?bod=<klíč> = všechna vystoupení členů výboru k jednomu bodu)
├── /glosar                 glosar.html             (110 termínů)
├── /o-projektu             o-projektu.html         (O projektu)
├── /jak-funguje            jak-funguje.html        (Jak zdravotnictví funguje)
├── /newsletter             newsletter.html         (Newsletter: teaser, přihlášení, archiv čísel)
├── /redakce                redakce.html            (Redakční fronta)
├── /indicator?id={id}      indicator.html          (Detail indikátoru)
└── /404                    404.html
```

## Stránky — per-page přehled

### `index.html` — Homepage

| | |
|---|---|
| **Účel** | Single-page entry. Hero score (CZ vs OECD), hub matrix odkazů, 6 dimenzí kvality, finance donut, podcast, denní ticker novinek. |
| **Cílový uživatel** | Veřejnost — první návštěva. Rychlý přehled stavu systému. |
| **Fetchuje** | `data/indicators.json`, `data/dimensions.json`, `data/strategies.json`, `data/explainers.json`, `data/articles.json` |
| **JS moduly** | `src/app.js` (vstup) → `page-shared`, `analytics`, `article-visuals`, `site-stats` |
| **CSS namespace** | `.hub-*` (hub matrix), `.dim-*` / `.dimnav-*` (dimenze), `.finance-*` (donut), `.podcast-*`, `.av-counter*` (animace), `.masthead-*`, `.score-*`, `.hero-*` |

### `clanky.html` — Hub článků

| | |
|---|---|
| **Účel** | Seznam všech publikovaných článků s filtry (topics, area). Statistiky (počet vydaných, plánovaných, indikátorů, témat). |
| **Cílový uživatel** | Čtenář, který hledá konkrétní téma napříč články. |
| **Fetchuje** | `data/articles.json`, `data/indicators.json` (přes `page-shared`) |
| **JS moduly** | `src/clanky.js` → `page-shared`, `article-visuals`, `article-toc`, `glossary-inline` |
| **CSS namespace** | `.hub-*`, `.topic-chip`, `.article-list-*`, `.articles-hero-*`, `.upcoming-*` |

### `clanek-*.html` × 65 — Long-form články

| | |
|---|---|
| **Účel** | Jeden HTML soubor = jeden článek. Long-form journalism: 800–3000 slov, vizualizace, citace zdrojů. |
| **Cílový uživatel** | Čtenář, který se chce ponořit do konkrétního tématu. |
| **Fetchuje** | (přímo nic; AV komponenty čtou z DOM) |
| **JS moduly** | Stejný `src/clanky.js` jako hub — auto-bootstrap `enhanceArticleVisuals()`, `enhanceArticleToc()`, `enhanceInlineGlossary()` |
| **CSS namespace** | `.article-*` (layout: page, body, lead, callout, sources, toc), `.av-*` (designsystem komponenty — viz `visual-components.md`) |

### `hspa-prehled.html` — HSPA rámec

| | |
|---|---|
| **Účel** | Vizualizace 4 oblastí × 12 domén × 71 (z 122) indikátorů. Zobrazuje gap — co dashboard zatím nemá. |
| **Cílový uživatel** | Odborník / tvůrce politik — chce vidět celý rámec a co chybí. |
| **Fetchuje** | `data/indicators.json`, `data/dimensions.json` |
| **JS moduly** | `src/hspa-prehled.js` → `page-shared` |
| **CSS namespace** | `.hspa-*` (matrix, domain, subdomain), `.dim-*`, `.gap-*` |

### `tematicke-linie.html` — Tematické linie

| | |
|---|---|
| **Účel** | 8 tematických linií (mentální zdraví, prevence, senioři, equity, dlouhodobá péče, finance, eHealth, kvalita). Každá agreguje články + indikátory. |
| **Cílový uživatel** | Čtenář, který přemýšlí "co se děje v oblasti X", ne podle administrativní struktury HSPA. |
| **Fetchuje** | `data/themes.json`, `data/indicators.json`, `data/strategies.json`, `data/explainers.json`, `data/articles.json` |
| **JS moduly** | `src/themes.js` → `page-shared` |
| **CSS namespace** | `.theme-*` (linie, hero, list), `.topic-*` |

### `kraje.html` — Krajský dashboard

| | |
|---|---|
| **Účel** | Interaktivní mapa krajů (SVG) + krajský dashboard. Klikání na kraj → tabulka indikátorů pro region. |
| **Cílový uživatel** | Regionální politik, zájemce o regionální disparity. |
| **Fetchuje** | `data/regions.json`, `data/indicators.json`, `data/cz-regions.geojson` |
| **JS moduly** | `src/kraje.js` (vstup) + `src/cz-map.js` (mapa) → `page-shared` |
| **CSS namespace** | `.kraje-*`, `.regions-*`, `.cz-map-*` |

### `ochrana-zdravi.html` — Ochrana veřejného zdraví

| | |
|---|---|
| **Účel** | Co hlídají hygienici a co z toho stát zveřejňuje. Nahoře okénko „Co se děje“ s posledním číslem Týdenního monitoringu zdravotních hrozeb MZd (hlavní téma, témata, odkazy na přepis, PDF a web MZd, poděkování, archiv starších čísel). Dál respirační sezóna (ARI/ILI), infekce podle diagnóz, koupací vody, hluk, nemoci z povolání a práce, pitná voda a čistírny, srovnání krajů, souvislosti (Spearman, permutační p, Benjamini–Hochberg q), co stát má, ale nezveřejňuje. Všechna čísla se vykreslují za běhu z JSON, statický text je bez čísel. |
| **Cílový uživatel** | Novinář, analytik, zájemce o veřejné zdraví a hygienickou službu. |
| **Fetchuje** | `data/zpravy-mzd.json` (okénko „Co se děje“, generuje `scripts/build-zpravy-mzd.js`), `data/ochrana-zdravi.json` (generuje `ingest/build_ochrana_zdravi.js`), `data/indicators.json` (názvy), `data/regions.json` (líně, jen bodový graf souvislostí) |
| **JS moduly** | `src/ochrana-zdravi.js` → `page-shared`, `analytics` (čisté funkce exportované pro testy; SVG grafy kreslené ručně, šířka podle kontejneru přes ResizeObserver) |
| **CSS namespace** | `.oz-*` (soubor `src/ochrana-zdravi.css`, vedle `styles.min.css`) |

### `zprava-mzd-<slug>.html` — přepis Týdenního monitoringu zdravotních hrozeb MZd

| | |
|---|---|
| **Účel** | Statický přepis jednoho čísla bulletinu Operačního centra pro mimořádné události ve veřejném zdraví MZd: hlavička s obdobím a datem vydání, odkazy na originál PDF a číslo na mzd.gov.cz, poděkování MZd, citace, témata, odkazy na naše články o čísle, přepis po stranách originálu (každá strana odkazuje na `PDF#page=N`), navigace na předchozí a další číslo. |
| **Generuje** | `scripts/build-zpravy-mzd.js` z `data/zpravy-mzd/<slug>.json` (fetcher `ingest/fetchers/mzd_monitoring.js`, workflow `zpravy-mzd.yml`, každý pátek) |
| **JS moduly** | `src/zprava-mzd.js` → `page-shared`, `analytics` (jen navigace a patička; obsah je v HTML) |
| **CSS namespace** | `.oz-zp-*`, `.oz-cd-*` (v `src/ochrana-zdravi.css`) |

### `dohodovaci-rizeni.html` — Datová podpora dohodovacího řízení

| | |
|---|---|
| **Účel** | Rozcestník 44 datových sad NZIP „Datová podpora dohodovacího řízení" (8 dimenzí + doplňkové registry). Bez parametru landing v editorial stylu homepage; `?id={sada}` detail jedné sady; `?view=analyza` strategická analýza (SWOT, predikce, animovaná velká čísla, koláč, časová osa). Sady NEJSOU klasické HSPA indikátory — jde o provozní/ekonomická data úhradové vyhlášky. |
| **Cílový uživatel** | Účastník dohodovacího řízení, analytik, novinář pokrývající úhrady. |
| **Fetchuje** | `data/dohodovaci-rizeni.json` |
| **JS moduly** | `src/dohodovaci-rizeni.js` → `page-shared`, `analytics` |
| **CSS namespace** | `.dr-*` (hero, dims-grid, dim-tile, card, detail, intl-table) |
| **Data** | Generováno `ingest/build-dohodovaci-rizeni.js` — slučuje katalog `ingest/mapping/nzip_dohodovaci_rizeni_catalog.json`, datové extrakty `ingest/nzip-extracts/*.json` (transform z XLSX) a redakční overlay `ingest/dohodovaci-rizeni-content.json`. Pipeline: `npm run data:dohodovaci-rizeni` (fetch → transform → build). Stav: kompletní — 43 sad `ready` napříč všemi dimenzemi (1, 2, 3, 5, 6, 7, 8 + doplňkové registry), 1 `external` (OIS 11-47 → atlas pojištěnců), 0 `stub`; dimenze 4 (Seznam výkonů) bez datových souhrnů. Typy vizualizace: line chart, věková pyramida, tabulka období, žebříčkový graf (ranked bars). |

### `pojistenci.html` — OIS 11-47 (struktura pojištěnců)

| | |
|---|---|
| **Účis** | Animovaný atlas struktury populace 2010–2025: zdravotní pojišťovny × kraj × okres. |
| **Cílový uživatel** | Datový novinář, regulator, pojišťovna. |
| **Fetchuje** | `data/pojistenci-d5-{kraj,zp,okres}.json`, `data/cz-regions.geojson` |
| **JS moduly** | `src/pojistenci.js` → `page-shared` |
| **CSS namespace** | `.pojistenci-*` (atlas, controls, story, tile) |

### `pojistovny.html` + `pojistovny-*.html` — Srovnávač zdravotních pojišťoven (od 21. 11. 2026 znovu pod heslem, mimo navigaci a sitemapu, noindex)

Od balíčku P1.6 (`PLAN-SROVNAVAC-POJISTOVEN.md` § 2.8) a analytického rozšíření (`PLAN-SROVNAVAC-ANALYTIK.md` § 2, stav v § 8) má srovnávač **přehled, osm podstránek a profil jedné pojišťovny** (`pojistovna.html?zp=<kód>`, bez parametru rozcestník). Od 16. 11. 2026 byly stránky krátce veřejné; **od 21. 11. 2026 jsou znovu pod heslem** (`middleware.js`, proměnná `POJISTOVNY_HESLO` ve Vercelu; rozhodnutí vydavatele), mají `robots: noindex`, nejsou v `STATIC_PAGES` (`scripts/generate-sitemap.js`) ani v hlavní navigaci. Matcher middlewaru `/data/pojistovny-:path*` kryje jen ploché soubory: datové soubory srovnávače proto **nesmí ležet v podsložkách** (Vercel vrací 502 ROUTER_CANNOT_MATCH), hlídá `tests/data-flat-pojistovny.test.js`.

| Stránka | Obsah | Kontejnery | Script tagy |
|---|---|---|---|
| `pojistovny.html` (přehled, general view) | hero + 3 KPI, výběr „Moje pojišťovna“, karta vybrané ZP (bez výběru 7 malých karet = tlačítka výběru), mřížka 2 × 2 grafů (na mobilu pod sebou): tržní podíl, relativní saldo přerozdělení, náklady na pojištěnce (vykázáno → přepočteno), rezervy 2026 se zónou 3–4 %; semafor jako jeden řádek „zatím nehodnoceno“; rozcestník s kartami podstránek (pro pojištěnce, pro redakci a data), „O projektu“ | `#zpHeroStats`, `#zpMojeZp`, `#zpOvKarta`, `#zpPrehled` > `#zpOvGrafy`, `#zpOvSemafor`, `#zpOvTemata`, `#zpOvTemataRedakce` | `pojistovny.js`, `pojistovny-prehled.js` |
| `pojistovny-kmen.html` | modul 3 (záložka Kmen a hospodaření): KPI, tržní podíl, karty ZP (řádek státních pojištěnců), kraje, index 2010 = 100, změna 2015 → 2025, **kmen měsíc po měsíci (1/2022–10/2026, index 1/2022 = 100, přepínač „všech 7 / bez VZP“, tabulka změn k 1. 1. a 1. 7.)**, věk 65+, VZ 2025 (věta), poznámky. Hospodaření 2024 a rezervy 2026 jsou na Peníze, klientský servis na Aplikace a servis, síť odborností na Instituce | `#zpCards`, `#zpKraje`, `#zpKmenMesicni`, `#zpKmenPrestupy`, `#zpChart65`, `#zpChartTrend`, `#zpChartShare`, `#zpChartGrowth`, `#zpChartNzs`, `#zpNotes`, `#zpChybi` | `pojistovny.js`, `pojistovny-kraje.js`, `pojistovny-kmen-mesicni.js` |
| `pojistovny-penize.html` (záložka Peníze, nová stránka) | přerozdělení: relativní saldo po ZP (diverging `rankedBars`, rok z dat), výběr vs. po přerozdělení (`segmentedBar`), měsíční výběr (`indexedLines`, přepínač bez VZP); řady hospodaření MZ 2015–2024 (ukazatel a rok), státní pojištěnci, fond prevence a provoz s limitem, náklady podle segmentů; tabulka Hospodaření 2024 a rezervy 2026 (přesun z Kmene); explainer `prerozdeleni_pojistneho` | `#zpPenizeHead`, `#zpPrerozdeleni`, `#zpChartProvoz`, `#zpChartYoy`, `#zpChartZust`, `#zpRady`, `#zpStatni`, `#zpFondProvoz`, `#zpSegmenty`, `#zpTableFin` | `pojistovny.js` (renderer `pojistovny-penize.js`) |
| `pojistovny-prevence.html` | modul 2: nabídka 7 × 9, onko, duševní zdraví, struktura fondu prevence, doložené výsledky, odpovědi z VZ | `#zpPrevMatrix`, `#zpFpStruktura`, `#zpOdpovediMatrix`, … | `pojistovny.js` |
| `pojistovny-aplikace.html` (záložka „Aplikace a servis“, dřív „Aplikace“) | modul 1: funkce × 7 ZP (místo n/10), kritéria přívětivosti, rozpory; **klientský servis** (přesun z Kmene), **stížnosti na dostupnost**, **§ 16a** a **otevřená data 7 ZP** (přesun z Indikátorů) | `#zpAppMatrix`, `#zpAppKriteria`, `#zpAppFunkce`, `#zpTablePrev`, `#zpStiznosti`, `#zpOpendata` | `pojistovny.js` |
| `pojistovny-aplikace-dotaznik.html` | samostatná stránka veřejného dotazníku `aplikace-ukoly` (osm úkolů v aplikaci pojišťovny, známky 1–5); není záložka shellu, v navigaci patří pod „Aplikace a servis“; starý odkaz `pojistovny-gramotnost.html?dotaznik=aplikace-ukoly` sem přesměruje | `#zpShell`, `#zpDotaznik` (`data-sada="aplikace-ukoly"`) | `src/pojistovny.js` (formulář `src/zp-dotaznik.js`, sada z `data/pojistovny-otazky.json`) |
| `pojistovny-gramotnost.html` | modul 4: rizikové skupiny, návrh dotazníků 1–7 (znění všech sad v pořadí fází, `otazkySadyHtml`), dotazník (adresné odkazy `?dotaznik=…&token=…`), agregáty | `#zpRizikove`, `#zpDotaznik`, `#zpDotaznikAgregace`, … | `pojistovny.js` |
| `pojistovny-metodika.html` | modul 5 + 6: semafor, návrh dotazníků s vyhodnocovací metodikou (hned pod semaforem, `data-rezim="metodika"`), žádosti, ověření VZ, pravidla férovosti, plán, příbuzné sekce | `#zpSemafor`, `#zpOtazky`, `#zpZadosti`, `#zpVerifikace` | `pojistovny.js`, `pojistovny-semafor.js`, `pojistovny-zadosti.js`, `pojistovny-verifikace.js` |
| `pojistovny-indikatory.html` | modul 7: inventář indikátorů a datových zdrojů o pojišťovnách (kdo je u koho pojištěn, indikátory kontraktu obohacené za běhu z `indicators.json`, datové sady s rozměrem ZP, navržené `zp_*` ukazatele, mezery). Stížnosti a open data přesunuty na Aplikace a servis | `#zpIndKdo`, `#zpIndKontrakt`, `#zpIndAuto`, `#zpIndDatasety`, `#zpIndNavrhy` | `pojistovny.js`, `pojistovny-indikatory.js` |
| `pojistovny-instituce.html` (záložka Instituce, nová stránka) | zákon a orgány **bez jmen** (tabulka 7 ZP: zákon · vznik · správní rada · dozorčí rada · zaměstnanci · limit provozu), aparát, smluvní programy pro poskytovatele (`dotMatrix` ZP × kritérium, seznam programů vybrané ZP), co ZP publikují o dostupnosti a § 16 (`coverageMatrix`), síť odborností (přesun prototypu z Kmene, kotva `#sit-odbornosti`) | `#zpInstHead`, `#zpInstAparat`, `#zpInstOrgany`, `#zpInstProgramy`, `#zpInstDostupnost`, `#zpSit` | `pojistovny-sit.js`, `pojistovny.js` (renderer `pojistovny-instituce.js`) |
| `pojistovny-zpravy-siti.html` (záložka Zprávy o síti, nová stránka) | zprávy o síti podle § 52a zák. 48/1997 Sb. v jednom tvaru: kdo ji zveřejnil (7 ZP), inventář zákonných náležitostí (`coverageMatrix`, neutrální tón, poznámky po pojišťovnách), podíl území se zájmem o smlouvu (`rankedBars` + `heatmap` obor × ZP), okresy, na kterých se pojišťovny shodují, síť po oborech (přepínač pracoviště / úvazky), území po území pro vybraný obor, meziroční změny. Modul `src/pojistovny-zpravy-siti.js`, data `data/pojistovny-zpravy-siti.json`. |
| `pojistovny-prispevky.html` (záložka Příspěvky, nová stránka) | „Na co máte u pojišťovny nárok“: výběr pojišťovny (Moje pojišťovna), domácnost (pohlaví, věk, situace; předvolené pohledy, stav v URL `?d=M42,M5,Z9,M14&tema=…`), témata; součet nejvyšších možných částek po členech a tématech, tabulka příspěvků (částka · kdo z domácnosti · podmínky · odkaz na web ZP), příspěvky při splnění situace, společné stropy a obecné podmínky, souhrn téže domácnosti u 7 ZP v pořadí kódu (bez řazení). Data `data/pojistovny-prispevky.json`, moduly `src/pojistovny-prispevky.js` + `src/prispevky-engine.js` |
| `pojistovna.html?zp=<kód>` (profil jedné pojišťovny, nová stránka) | hlavička ZP, KPI (kmen, podíl, 65+, státní, náklady, saldo, provoz, rezerva), mini-grafy řad 2015–2024 proti ČR, segmenty, prevence, aplikace, servis a stížnosti, orgány, odkazy „Celé téma →“. Bez `zp` nebo s kódem mimo sedm ZP = rozcestník | `#zpProfilHead`, `#zpProfil`, `#zpMojeZp` | `pojistovny.js` (renderer `pojistovna.js`) |

Nástroje (A4, 3. 11. 2026): přepínač roku/ukazatele/segmentu `figureSwitch` (`zp-viz.js`, událost `zp:switch`, stav v URL) a druhý výběr „Porovnat s“ (`hspa-porovnat-zp`, `zp-interact.js`: obrys marků, karta se třemi sloupci na přehledu, profil `?porovnat=`). Hotový je i export CSV (A4.1: `tableToCsv` v `zp-viz.js`, tlačítko u tabulkových dvojčat) a odkazy na JSON v patičce „Zdroje“. Stav balíčků: `PLAN-SROVNAVAC-ANALYTIK.md` § 8.

| | |
|---|---|
| **Účel** | Srovnání sedmi zdravotních pojišťoven podle metodiky `docs/metodika-srovnavac-pojistoven.md`. Plán: `PLAN-SROVNAVAC-POJISTOVEN.md`. |
| **Shell** | `src/pojistovny-shell.js` — `renderZpShell()` vykreslí do `#zpShell` (první prvek `<main>`, `data-aktivni="<tema>"`) pásek pracovní verze, kicker a **záložky témat ve dvou skupinách** (`ZP_SKUPINY`: „Pro pojištěnce“ = Přehled, Kmen a hospodaření, Peníze, Prevence, Aplikace a servis, Zdravotní gramotnost, Instituce (profil `pojistovna.html` mimo záložky, odkazy „Celé téma →“); „Pro redakci a data“ vpravo, světlejší = Metodika a semafor, Indikátory a data; `aria-current="page"`), do `#zpZdroje` sbalené zdroje z `pojistovny.json`; volá i `renderModuleNav('pojistovny')`, masthead a footer. Staré odkazy `pojistovny.html#modul-…` a `?dotaznik=` přesměruje `legacyRedirect()` na podstránky. |
| **Orchestrace** | `src/pojistovny.js` běží na všech šesti stránkách a podle přítomných kontejnerů rozhodne, která data načte (`POTREBA`) a které renderery zavolá; `loadJson` v `pojistovny-shared.js` drží jeden slib na URL (shell, orchestrátor i semafor sdílejí jeden fetch `pojistovny.json`). Každý renderer bez kontejneru nic nevykreslí. |
| **Fetchuje** | `data/pojistovny.json` (vždy), `pojistovny-aplikace.json` / `-prevence.json` / `-otazky.json` / `-dotaznik-agregaty.json` jen na stránkách, které je zobrazují; `pojistenci-d5-zp.json` a `pojistovny-sit.json` líně (kmen); `pojistovny-kmen-mesicni.json` jen na stránce kmen (`POTREBA.kmenMesicni`); `zadosti-106.json`, `pojistovny-verifikace.json` (metodika); `pojistovny-prerozdeleni.json` (rozcestník, Peníze), `pojistovny-hospodareni-rady.json` a `pojistovny-segmenty.json` (Peníze, karty Kmene, Instituce), `pojistovny-instituce.json`, `pojistovny-smluvni-programy.json`, `pojistovny-dostupnost.json` (Instituce a profil) — přesně podle kontejnerů v `POTREBA` (`src/pojistovny.js`) |
| **JS moduly** | `pojistovny.js` (orchestrace, hero, modul 3) · **`pojistovny-shell.js`** · **`pojistovny-prehled.js`** (přehled: karta ZP, mřížka grafů, semafor-řádek, rozcestník) · **`pojistovny-stari.js`** (stáří dat: věta „Data: …“ pod nadpisem + sbalený blok nad `#zpZdroje`, jeden registr řádků, varování při míchání roků; volá ji init v `pojistovny.js`) · `pojistovny-prevence.js` (moduly 1, 2, 4) · **`pojistovny-penize.js`** (Peníze: přerozdělení, řady MZ, státní pojištěnci, segmenty, fond prevence a provoz; `buildSaldoChart` používá i přehled) · **`pojistovny-instituce.js`** (orgány, aparát, smluvní programy, dostupnost; `organyKarta`, `programyKarta`, `dostupnostKarta` pro profil) · **`pojistovna.js`** (profil `?zp=`, `renderProfil`, `zpZUrl`) · `zp-viz.js` též `tableToCsv` (export CSV, A4.1) · `zp-viz.js` (primitivy) · `zp-interact.js` („Moje pojišťovna“ přes `localStorage` `hspa-moje-zp` — výběr drží i mezi podstránkami, tooltip) · `zp-palette.js` · `zp-dotaznik.js` · `pojistovny-kraje.js` (`#zpKraje`) · **`pojistovny-kmen-mesicni.js`** (`#zpKmenMesicni` graf `indexedLines` s měsíční osou, `#zpKmenPrestupy` tabulka změn k 1. 1. a 1. 7.; věta o odvozených počtech) · **`pojistovny-sit.js`** (`#zpSit`: heatmapa 7 ZP × 7 odborností, kvartily, tabulka kraj × ZP; prototyp, povinné věty o metodě nad grafem; druhý pohled „Podle seznamu pojišťovny“ z bloku `seznamy_pojistoven`: číslo ze seznamu VZP ČR a ČPZP v tooltipu, sloupce „seznam ZP“ a řádek ČR celkem v krajské tabulce, tabulka ZP × odbornost „seznam / odhad“, VoZP bez odborností, ostatní „bez seznamu“; bez řazení a barev) · `pojistovny-semafor.js` (`#zpSemafor`) · `pojistovny-zadosti.js` (`#zpZadosti`) · `pojistovny-verifikace.js` (`#zpVerifikace`) |
| **CSS namespace** | `.zpc-*` (stránky, shell `.zpc-shell`/`.zpc-tabs`, přehled `.zpc-overview-grid`/`.zpc-ov-*`/`.zpc-tema-*`, síť `.zpc-sit-*`) · `.zpv-*` (primitivy) · `.zpi-*` (interakce) · `.zpd-*` (dotazníky) · `.zpk-*` (kraje) · `.zps-*` (semafor) · `.zpz-*` (žádosti) |

### `prevence.html` — Prevence

| | |
|---|---|
| **Účel** | "Co s tím můžu dělat já" — vakcinace, screeningy, životní styl. Kombinuje data + akční doporučení. |
| **Cílový uživatel** | Občan, který chce vědět co dělat. |
| **Fetchuje** | `data/prevention.json`, `data/indicators.json`, `data/strategies.json`, `data/articles.json` |
| **JS moduly** | `src/prevence.js` → `page-shared` |
| **CSS namespace** | `.prevention-*`, `.action-*` (action-day-tag, action-card), `.vakc-*`, `.cml-*` |

### `pohotovosti.html` — Nejbližší pohotovost

| | |
|---|---|
| **Účel** | Servisní stránka pro jednu otázku: „kde je nejbližší pohotovost, která má teď otevřeno?“ Jediné celostátní vyhledávání napříč lékařskou, dětskou, zubní a lékárenskou pohotovostí. |
| **Cílový uživatel** | Člověk v nouzi, typicky na mobilu, večer nebo o víkendu. Sekundárně novinář a analytik (systémový kontext dole). |
| **Fetchuje** | `data/pohotovosti.json` (včetně krajských online pohotovostí); líně `data/obce-gps.json` (až uživatel začne psát), `data/pohotovosti-akutni.json` (filtr nemocničních ambulancí, nebo automaticky v ordinační době) a `data/cz-regions.geojson` (mapa + určení kraje) |
| **JS moduly** | `src/pohotovosti.js` (render) → `src/pohotovosti-engine.js` (jádro bez DOM) → `page-shared` |
| **CSS namespace** | `.poh-*` (triage, finder, chip, card, badge, rot, stat, table, before, online, quote) |
| **Vstup z webu** | Pás `.home-urgent` na `index.html` hned za hero (samostatně, ne jako karta v rozcestníku „kdo jste“ — kdo v devět večer hledá pohotovost pro dítě, si personu nevybírá), odkaz v kartě „Pacient & laik“, nav pod „Co s tím můžu dělat já“, `related-tools`. |

**Co dělá jinak než ostatní stránky**

- **Triáž nad vším ostatním.** První blok stránky posílá na 155 při ohrožení
  života. Pohotovost není náhrada záchranky a stránka to říká dřív, než
  cokoli nabídne.
- **Odpověď se mění podle hodiny.** Pohotovost ze zákona slouží až PO
  ordinačních hodinách, takže v pracovní den dopoledne nemá otevřeno skoro
  nic. Blok „Co dělat teď“ (`careAdvice()` v enginu) v takové chvíli
  nenabízí vzdálenou nepřetržitou pohotovost, ale lékaře, u kterého je člověk
  registrovaný, **otevřenou denní úrazovou ambulanci nemocnice** (kategorie
  `ambulance_denni`, ručně ověřená provozní doba), krajskou online pohotovost
  a nejbližší doložené neobjednané pracoviště (urgentní příjem, nebo to, které
  samo provozuje pohotovost). Zavřená denní ambulance se nenabízí vůbec —
  „otevře zítra v sedm“ je v deset dopoledne jen další adresa, kam nejít.
  Bez polohy nenabízí konkrétní místo vůbec — bez ní nelze říct „nejbližší“.
  Bez toho stránka
  posílala uživatele z Mariánských Lázní do Prahy, 115 km daleko, zatímco
  nemocnice s chirurgickou ambulancí stála 470 metrů od něj a její vlastní
  LPS otevírala v 15:30.
- **Rozlišuje „zavřeno“ a „nevíme“.** Chybějící ordinační doba se zobrazí jako
  „provozní doba neuvedena“, nikdy jako „zavřeno“. Filtr „jen otevřené“ taková
  místa proto nechává ve výpisu.
- **Náhradní výpis.** Když v okolí nemá otevřeno skoro nic (typicky dopoledne),
  ukáže se pod výsledky blok nejbližších zavřených i s časem, kdy otevřou.
  Prázdný výpis by uživateli neodpověděl na to, proč přišel.
- **Poloha se nikam neposílá.** Geokódování obce běží v prohlížeči nad
  `obce-gps.json`; souřadnice z `navigator.geolocation` neopustí zařízení.
  Pozor na `vercel.json`: globální `Permissions-Policy` geolokaci vypíná, takže
  `/pohotovosti` má vlastní pravidlo s `geolocation=(self)` a catch-all ji
  vyjímá. Vercel bere hlavičky z prvního odpovídajícího pravidla, proto jsou
  v něm ostatní bezpečnostní hlavičky zopakované. Do `vercel.json` se to
  vysvětlit nedá — schéma Vercelu odmítá i pomocné klíče jako `_comment`,
  takže odůvodnění i hlídací test žijí v `tests/pohotovosti-data.test.js`.
- **Přesnost polohy je viditelná.** `geo_source: 'obec'` znamená střed obce,
  ne budovu — u takového výsledku to stránka napíše.
- **Porovnání se zákonem.** Zveřejněná ordinační doba se porovnává s minimem
  podle vyhlášky č. 380/2025 Sb.; nesplnění je vždy doložené rozpisem kontrol.
  U kategorie `ambulance_denni` se neposuzuje — vyhláška se na běžnou
  nemocniční ambulanci nevztahuje.
- **Denní ambulance nesou doklad.** Provozní dobu nemocničních ambulancí nevede
  žádný registr, takže u každé je vidět doslovný citát ze zdrojové stránky
  a datum ověření (`quote`, `verified_at`). Kandidáty pro rozšíření hledá
  `npm run scan:ambulance-hodiny`, publikuje se až po přečtení člověkem.
- **Online pohotovosti vidí každý.** Sekce s krajskými telemedicínskými
  pohotovostmi se zobrazuje bez ohledu na to, odkud návštěvník hledá — že je
  mají dva kraje ze čtrnácti, je samo o sobě zjištění. Kdo je z kraje bez ní,
  dostane to napsané.
- **„Než vyrazíte“.** Sekce s regulačním poplatkem (se zdrojem, mění se
  novelou) a checklistem, co si vzít. První krok je „zavolejte předem“ —
  ordinační doba se mění rychleji, než ji tahle stránka stihne zaznamenat.
- **Dojezdová analýza.** Sekce „Kam síť pohotovostí nedosáhne“: vzdálenost
  každé obce k nejbližší OTEVŘENÉ LPS ve třech referenčních časech, mapa obcí
  po pásmech, okresní tabulka. Titulní čísla se počítají z dat za běhu —
  natvrdo zapsaná by po příštím refreshi lhala. Mapa (dojezdy.json +
  gazetteer, přes 600 kB) se dotahuje líně přes IntersectionObserver.
- **Drift-check.** U denních ambulancí týdenní kontrola, že citát ze zdroje
  na webu nemocnice pořád je (`hours_check`); drift = viditelné varování
  na kartě a warning ve validátoru.
- **Rozcestník „Kam s tím?“ a poradní linky ZZS.** `practical.triage`
  odpovídá na „kam patřím“ tlačítky (zavolat/vyhledat/otevřít), ne vlastním
  úsudkem — každý řádek je přepis oficiálního zdroje. Tytéž otázky a
  odpovědi tvoří FAQPage JSON-LD v hlavičce `pohotovosti.html`, který
  `build-pohotovosti-okresy.js` z `triage` znovu generuje při každém běhu.
  Krajské neakutní poradní linky záchranek (`online.advice_lines`) se
  nabízí jako krok „Co dělat teď“ hned za prvním kontaktem, jen s vyplněnou
  polohou.
- **English · Українська.** Sekce `practical.intl.{en,uk}` se stejnými fakty
  a zdroji jako česká verze, jen přeloženým textem — pro čtenáře, kteří
  na stránce hledají hlavně jedno číslo na zavolání.
- **Offline.** Service worker `sw-pohotovosti.js` (network-first, jen na
  cestách pod `/pohotovost`) drží poslední stažená data, takže vyhledávání
  funguje i bez signálu; banner o tom čtenáře informuje. Karta pracoviště
  nese předvyplněné „Nahlásit změnu“ (`feedbackIssueUrl()`) — nejrychlejší
  způsob, jak se dozvědět, že se telefon nebo hodiny mezitím změnily.

### `pohotovost-*.html` — okresní landing pages (75, generované)

| | |
|---|---|
| **Účel** | Landing page pro dotazy typu „pohotovost Klatovy“ — člověk v nouzi hledá Google, ne dashboard. Statický výpis pracovišť okresu (adresy, telefony, rozpisy přímo v HTML) + JSON-LD s `openingHoursSpecification`, kompaktní rozcestník „Kam s tím?“ (telefonní řádky z `practical.triage` + poradní linka kraje) a patička s hlášením změny u každého pracoviště. |
| **Generuje** | `scripts/build-pohotovosti-okresy.js` z `data/pohotovosti.json`; manifest `data/pohotovosti-okresy.json` → sitemap + rozcestník na `pohotovosti.html`. Stejný běh přepisuje i blok FAQPage JSON-LD v `pohotovosti.html` (z `practical.triage`). Týdenní cron regeneruje po transformu, přepisují se jen změněné soubory. |
| **JS moduly** | `src/pohotovost-okres.js` — jen progresivní vylepšení (nav, patička, živé „teď otevřeno“ z `data-hours`); bez JS stránka plně funguje. |
| **CSS namespace** | `.pokr-*` |

### `plneni-*.html` — plnění dalších strategií (sdílená šablona)

Sedm stránek nad sdíleným rendererem `src/strategie-plneni.js` (bootstrap
`src/plneni-page.js`, konfigurace data-atributy na `<body>`, CSS `.z35-*`):
`plneni-onko-2030.html` (NOP 2030), `plneni-kv-2035.html` (KV plán 2025–2035),
`plneni-amr.html` (AP NAP 2019–2022 — vypršel 2022, nová strategie 2026–2032 schválena 19. 11. 2026, rozkládá se zatím jen
plán 2019–2022), `plneni-dusevni-zdravi.html` (Strategie 2013 + NAPDZ),
`plneni-zdravi-2030.html` (retrospektiva s oficiálním hodnocením ze Zprávy
2023–2024 — bloky `hodnoceni` citují zprávu se stranou), `plneni-socialni-sluzby.html`
(Národní strategie rozvoje sociálních služeb 2026–2030, usnesení vlády č. 1006 —
5 strategických cílů, 18 specifických, 56 opatření; 0 přímých mapování na
kontrakt, 3 proxy indikátory dokumentu, 53 procesních opatření), `plneni-socialni-sluzby-2016-2025.html`
(předchůdkyně 2016–2025, retrospektiva — 10 strategických cílů, 34 specifických,
91 opatření; žádná z povinných výročních zpráv o plnění není veřejně dohledatelná,
hodnocení proto cituje analytickou část nástupnické strategie). Datasety
`data/plneni-*.json`, viz data-model §22. Vstupy ze `strategie.html` (badge
„plnění ⤳ indikátory" na kartě + zvýrazněný odkaz v detailu přes `plneni_url`).
Kalkulačka `kalkulacka-pece-2035.html` je s touto dvojicí provázaná (scénáře
kapacit dlouhodobé péče do roku 2035).

### `zdravi-2035.html` — Plní se Zdraví 2035?

| | |
|---|---|
| **Účel** | Hlavní strategie zdravotnictví rozložená po kapitolách a úkolech: 12 specifických cílů, 113 dílčích cílů, 68 indikátorů dokumentu — každý provázaný s živým indikátorem kontraktu, nebo s poctivým „neměříme“. Jádro mise HSPA: na čem je vidět, jestli se strategie plní. |
| **Cílový uživatel** | Novinář, policy maker, úředník MZ; sekundárně poučený občan. |
| **Fetchuje** | `data/zdravi2035-plneni.json` + `data/indicators.json` (živé hodnoty a signály) |
| **JS moduly** | `src/zdravi2035.js` → `src/strategie-plneni.js` → `page-shared` |
| **CSS namespace** | `.z35-*` |

**Co dělá jinak**

- **Badge poctivosti u všeho**: `měříme přímo` / `proxy` (s poznámkou, v čem se
  metodiky liší — hodnoty se pak nesmí srovnávat, jen směr) / `neměříme` /
  `procesní úkol`. Že 56 ze 113 dílčích cílů je procesních a 42 z 68
  indikátorů dokumentu nikdo veřejně neměří, je hlavní zjištění stránky.
- **Hodnoty dokumentu doslova** — včetně cíle nižšího než výchozí stav
  (výdaje na prevenci) a dvou hodnot nečitelných v PDF (přiznáno s odkazem
  na stranu). Aktuální hodnoty jdou živě z kontraktu, ne z kopie.
- **Vstupy**: nav skupina Strategie („Plní se Zdraví 2035?“), zvýrazněný odkaz
  z detailu strategie (`plneni_url` v strategies.json), related-tools, sitemap.

### `poplatky.html` — Poplatky u lékaře

| | |
|---|---|
| **Účel** | Sekce k metodickému stanovisku MZ k platbám pacientů (8. 10. 2026, § 48 odst. 6 zákona o zdravotních službách). Tři zákazy, mapa smí/nesmí (smluvní × nesmluvní × hrazenost), interaktivní kontrola poplatku (10 rozhodovacích stromů podle kazuistik 1–8 + obecný test), modelové příklady ano/ne, průvodce stížností s časovou osou lhůt (§ 93–94) a kontakty, generátor stížnosti/podnětu (5 typů podání), plné znění všech 9 PDF převedené do textu s poznámkami pod čarou, ohlasy v médiích, poděkování zpracovatelce. |
| **Cílový uživatel** | Pacient, kterému lékař účtuje sporný poplatek; novinář; krajský úřad. |
| **Fetchuje** | `data/poplatky.json` (stromy, verdikty, cesty, kontakty) |
| **Logika** | `src/poplatky-engine.js` — čisté funkce `walk`, `validateData`, `buildLetter` (bez DOM), testy `tests/poplatky.test.js`. |
| **JS moduly** | `src/poplatky.js` (render, generátor, otevírání `<details>` plného znění podle kotvy `#zneni-k5`, `#zneni-ob-fn-27`) → `poplatky-engine.js`, `page-shared` |
| **CSS namespace** | `.pop-*` |

**Co dělá jinak**

- **Plné znění je statické HTML** (indexovatelné), převzaté doslova z PDF; opravené překlepy originálu jsou vyjmenované v poznámce pod přepisem. Při aktualizaci stanoviska MZ (kazuistika 2 platí do 31. 12. 2026) je potřeba přepis i stromy v `data/poplatky.json` srovnat.
- **Nic se neodesílá** — generátor skládá text v prohlížeči, bez localStorage.
- **Dvě videa na šířku** (16:9, `<video preload="none">` s plakátem a textovým přepisem): Kompík vysvětluje, za co se platí (`assets/social/reels/poplatky-kompik.mp4`, scénář `social/reels/scripts/poplatky-kompik.json`, beat `board`), a Florence provede stížností v pěti krocích (`florence-poplatky-stiznost.mp4`, beat `step`, 32 s). Renderer: `npm run reels:render -- <slug>`; formát `"format": "landscape"` popisuje skill `animovane-prispevky`.
- **Vstupy**: nav skupina „Co s tím můžu dělat já“, `SITE_TOOLS` (Prozkoumejte dál), odkaz z článku `clanek-platby-pacientu-metodicke-stanovisko-mz-2026.html`, sitemap.

### `kalkulacka-pece-2035.html` — Kdo se o nás postará v roce 2035?

| | |
|---|---|
| **Účel** | Interaktivní model přerozdělení dlouhodobé péče o seniory (65+) v roce 2035 mezi pobytové služby, terénní služby a rodiny. Tři posuvníky (lůžka v pobytových službách, pečovatelé v terénních službách, podíl seniorů bez lůžka přesměrovaný do terénu) + čtyři přednastavené scénáře studie. Výstup: kolik seniorů zůstane bez pobytového místa, kolik úvazků odpracují rodiny navíc, roční náklad systému a investice do nových lůžek — srovnané s rokem 2024 a základním scénářem. |
| **Cílový uživatel** | Novinář, policy maker, poučený občan (rodinný pečující, pracovník sociálních služeb). |
| **Fetchuje** | `data/ltc-scenare.json` |
| **Model** | `src/ltc-engine.js` — čistá funkce bez DOM (`paramsFromData`, `simulate`, `baseline`, `year2024`), testovaná proti čtyřem scénářům studie v `tests/ltc-engine.test.js`. |
| **JS moduly** | `src/ltc-kalkulacka.js` (render, stav v URL hashi `#luzka=…&pecovatele=…&teren=…`) → `src/ltc-engine.js`, `page-shared` |
| **CSS namespace** | `.ltc-*` |

**Co dělá jinak**

- **Stav v URL, ne v localStorage** — nastavení posuvníků jde sdílet odkazem;
  `hashchange` synchronizuje posuvníky i výsledky zpět.
- **Scénáře studie jako přednastavení** (`data/ltc-scenare.json → scenarios`):
  základní scénář (demografie), zmrazení lůžek s růstem terénu, zmrazení všech
  investic, „vše do pobytových služeb“ — každé tlačítko zvýrazněné, pokud mu
  aktuální posuvníky přesně odpovídají.
- **Model, ne predikce** — parametry (kapacity, klienti, jednotkové náklady,
  přepočty) pocházejí ze studie Deloitte pro APSS ČR (červen 2026), každý
  s citací a stranou v sekci Metodika; doporučení studie (vyšší úhrady,
  deregulace) model nepřebírá, jen vstupní čísla.
- **Vstupy**: `SITE_TOOLS` v `page-shared.js` (karta „Prozkoumejte dál“ na
  ostatních nástrojích), odkazy z `plneni-socialni-sluzby.html` a série článků
  „Kdo se o nás postará v roce 2035“ (`data/series.json`), sitemap.

### `vyhlaska.html` · `reditel.html` · `pribeh-pacienta.html` · `hra.html` · `porovnani.html` — Tři židle (herní kampaň)

| | |
|---|---|
| **Účel** | Jeden systém ze tří židlí: akt I ministr rozdělí 40 mld růstu úhrad mezi 17 segmentů (ZPP číselník, NRHZS 2023 škálované na 563 mld), akt II ředitel okresní nemocnice přežije rok s rozpočtem z aktu I, akt III pacient projde čekárnami, které nastavily akty I a II. Hub `hra.html` ukazuje postup, výsledovku a sdílecí kód; `porovnani.html` postaví N kampaní ze sdílecích kódů vedle sebe (seminární režim). |
| **Cílový uživatel** | Studenti LF, novináři, poučená veřejnost; seminář (porovnání). |
| **Fetchuje** | `data/vyhlaska-hra.json`, `data/reditel-hra.json`, `data/pribeh-pacienta.json`, `data/cesta-pacienta.json`, `data/indicators.json`, `data/glossary.json` (slovníček) |
| **Enginy** | `src/vyhlaska-engine.js` (nálada vč. relativní spravedlnosti, trilema, projekce, takeaways, signály čekání), `src/reditel-engine.js` (rozpočet z aktu I × krytí vyhlášky — deficit nad rezervu systému pojišťovny krátí), `src/pribeh-engine.js` (čas kroků: akt II + segmenty aktu I) — čisté, testované |
| **JS moduly** | `src/vyhlaska.js` (+ `src/vyhlaska-stul.js` a líně `src/vyhlaska-stul-scena.js`: 3D vyjednávací stůl nad týmiž posuvníky), `src/reditel.js`, `src/pribeh-pacienta.js`, `src/hra.js`, `src/hra-porovnani.js` → `hra-stav` (localStorage + base64url sdílecí kód jen se vstupy), `hra-stepper`, `hra-newsletter` (popup po verdiktu), `glossary-inline` + `glossary-popover` (vysvětlení pojmu po najetí; skloněné tvary přes `glossary.json → aliases`), `page-shared` |
| **CSS namespace** | `.vh-*`, `.rd-*`, `.pp-*`, `.hra-*`, `.hp-*` |

**Co dělá jinak**

- **Popupy**: `renderModuleNav(id, { popups: 'manual' })` — žádný časový
  newsletter ani Týden zdraví; newsletter až po prvním verdiktu + 15 s klidu
  s textem z `vyhlaska-hra.json → newsletter_hook` (docs/decisions-log.md).
- **Verdikty se vždy přepočítávají** enginy z uložených VSTUPŮ; deficit
  vyhlášky pro akt II se dopočítá (sdílený kód ho nenese).
- Plán a modelová pravidla: `05_M1_Starter/PLAN-VYHLASKA-HRA.md` (v3),
  `05_M1_Starter/PLAN-TRI-ZIDLE.md`.

### `strategie.html` — Národní strategie

| | |
|---|---|
| **Účel** | Národní strategické dokumenty (Strategický rámec do 2035, eHealth 2025–2035, …) + jejich rozklad (responsibility matrix, timeline). |
| **Cílový uživatel** | Policy maker, novinář pokrývající reformy. |
| **Fetchuje** | `data/strategies.json`, `data/explainers.json`, `data/articles.json` |
| **JS moduly** | `src/strategies.js` → `strategy-policy-views`, `strategy-links`, `page-shared` |
| **CSS namespace** | `.strategy-*`, `.timeline-*`, `.rm-*` (responsibility matrix), `.gantt-*` |

### `pracovni-skupiny.html` + `pracovni-skupina.html` + `pracovni-osoba.html` — Pracovní skupiny MZ

| | |
|---|---|
| **Účel** | Mapa pracovních a poradních orgánů MZ (data z ppo.mzd.gov.cz): SVG síť skupin propojených sdílenými členy (layout předpočítaný builderem), žebříčky „spojek" (osoby ve více skupinách — s úředníky a bez nich), heatmapa doložených jednání po měsících, sekce „Co říkají zápisy" (zjištění z LLM analýzy zápisů s doklady na primární dokumenty), filtrovatelný katalog. Detail (?id=N): účel, složení, profese, jednání po letech, napojené skupiny se jmény sdílených členů, a z analýzy zápisů profil „Co skupina reálně dělá", hlavní témata se stavem, doložená jednání s rozhodnutími a úkoly (rozbalovací, s odkazem na zdrojový zápis) a transparentnost/praxe střetu zájmů. Osoba (?id=N): členství s rolemi napříč orgány a u kurátorovaných osob veřejné funkce + externí odkazy (Hlídač státu, tiskové zprávy); jména členů a spojek na hubu i detailu na ni odkazují a členové s ověřeným profilem mají u jména přímý odkaz „Hlídač ↗". Kdo je kdo (pracovni-osoby.html, src/ppo-osoby.js): prohledávatelný adresář všech osob (fulltext bez diakritiky, filtr kategorií, „jen ověřené") + faktická sekce Dvojrole z data/ppo-dvojrole.json (osoba → orgány s příznakem úhradového dosahu → firemní angažmá dle rejstříku, filtr „jen úhradové"). Úkoly (pracovni-ukoly.html, src/ppo-ukoly.js): dashboard úkolů zadaných na jednáních z data/ppo-ukoly.json — builder skládá jednani[].ukoly + otevřené úkoly profilů a parseTermin převádí české formulace termínů na ISO datum; fulltext, filtr orgánu, roční časová osa s počty, stránkování po 150. FÁZE 6 (osud úkolů): registry ingest/ppo/ukoly-stav/ (LLM sledování napříč zápisy, citace strojově ověřené proti korpusu) a ingest/ppo/ukoly-legislativa.json (kurátorská rešerše Věstník MZ/VeKLEP/Sbírka) builder připojuje k úkolům jako stav/sd/dk/du a ext; dashboard má chipy „✓ doloženo/✓ vydáno/pokračuje" + filtr osudu, detail skupiny SVG časovou osu úkolů (zadáno → termín/doložené splnění) z obohacených data/ppo-analyza souborů. Poctivost: splnění jen s doslovným dokladem, absence dokladu ≠ nesplněno. Detail skupiny nese kartu Otevřené úkoly (z analyza souboru) s deep-linkem pracovni-ukoly.html?skupina=N, který v dashboardu předvolí filtr orgánu. Vybrané skupiny mají kurátorovanou kartu „Souvislosti na webu" (články, prevence, dohodovací řízení — registr ingest/ppo/skupiny-souvislosti.json, builder hlídá existenci cíle i publikaci článku). |
| **Cílový uživatel** | Novinář, policy maker, odborná veřejnost — „kdo připravuje rozhodnutí a kdo sedí u kterých stolů". |
| **Fetchuje** | `data/ppo.json` (hub i detail), `data/ppo-osoby.json` (detail + osoba), `data/ppo-analyza/{id}.json` (jen detail, líně — jen skupiny s analýzou) |
| **JS moduly** | `src/ppo.js` (hub), `src/ppo-detail.js` (detail, importuje helpery z ppo.js), `src/ppo-osoba.js` (osoba) → `page-shared` |
| **CSS namespace** | `.ppo-*` (síť, panel, spojky, heat, tabulka, detail karty; `.ppo-a-*` analýza, `.ppo-zjisteni` hub, `.ppo-o-*` osoba) ; reuse `.ed-hero*`, `.filters-row`, `.level-nav`, `.related-*`, `.leg-source-note` |
| **Builder** | `ingest/ppo/build-web.js` (FÁZE 3; `npm run build:ppo`) z FÁZE 1 výstupů `ingest/ppo/out/*` a FÁZE 2 analýzy `ingest/ppo/analyza/*` (profily, jednání, synteza.json → `zjisteni`); FÁZE 4a merguje kurátorský registr `ingest/ppo/osoby-externi.json` (veřejné funkce + odkazy, guard na id×jméno; sekce `nepropojeno` dokumentuje zamítnuté kandidáty z Hlídače státu) do `ppo-osoby.json` — deterministický vč. layoutu sítě; testy `tests/ppo.test.js` |

### `vestniky-mz.html` — Věstníky MZ (archiv obsahu)

| | |
|---|---|
| **Účel** | Prohledávatelný HTML archiv Věstníků Ministerstva zdravotnictví (1998→): co je ve které částce. Fulltext bez diakritiky přes položky obsahu, filtr rok × kategorie (deterministická klíčová slova: screening, očkování, centra péče, léčiva, ceny a úhrady, standardy, vzdělávání, správní, dotace), seznam od nejnovějších s odkazy na stránku MZ i PDF. Poctivost: částka bez strojově přečteného obsahu ≠ prázdná částka (viditelná poznámka + odkaz na PDF). |
| **JS moduly** | `src/vestniky.js` → `page-shared` |
| **CSS namespace** | `.vst-*` (částka, obsah, kategorie chip); reuse `.ed-hero*`, `.filters-row`, `.ppo-uk-roky/-year/-list/-more`, `.leg-source-note` |
| **Data** | `data/vestniky.json` — staví `ingest/fetchers/vestniky.js` (`npm run fetch:vestniky`, součást `npm run ingest`): WP REST API `mzd.gov.cz/wp-json/wp/v2/vestnik` (351 částek; u novějších content = obsah) + u starších (hlavně 2006–2011) extrakce OBSAHu z prvních stran PDF přes pdfjs-dist. Cache `ingest/cache/vestniky/`. Síťový dataset — NEPATŘÍ do build:generated ani merge=generated. Testy `tests/vestniky.test.js`. **Fulltext PDF**: `data/vestniky-fulltext.json` (invertovaný index term→částky, `npm run build:vestniky:fulltext` nad cache `ingest/cache/vestniky/text/`, inkrement ve fetch kroku max 10 částek/běh; kryje ~267 částek od 2006 — ročníky 1998–2005 jsou na MZ jen ZIP) — UI toggle „hledat i v plném textu", tokenizace frontend/ingest drží paritní test. **Prolinkování**: deterministická pravidla `ingest/mapping/vestniky_souvislosti.json` anotují položky obsahu skupinami MZ (pole `g` → badge v archivu), `data/vestniky-vazby.json` (staví fetch krok, `npm run build:vestniky:vazby`) nese vazby na indikátory (box „Úřední rámec" na detailu indikátoru) a názvy skupin; `build-web.js` (`mergeVestnik`) plní kartu „Ve Věstníku MZ" na detailu orgánu. |

### `jak-se-rozhoduje.html` — Jak se rozhoduje v českém zdravotnictví

| | |
|---|---|
| **Účel** | Průvodce rozhodováním: pět kolejí (výkony, léky, prostředky, screeningy, úhrady — kdo navrhuje/rozhoduje/kde se vyhlašuje, s odkazy na orgány a stránky webu), doložený případ „od zadání k Věstníku" (mamografický standard 2023–2024, drift test hlídá soulad s analýzou zápisů), sankey mapa aktérů (kategorie afiliací → rozhodovací orgány, z ppo-osoby.json) a histogram úředního tempa (dny zadání→doložené splnění z ppo-ukoly.json; medián v hero). |
| **JS moduly** | `src/jak-se-rozhoduje.js` → `page-shared`, `ppo.js` (KAT_LABELS) |
| **CSS namespace** | `.roz-*` (koleje, případ-timeline, sankey, tempo histogram) |
| **Data** | `data/rozhodovani.json` (kurátorský: koleje + případ + konfigurace sankey; fakta dle zák. 48/1997 Sb. a vyhl. 134/1998 Sb.) + `data/ppo-osoby.json` + `data/ppo-ukoly.json`. Testy `tests/jak-se-rozhoduje.test.js`. |

### `legislativa.html` — Legislativní radar

| | |
|---|---|
| **Účel** | Zdravotnická legislativa v přípravě (VeKLEP): tabulka návrhů zákonů/vyhlášek s fází legislativního procesu, anotací a propojením na indikátory + články. Nad tabulkou samostatná sekce „Legislativní plán ministerstva" — plnění plánu legislativních prací vlády (co MZ slíbilo předložit a v jakém termínu vs. reálný stav). |
| **Cílový uživatel** | Policy maker, novinář, odborná veřejnost sledující novely. |
| **Fetchuje** | `data/legislativa.json` (items + plan_meta/plan_items), `data/articles.json`, `data/prilepky.json` (sekce 3 „Co se do zákona dostalo až ve Sněmovně“, `src/prilepky.js`) |
| **JS moduly** | `src/legislativa.js` → `page-shared` |
| **CSS namespace** | `.leg-*` (tabulka, fáze pilly, zdrojová poznámka), `.leg-plan-*` (sekce plnění plánu — počitadla, badge stavu, tabulka); reuse `.filters-row`, `.level-nav`, `.chip`, `.ed-hero*`, `.ed-kicker` |

Sekce plnění plánu (`renderPlan()` v `src/legislativa.js`) se vykresluje jen
pokud `legislativa.json` obsahuje `plan_items` (jinak se skryje celá).
Zobrazuje metadata usnesení vlády (`plan_meta`), souhrnná počitadla (v procesu /
ve Sbírce / nezahájeno / po termínu) a filtrovatelnou tabulku plánovaných
předpisů se stavem, odkazem na materiál VeKLEP (pokud existuje) a redakční
poznámkou k plnění (`plneni_poznamka`). Položka „po termínu" = plánovaný měsíc
uplynul a stav je stále `nezahajeno`/`pripominkove_rizeni` (viz
`isPlanItemOverdue()`). Kde se plánovaná položka propojí s konkrétním
materiálem radaru, nese `radar_id` (FK na `legislativa.items[].id`).


### `barometr.html` — Barometr politických prohlášení

| | |
|---|---|
| **Účel** | Závazky vlády ve zdravotnictví (verbatim z programového prohlášení) převedené na měřitelné checkpointy s baseline z indikátorů a stavem plnění počítaným z dat; sekce Ověřovna — výroky politiků s verdikty doloženými čísly. Metodika viz `docs/metodika-barometr.md` (verbatim vs. interpretace, steel-man, právo na odpověď). |
| **JS** | `src/barometr.js` |
| **Fetchuje** | `data/barometr.json`, `data/indicators.json` (aktuální hodnoty živě), `data/souvislosti.json` |
| **Údržba** | stavy závazků přepočítává noční rutina (§ 3.6), kandidáty výroků sbírá denní rutina |

### `glosar.html` — Glosář

| | |
|---|---|
| **Účel** | 110 odborných pojmů (HSPA, OECD, ÚZIS, NRC, DRG, …). Vyhledávání, abeceda, odkazy mezi termíny. |
| **Cílový uživatel** | Čtenář, který narazí na zkratku a chce ji rozšifrovat. |
| **Fetchuje** | `data/glossary.json` |
| **JS moduly** | `src/glosar.js` → `page-shared` |
| **CSS namespace** | `.glossary-*` (page, list, term, search), `.search-*` |

### `o-projektu.html`, `jak-funguje.html`, `newsletter.html`, `redakce.html` — Meta-stránky

| Stránka | Účel | Klíčové moduly / CSS |
|---|---|---|
| `o-projektu.html` | Kdo, proč, jak. Manifest projektu. Diskuze metodiky 80 z 122 indikátorů. | Inline `<script type="module">`, `.editorial-*`, `.ed-*` |
| `jak-funguje.html` | Schéma aktérů systému (MZ, ZP, poskytovatelé, pacienti, ÚZIS, SÚKL) jako interaktivní SVG. | `src/explainers.js`, `.schema-*`, `.cat-*` (kategorie) |
| `newsletter.html` | Teaser (co a proč), přihlášení k odběru (`submitNewsletterSignup`, source `newsletter-page`, jiná ID než formulář v patičce) a archiv minulých čísel renderovaný za běhu z `data/newsletter-log.json` (předmět, odkazy na články, indikátor čísla; interní `note` se nezobrazuje; naplánované a neodeslané kampaně se skrývají). Fetchuje `newsletter-log.json`, `articles.json`, `indicators.json`. | `src/newsletter-page.js`, `.nlp-*` (+ znovupoužité `.newsletter-*`) |
| `redakce.html` | Fronta nepublikovaných článků (drafts + review-pending) pro redakční tým. | `src/redakce.js`, `.redakce-*` |

### `indicator.html?id={id}` — Detail indikátoru

| | |
|---|---|
| **Účel** | Plná karta indikátoru: hodnota, trend, benchmark, regionální rozpad (CZ mapa), metodika, články & strategie odkazující na tento indikátor. |
| **Cílový uživatel** | Specialista, novinář ověřující číslo. |
| **Fetchuje** | `data/indicators.json`, `data/strategies.json`, `data/explainers.json`, `data/articles.json`, `data/regions.json`, `indicators/{id}.json` |
| **JS moduly** | `src/indicator.js` + `src/cz-map.js` → `page-shared` |
| **CSS namespace** | `.ind-*`, `.cz-map-*`, `.av-*` |

## JS moduly — vztahy a životní cyklus

### Vstupní moduly (per-page)

| Modul | Stránka | LOC |
|---|---|---|
| `app.js` | `index.html` | 1540 |
| `clanky.js` | `clanky.html` + všechny `clanek-*.html` | 547 |
| `hspa-prehled.js` | `hspa-prehled.html` | 120 |
| `themes.js` | `tematicke-linie.html` | 267 |
| `kraje.js` | `kraje.html` | 292 |
| `pojistenci.js` | `pojistenci.html` | 1255 |
| `prevence.js` | `prevence.html` | 321 |
| `pohotovosti.js` + `pohotovosti-engine.js` | `pohotovosti.html` | 640 |
| `strategies.js` | `strategie.html` | 357 |
| `explainers.js` | `jak-funguje.html` | 403 |
| `glosar.js` | `glosar.html` | 107 |
| `redakce.js` | `redakce.html` | 116 |
| `newsletter-page.js` | `newsletter.html` | 201 |
| `indicator.js` | `indicator.html` | 515 |

### Sdílené moduly (importované)

| Modul | Co poskytuje | Importují |
|---|---|---|
| `page-shared.js` | Nav, masthead, scroll progress, escapeHtml, audienceText, renderInlineMarkdown, loadGlossaryTerms, wrapAcronyms | (skoro vše) |
| `analytics.js` | Plausible loader (22 LOC) | (skoro vše) |
| `article-visuals.js` | AV designsystem: enhanceArticleVisuals(), bar/counter/flow/timeline/table | `app.js`, `clanky.js` |
| `article-toc.js` | TOC z h2/h3 v článku, scroll-spy | `clanky.js` |
| `glossary-inline.js` | Inline rozbalovací <abbr title> + auto-link na glosář | `clanky.js` |
| `site-stats.js` | Site-wide statistiky (počet indikátorů, score, articles), `applyDataStats()` pro `data-stat` atributy | `app.js`, `page-shared.js` |
| `search.js` | Globální fulltextové vyhledávání (Ctrl+K) | `page-shared.js` |
| `cz-map.js` | SVG mapa krajů, klikatelné regiony | `kraje.js`, `indicator.js` |
| `themes.js` (export pomocníků) | — | (jen jako entry point) |
| `strategy-links.js` | Propojení strategií ↔ indikátory ↔ články | `strategies.js`, `explainers.js` |
| `strategy-policy-views.js` | Timeline, responsibility matrix renderery | `strategies.js` |
| `explainer-policy-views.js` | Gantt, DRG kalkulátor, explainer visuals | `explainers.js` |
| `schema.js` | JSON-LD structured data inject | `app.js`, `explainers.js` |

### Životní cyklus modulu

1. HTML stránka má `<script type="module" src="src/{page}.js"></script>` (na konci `<body>`).
2. Entry modul importuje `analytics.js` (registruje Plausible), `page-shared.js` (nav + masthead).
3. Vstupní funkce `init()` se spustí na `DOMContentLoaded` (nebo immediately, pokud už DOM existuje).
4. Modul fetchuje vlastní data (`data/*.json`) v `Promise.all`.
5. Rendery zapisují do `#root` / specifických ID, používají `escapeHtml()` z `page-shared`.
6. Animace (`av-counter`, `finance-tile-fill`) startují přes `IntersectionObserver` z `article-visuals.js`.

## Datasety (`data/*.json`)

Plné schémata viz [`data-model.md`](data-model.md). Stručný přehled:

| Soubor | Co obsahuje | Hlavní spotřebitelé |
|---|---|---|
| `indicators.json` | 80 HSPA indikátorů (kontrakt) | všechny stránky kromě glosáře |
| `articles.json` | Metadata 65 článků (audit, topics, linked_indicators) | `app.js`, `clanky.js`, `themes.js`, `indicator.js`, `redakce.js`, `search.js` |
| `glossary.json` | 110 termínů (def, alias) | `glosar.js`, `page-shared` (loadGlossaryTerms), `search.js`, inline glossary |
| `dimensions.json` | 6 dimenzí kvality | `app.js`, `hspa-prehled.js` |
| `themes.json` | 8 tematických linií | `themes.js` |
| `strategies.json` | Národní strategie + provazby | `strategies.js`, `app.js`, `themes.js`, `indicator.js`, `prevence.js`, `explainers.js` |
| `explainers.json` | Kontextové texty (politika, reformy) | `explainers.js`, `app.js`, `themes.js`, `indicator.js` |
| `prevention.json` | Vakcinace + screeningy | `prevence.js` |
| `regions.json` | Krajská data (multi-dataset, v2) | `kraje.js`, `indicator.js` |
| `cz-regions.geojson` | GeoJSON krajů | `cz-map.js`, `pojistenci.js`, `kraje.js` |
| `pojistenci-d5-{kraj,okres,zp}.json` | OIS 11-47 (struktura ZP × kraj × okres) | `pojistenci.js` |
| `freshness.json` | Stav čerstvosti dat per indikátor | (interní, ingest pipeline) |
| `snapshot-YYYY-MM-DD.json` | Denní snapshoty kontraktu | (historie, ne frontend) |

## CSS namespace průvodce

Veškeré CSS v jediném `src/styles.css` (~9 400 LOC). Třídy jsou organizované per-page / per-komponenta. Konvence: namespace-block-element-modifier.

### Globální / infrastructure

| Prefix | Co je |
|---|---|
| `.masthead-*` | Header s skóre, datum, navigace |
| `.module-*` / `.module-nav-*` | Sub-nav (kontextová navigace v sekci) |
| `.footer-*` | Patička |
| `.site-*` | Site-wide layout (container, gutter, grid) |
| `.search-*` | Globální vyhledávání (Ctrl+K modal) |
| `.disclaimer-*`, `.audit-*` | Auditní bannery (review-pending, flagged) |
| `.status-*` | Status pillsy (good/warn/bad/neutral) |
| `.ai-*` | AI disclaimer / generated-by labels |

### Homepage (`index.html`)

| Prefix | Co je |
|---|---|
| `.hero-*` | Hero blok |
| `.hub-*` | Hub matrix (modulární odkazy na ostatní stránky) |
| `.dim-*` / `.dimnav-*` | 6 dimenzí (přístupnost, kvalita, efektivita, equity, udržitelnost, bezpečnost) |
| `.score-*` / `.scorecard-*` / `.sc-*` | CZ skóre × OECD |
| `.finance-*` | Finance donut + tiles (rozpočet sektorů zdravotnictví) |
| `.podcast-*` | Podcast card |
| `.newsletter-*` | Newsletter signup |
| `.home-*`, `.top-*` | Homepage-specifické sekce |
| `.gap-*` | Gap section (chybějící indikátory) |

### Články (`clanek-*.html`)

| Prefix | Co je |
|---|---|
| `.article-*` | Layout článku: `page`, `header`, `lead`, `body`, `meta`, `breadcrumb`, `sources`, `cover`, `progress` |
| `.article-callout-*` | Callout blok (caveat, info) |
| `.article-databox-*` | Databox (key-value list v rámci článku) |
| `.article-flow-*` | Legacy flow (in/out 2-sloupcový) — viz migrace v `visual-components.md` |
| `.article-figure-*` | Figura s zdrojem |
| `.article-toc-*` | Table of Contents (collapsible v `<details>`) |
| `.article-tags`, `.article-tag-*` | Tagy / topics |
| `.article-list-*` | Seznam článků v hubu (clanky.html) |
| `.article-upcoming-*` | "Připravujeme" sekce |
| `.av-*` | Article Visuals designsystem (timeline, bar-compare, data-table, flow, counter) — viz `visual-components.md` |
| `.ed-*` / `.editorial-*` | Editorial styly (typografie, callouty) |

### Per-sekce komponenty

| Prefix | Stránka | Co je |
|---|---|---|
| `.hspa-*` | hspa-prehled | HSPA matrix (oblast × doména × indikátor) |
| `.theme-*` | tematicke-linie | Linie list, hero, badge |
| `.topic-*` | clanky, themes | Topic chips (filtry) |
| `.kraje-*` / `.regions-*` / `.cz-map-*` | kraje, indicator | Krajský dashboard, SVG mapa |
| `.pojistenci-*` | pojistenci | Atlas, controls, story, tile |
| `.prevention-*` / `.action-*` / `.vakc-*` / `.cml-*` | prevence | Vakcinace gauge, kapitace stairs, action cards |
| `.strategy-*` / `.rm-*` / `.gantt-*` / `.timeline-*` | strategie | Strategie cards, responsibility matrix, gantt |
| `.explainer-*` / `.ex-*` / `.ephf-*` / `.drg-*` / `.kapitace-*` | jak-funguje, strategie | Explainer renderery, DRG kalkulátor |
| `.schema-*` / `.cat-*` | jak-funguje | SVG schéma aktérů |
| `.glossary-*` | glosar | Glossary page, term card, search |
| `.redakce-*` | redakce | Redakční fronta |
| `.ind-*` | indicator | Indicator detail karta |

### Legacy / specifické

Některé CSS třídy v `styles.css` jsou specifické pro konkrétní článek nebo komponentu mimo namespace:
`.cmp-*` (compare funnel), `.sha-*` (SHA donut), `.drg-*` (DRG scenarios),
`.waffle-*` (100-cell visual), `.cekani-*` (cekaci doby), `.hly-*` (healthy life years).
Postupně migrované na `.av-*` — viz `visual-components.md`, sekce Migrace.

## Design tokens (CSS proměnné)

Definované v `:root` v `styles.css`. Hlavní:

| Token | Význam | Příklad |
|---|---|---|
| `--ink` | Primární text | `#1a1a1a` (light), `#e8e8e8` (dark) |
| `--ink-mut` | Sekundární text | `#5a5a5a` |
| `--bg` | Hlavní pozadí | `#fafafa` |
| `--paper` | "Papír" — karty, články | `#ffffff` |
| `--rule` | Linky a obrysy | `#d0d0d0` |
| `--accent` | Brand červená (HSPA) | `#c8102e` |
| `--good`, `--warn`, `--bad`, `--neutral` | Signál barvy | `#0a8a3a`, `#d97706`, `#c8102e`, `#6b7280` |
| `--serif` | Editorial font | `'Source Serif Pro', Georgia, serif` |
| `--sans` | UI font | `'Inter', system-ui, sans-serif` |
| `--mono` | Kód, čísla | `'JetBrains Mono', monospace` |

Dark mode web zatím nemá — všechny stránky jsou ve světlé „paper" paletě (viz UX audit 2026-06-11, §11).

## Animace a interaktivita

Detail viz [`visual-components.md`](visual-components.md), sekce Animation patterns. Stručně:

- **IntersectionObserver** spouští animace, když element vejde do viewportu.
- `data-av-init="1"` flag značí už inicializovaný element (idempotence).
- `prefers-reduced-motion: reduce` → žádná animace, finální hodnota okamžitě.
- **Easing**: `easeOutQuart` pro countery, lineární pro bar fills.
- **Tabular nums** (`font-variant-numeric: tabular-nums`) na všech čísel pro stabilní výšku během animace.

## Audit metadata (`data/articles.json`)

Každý článek má `audit-status`:

| Status | Význam | Banner |
|---|---|---|
| `verified` | redakcí ověřeno, čísla zkontrolována | žádný |
| `review-pending` | nový/upravený článek čeká na review | žlutý banner |
| `partial` | částečně ověřeno (text OK, čísla čekají) | žlutý banner |
| `flagged` | nalezený problém → blocking | červený banner |
| `draft-flagged` | rozpracovaný draft s otevřenými problémy | červený banner |

Pole `published: false` → článek se nezobrazí v hubu (`clanky.html`), ale je viditelný v `redakce.html`.

## Pravidla pro rozšiřování

### Přidat novou stránku
1. Vytvoř `{slug}.html` v `05_M1_Starter/` podle vzoru existujících (header, masthead, footer, module-nav).
2. Vytvoř `src/{slug}.js` — vstupní modul. Importuj `page-shared` (renderModuleNav, renderMastheadDate).
3. Fetchuj data z `data/*.json` (žádný přímý přístup ke zdrojům).
4. Definuj CSS namespace `.{slug}-*` v `styles.css`.
5. Přidej stránku do navigace v `page-shared.js`.
6. Napiš smoke test do `tests/{slug}_frontend.test.js`.

### Přidat nový dataset
1. Vytvoř `data/{name}.json` s `version` polem.
2. Přidej validátor do `ingest/validate-{name}.js` a do `package.json` skriptu `validate:all`.
3. Doplň schéma do `docs/data-model.md`.
4. Pokud generovaný — přidej fetcher do `ingest/fetchers/` a vstup do `ingest/run.js`.

### Přidat novou UI komponentu
1. Pokud generická → AV designsystem (`.av-*` v `article-visuals.js` + `styles.css`).
2. Pokud per-page → namespace per stránka (`.{page}-*`).
3. Dokumentuj v `docs/visual-components.md`.
4. Vyber animaci respektující `prefers-reduced-motion`.

---
*Verze 1.0 · květen 2026 · zdroj pravdy pro AI agenty i lidi*

## Samostatný web pohotovostí (druhý výstup)

`scripts/build-pohotovosti-site.js` (`npm run build:pohotovosti-site`) sestaví z `pohotovosti.html`, `pohotovost-*.html`,
`src/pohotovosti*.js`, dat pohotovostí a service workeru druhý výstupní adresář `dist-pohotovosti/` pro vlastní doménu
(konfigurace `data/pohotovosti-site.json`). Stránky dostanou odlehčený shell (`src/pohotovosti-shell.js` místo
`page-shared.js`), URL `/` a `/<okres>`, absolutní odkazy zpět na HSPA Monitor, vlastní sitemap, manifest a `vercel.json`.
Nasazení a přepnutí 301: `05_M1_Starter/PLAN-POHOTOVOSTI-DOMENA.md`.
