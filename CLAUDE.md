# Zdravé Česko — HSPA Dashboard · CLAUDE.md

Veřejný portál pro hodnocení výkonnosti zdravotního systému ČR podle metodiky OECD HSPA.
Inspirováno belgickým modelem **Healthy Belgium**.

---

## 🚦 Rychlá orientace pro novou session

**Než začneš úkol, přečti:**

0. **[`GOVERNANCE.md`](GOVERNANCE.md)** — ústava provozu: role AI (autorka · editor · porada · ombudsman), třídy změn A/B/C, kill switch, červené linie. Nadřazená všemu níže; mění ji jen vydavatel.
1. **[`docs/quickref.md`](docs/quickref.md)** — kde co je, klíčové příkazy, datový kontrakt, stavová matice
2. **[`docs/decisions-log.md`](docs/decisions-log.md)** — co bylo odstraněno nebo opraveno (nevracet zpět!)
3. **[`docs/traps.md`](docs/traps.md)** — známé pasti (JSON escaping, CSS pravidla, test failures)

**Pro konkrétní úkol:**

| Úkol | Otevři |
|---|---|
| Přidat indikátor / článek / strategii / explainer | [`docs/workflows.md`](docs/workflows.md) |
| Editorial pravidla, audit lifecycle, sourcing | [`docs/conventions.md`](docs/conventions.md) |
| Vizuální komponenty (`.av-*`, `.fn-*`, SVG patterns) | [`docs/visual-components.md`](docs/visual-components.md) |
| JSON schémata všech datasetů | [`docs/data-model.md`](docs/data-model.md) |
| Sitemap, per-page mapa JS modulů | [`docs/site-architecture.md`](docs/site-architecture.md) |
| Plán Kvalita péče (PUK + INDIKO) | [`05_M1_Starter/PLAN-KVALITA-PECE.md`](05_M1_Starter/PLAN-KVALITA-PECE.md) |
| Backlog, status auditu | [`BACKLOG.md`](BACKLOG.md), [`STATUS_AUDIT_*.md`](.) |
| AI-first provoz: zavedení, checklist vydavatele, incidenty | [`docs/ai-first-rollout.md`](docs/ai-first-rollout.md), [`docs/incidents.md`](docs/incidents.md) |
| Nezávislý editor (revize + merge PR tříd A/B) · týdenní porada (priority) · ombudsman (schránka) | [`PROMPT_EDITOR.md`](PROMPT_EDITOR.md), [`PROMPT_PORADA.md`](PROMPT_PORADA.md), [`PROMPT_OMBUDSMAN.md`](PROMPT_OMBUDSMAN.md) |
| Rutina agenta (jeden běh denně: discovery → článek, legislativa, údržba, indikátor, Buffer, newsletter, Týdny zdraví, evidence-audit) | [`PROMPT_ROUTINE.md`](PROMPT_ROUTINE.md) |
| Ověřit články a indikátory proti studiím (PubMed/Consensus) | [`05_M1_Starter/PROMPT_EVIDENCE_AUDIT.md`](05_M1_Starter/PROMPT_EVIDENCE_AUDIT.md) |
| Animovaný příspěvek (Reels/Stories; němý 10–20 s, mluvený dialog s hlasy ElevenLabs až 60 s) s Kompíkem a Florence | skill [`.claude/skills/animovane-prispevky/`](.claude/skills/animovane-prispevky/SKILL.md) |

---

## Aktivní kód

Veškerý vývoj probíhá v **`05_M1_Starter/`**. Ostatní adresáře jsou podkladové materiály:

| Adresář | Obsah |
|---|---|
| `01_Prototyp_Dashboard/` | Původní statický prototyp (zastaralý, jen pro referenci) |
| `02_Strategicky_dokument/` | Strategický plán DOCX |
| `03_Prezentace/` | Stakeholder prezentace PPTX |
| `04_Plan_napojeni_na_API/` | Plány a dokumentace milníků |
| `05_M1_Starter/` | **Aktivní dashboard** — veškerý kód je zde |
| `docs/` | Dokumentace pro vývojáře (site-architecture, visual-components, data-model) |

## Rychlý start

```bash
cd 05_M1_Starter
npm install
npm test          # 731 testů, 0 failures
npm run serve     # http://localhost:8080
```

## Git workflow (standardní pro každou změnu)

```bash
# 1) Vždy z čerstvého remote main
git checkout main && git pull origin main

# 2) Branch s prefixem claude/
git checkout -b claude/<descriptive-name>

# 3) Implementace, validace
npm run validate:all
npm test

# 4) Commit (česky, prefix feat/fix/docs/chore)
git add -A && git commit -m "feat(scope): popis"

# 5) Push + PR přes MCP github tools (NIKDY direct push do main)
git push -u origin claude/<branch>
```

**PR konvence**: structured body (Souhrn, Změny, Verifikace, Test plan), end-of-body trailer `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Architektura

```
05_M1_Starter/
├── index.html                  ← Homepage: článek dne, další texty (počet podle výšky článku dne), telegraf z cizích titulků, pás pohotovosti, číslo dne a sedm datových otázek (→ stav.html), rozcestník; src/home.js + src/home.css; #homeArticlesGrid zapéká scripts/prerender-homepage.js
├── clanky.html                 ← Hub všech článků (matrix + filtry)
├── clanek-*.html               ← 212+ článků (long-form journalism, roste ~1/den)
├── hspa-prehled.html           ← HSPA 4 oblasti × domény (přehled indikátorů)
├── tematicke-linie.html        ← 5 tematických linií (linie = indikátory + články + strategie)
├── kraje.html                  ← Regionální dashboard (mapa krajů + tabulky)
├── pojistenci.html             ← OIS 11-47 (pojištěnci podle ZP × kraj × okres)
├── glosar.html                 ← 110 odborných pojmů (definice + odkazy)
├── prevence.html               ← Vakcinace + screeningy
├── pohotovosti.html            ← Nejbližší pohotovost (vyhledávání podle obce/polohy, otevřeno teď, dojezdová analýza, rozcestník „Kam s tím?“, poradní linky ZZS, EN/UK, offline)
├── stav.html                   ← Datová stránka: stav zdravotnictví v sedmi okruzích (otázka, 4 indikátory, srovnání), dimenze, přehled indikátorů, kraje, peníze; src/app.js + src/stav-okruhy.js, data/okruhy.json, styly src/home.css
├── pohotovost-*.html           ← 75 generovaných okresních stránek (scripts/build-pohotovosti-okresy.js, statický výpis + JSON-LD)
├── poplatky.html               ← Poplatky u lékaře: metodické stanovisko MZ z 8. 10. 2026 v plném znění (přepis 9 PDF), kontrola poplatku (data/poplatky.json + src/poplatky-engine.js), průvodce stížností s generátorem
├── strategie.html              ← Národní strategické dokumenty
├── zdravi-2035.html            ← Plní se Zdraví 2035? (strategie po kapitolách a úkolech, každý s indikátory)
├── plneni-*.html               ← 7 dalších stránek plnění strategií (onko 2030, KV 2035, AMR, duševní zdraví, Zdraví 2030 retrospektivně, sociální služby 2026–2030, sociální služby 2016–2025 retrospektivně) — sdílený renderer src/strategie-plneni.js, datasety data/plneni-*.json
├── kalkulacka-pece-2035.html   ← Kdo se o nás postará v roce 2035? (interaktivní model dlouhodobé péče: lůžka × pečovatelé v terénu × přesměrování do terénu → kolik seniorů zůstane bez místa, úvazky rodin, náklad systému; src/ltc-engine.js + src/ltc-kalkulacka.js, data/ltc-scenare.json)
├── pojistovny-penize.html      ← Srovnávač pojišťoven (od 21. 11. 2026 znovu pod heslem — `middleware.js`, proměnná `POJISTOVNY_HESLO` ve Vercelu; mimo navigaci a sitemapu): Peníze — relativní saldo přerozdělení, řady hospodaření MZ 2015–2024, státní pojištěnci, segmenty, fond prevence a provoz
├── pojistovny-instituce.html   ← Srovnávač pojišťoven (od 21. 11. 2026 znovu pod heslem — `middleware.js`, proměnná `POJISTOVNY_HESLO` ve Vercelu; mimo navigaci a sitemapu): Instituce — zákon a orgány bez jmen, smluvní programy pro poskytovatele, dostupnost a § 16, síť odborností
├── pojistovny-prispevky.html   ← Srovnávač pojišťoven (od 21. 11. 2026 znovu pod heslem — `middleware.js`, proměnná `POJISTOVNY_HESLO` ve Vercelu; mimo navigaci a sitemapu): Příspěvky — na co má domácnost u pojišťovny nárok (věk, pohlaví, situace → tabulka příspěvků z fondu prevence s částkou, kdo ji může čerpat, podmínky, odkaz na web ZP; src/pojistovny-prispevky.js + src/prispevky-engine.js)
├── pojistovny-zpravy-siti.html ← Srovnávač pojišťoven (pod heslem): Zprávy o síti — zprávy podle § 52a zák. 48/1997 Sb. převedené do jednoho tvaru (kdo ji zveřejnil, náležitosti § 52a, území se zájmem o smlouvu, shoda pojišťoven po okresech, síť po oborech a územích, změny za rok; src/pojistovny-zpravy-siti.js; sekce „Moje území“ a vysvětlení src/zpravy-siti-uzemi.js; metodika a návrhy žádostí podle 106: docs/zpravy-siti-metodika-a-106.md; návrh jednotné metodiky pro pojišťovny: docs/zpravy-siti-navrh-metodiky.md)
├── pojistovny-mapy-siti.html  ← Srovnávač pojišťoven (pod heslem): Mapy sítě — kde která pojišťovna hledá nové poskytovatele, kolika lidí se to týká, shoda proti náhodě, věk, nuly, kmen, změny a odpovědi na žádosti podle 106; výpočty src/zpravy-siti-mapy-engine.js, renderer src/pojistovny-mapy-siti.js + .css, data/pojistovny-mapy-siti.json (druhý výstup transformu zpráv o síti), hranice data/cz-mapa-uzemi.json (scripts/build-cz-mapa-uzemi.mjs), testy tests/pojistovny-mapy-siti.test.js
├── pojistovny-aplikace-dotaznik.html ← Srovnávač pojišťoven: veřejný dotazník „Aplikace vaší pojišťovny: zkuste osm úkolů“ (sada aplikace-ukoly z data/pojistovny-otazky.json, formulář src/zp-dotaznik.js, odpovědi přes api/dotaznik.js)
├── pojistovna.html             ← Srovnávač pojišťoven (od 21. 11. 2026 znovu pod heslem — `middleware.js`, proměnná `POJISTOVNY_HESLO` ve Vercelu; mimo navigaci a sitemapu): profil jedné pojišťovny (`?zp=<kód>`), bez parametru rozcestník sedmi ZP
├── hlasy.html                  ← Zdravotnictví dnes v novinové sazbě (hlavní zpráva, číslované zprávy, telegraf; sledované kauzy se sloupky po týdnech; lidé na kartách s portrétem; texty s daty jako datový list s razítkem verdiktu; každá položka má tagy): titulní strana a přehled debat (titulky z RSS zdrojů a podcastů podle období a váhy, data/hlasy-debaty.json), Ze Sněmovny (vystoupení členů zdravotního výboru na plénu ze stenoprotokolů, data/hlasy-projevy.json, sběrač ingest/fetchers/psp-projevy.js, workflow hlasy-projevy.yml; záznamy výboru z videoarchivu), Hlasy ze zdravotnictví (texty, ke kterým máme data; data/hlasy.json); vlastní čárové piktogramy, každý odkaz v nové záložce; src/hlasy.js, sběrač ingest/fetchers/hlasy.js, workflow hlasy.yml, metodika docs/metodika-barometr.md § 8
├── hlasy-tema.html             ← Sledované téma: `?tag=<id>` všechno k jednomu tagu na časové ose (titulky, texty s daty, vystoupení ve Sněmovně), `?osoba=<id>` totéž pro osobu, bez parametru rejstřík tagů, `?pohled=kdo-o-cem` matice členů výboru × témata; u tagu spis (indikátory, legislativa, body Sněmovny, naše články), odběr přes RSS z `/api/hlasy-feed` a odběr e-mailem (api/hlasy-odber.js: e-mail + tag v Neonu, dvojí potvrzení; denní rozesílka api/hlasy-odber-rozeslat.js přes Resend z Vercel Cronu; proměnné RESEND_API_KEY, HLASY_ODBER_FROM, HLASY_ODBER_SECRET, CRON_SECRET, migrace api/migrations/0003) (initTema, spisTagu a maticeTemat v src/hlasy.js; src/hlasy-feed.js + api/hlasy-feed.js)
├── hlasy-tyden.html            ← Týden v číslech: statická stránka s počty za sedm dní (titulky, zdroje, úřední deska, nejčastější kauzy a nemoci, vystoupení výboru na plénu), týden po týdnu; generuje scripts/build-hlasy-tyden.js (`npm run build:hlasy-tyden -- --do YYYY-MM-DD`) do data/hlasy-tyden.json; cituje z ní páteční video z novin (skill animovane-prispevky)
├── hlasy-snemovna.html         ← Ze Sněmovny po bodech pořadu: bez parametru rejstřík bodů za dva měsíce, `?bod=s38-b7` všechna vystoupení členů výboru k jednomu bodu (klicBodu a renderBodStranka v src/hlasy.js; hlasy.html ukazuje jen šest ukázek a rejstřík)
├── kauzy.html                  ← Kauzovník: kauzy a krize zdravotnictví od roku 1989 (filtry podle oblasti, desetiletí, výsledku a závažnosti; karta = shrnutí, systémová lekce, aktéři s procesním stavem a datem, časová osa, „co nevíme“, zdroje); data/kauzy.json, src/kauzy-engine.js (čisté funkce) + src/kauzy.js + src/kauzy.css, statický prerender scripts/build-kauzy.js (po změně dat VŽDY spustit). Jméno jen u pravomocně odsouzených — hlídá tests/kauzy.test.js; vazba na tagy Zdravotnictví dnes = pole hlasy_tagy
├── kurz.html                  ← Kurz „Jak funguje české zdravotnictví“ pro lidi z praxe: 16 modulů (počet se čte z dat; výklad se zdroji [n], klíčová čísla, omyly, případ z Kauzovníku, co s tím v praxi pro management / úřady / novináře, kvíz), `?m=<id>` = modul; první modul volně, další po přihlášení k newsletteru (/api/subscribe, zdroj „kurz“), odemčení a postup jen v localStorage; dárkový odkaz `kurz.html?darek=<kód>` odemkne vše bez e-mailu (kódy v `DARKOVE_KODY`, src/kurz-engine.js); odemčený modul se prochází po krocích (přehled → lekce → omyly, případ, praxe → kvíz; `?k=<krok>`, osnova vlevo, na mobilu lišta; `krokyModulu` v src/kurz-engine.js), v lekci jeden přehrávač se seznamem videí a pod ním text; klikací mapy: mapa kurzu na úvodu a mapa každého modulu na přehledu i v lekcích (`data/kurz-mapy.json`, src/kurz-mapa.js, každý uzel má doslovnou citaci z textu lekce, hlídá `validujMapu`); obrázky přímo v textu lekcí (grafy, schémata, organigramy, osy; `data/kurz-grafiky.json`, src/kurz-grafika.js, každé číslo obrázku stojí v textu téže lekce, hlídá `validujGrafiky`); videa k lekcím z `data/kurz-videa.json` (soubory ve Vercel Blob `hspa-kurz-videa`, scénáře a postup `social/reels/kurz/README.md`, styl rendereru `vyklad`); data/kurz.json, src/kurz.js + src/kurz-engine.js + src/kurz.css, testy tests/kurz.test.js; otevřené body k ověření docs/kurz-nejistoty.md; certifikáty (PDF po každém modulu a po celém kurzu), e-maily o postupu a až tři připomínky přes Brevo bez databáze: api/kurz-postup.js, api/kurz-certifikat.js, api/kurz-pripominky.js (Vercel Cron), api/_kurz.js + api/_kurz-certifikat.js, testy tests/kurz-certifikat.test.js, popis a proměnné docs/kurz-certifikaty.md; mezi lekcemi klikací odkazy (značka `{{id-modulu#lekce|text}}` v textu, `textSOdkazy`, `bezZnacek`; cíl hlídá `validujKurz`) a pojmy z glosáře (src/glossary-inline.js nad hotovým DOM); pod textem lekce výzvy „Vyzkoušejte si“ (`data/kurz-nastroje.json`, `validujNastroje`: cíl je veřejná stránka webu, ne srovnávač pod heslem) a laboratoře; úvod a závěr mimo moduly (`kurz.html?s=uvod`, `?s=zaver`) a cesty kurzem podle role (`data/kurz-ramec.json`, `validujRamec`: každá položka má doslovnou oporu v lekci a žádné nové číslo); mapa kurzu `MAPA_KURZU` v src/kurz-engine.js; 3D město na přehledu modulu Ochrana veřejného zdraví (`data/kurz-mesto.json`, src/kurz-mesto.js + src/kurz-mesto-scena.js, three.js v src/vendor/, načítá se líně); místa pro upoutávku a krátká videa modulů (`upoutavka`, `hacky[<id>]` v data/kurz-videa.json)
├── kurz-laborator.html        ← Laboratoře kurzu, samostatný vstup (laboratoře jsou v lekcích 3, 4 a 5 modulu Jak stát hlídá nákazy; `?lab=kurz-lab-sireni` | `kurz-lab-ohnisko` | `krizovy-stab`; noindex, mimo navigaci a sitemapu): Laboratoř šíření (posuvníky R0, podíl imunních, začátek a síla opatření, křivka v SVG, tři úlohy; model `src/kurz-lab-seir.js` přeložený z jádra Nedovařeného tapíra, shodu hlídá `tests/fixtures/kurz-lab-tapir.json`) a Laboratoř ohniska (Záhada z Oyster Bay po krocích vyšetřování z lekce, tabulka „kdo co jedl“ s podíly nemocných, uložení rozehrané hry). Do lekce se vkládají přes `labHtml(id)` a `wireLab(prvek, id)` ze `src/kurz-lab.js` (kód, data a styly se načtou až po kliknutí; návod v hlavičce souboru); čisté funkce `src/kurz-lab-engine.js`, rozhraní `src/kurz-lab-sireni.js` a `src/kurz-lab-ohnisko.js`, styly `src/kurz-lab.css`, data `data/kurz-laboratore.json` (`validujLaboratore`), testy `tests/kurz-lab.test.js`; postup jen v localStorage (`hspa-kurz-laboratore`), certifikát nepodmiňuje. Seznam `LABORATORE` zná i hry: `vlastniData` = data a testy má hra jinde a v data/kurz-laboratore.json jen prázdný záznam, `stranka` = hra běží na vlastní stránce a blok v lekci je jen odkaz
│   └── ?lab=krizovy-stab      ← Krizový štáb: hra ke kurzu, blok „Laboratoř“ v lekci 5 modulu „Jak stát hlídá nákazy“ (vlastní stránku nemá, druhý vstup je kurz-laborator.html?lab=krizovy-stab). 12 kol po 14 dnech v roli hlavního hygienika, dva scénáře (smyšlený respirační virus, silná chřipková sezona), opatření seřazená podle toho, kdo je smí nařídit (bez nařízení / krajská hygienická stanice / ministerstvo / vláda v nouzovém stavu / zákon), každé s právním základem a citací ze zakonyprolidi.cz; pět poradců s brífinky složenými ze stavu hry (žádná věta se ve hře neopakuje, poradci se střídají); závěr se srovnáním se třemi vzorovými hrami a „co z toho platí v českém systému“. Jádro src/kurz-stab-jadro.js (SEIR převzatý z Tapíra + všechna pravidla jako čisté funkce, seed), poradci src/kurz-stab-brifinky.js, rozhraní src/kurz-stab.js + src/kurz-stab.css, registrace mezi laboratoře src/kurz-stab-registrace.js, data data/kurz-stab.json + data/kurz-stab-brifinky.json, testy tests/kurz-stab.test.js (shoda s Tapírem, vyvážení v doložitelných řádech, právní úrovně, brífinky). Stav hry jen v localStorage (`hspa-kurz-stab`), certifikát nepodmiňuje; zvuk brífinků je VYPNUTÝ (`hlas.zaklad` = null, nahrávky nikdo neposlechl; manifest data/kurz-stab-hlas.json nese u každé věty namluvený text, přehrávač pustí jen větu se shodným textem, přepsané věty jsou ve `vyrazeno`); banka vět se upravuje ve scripts/build-kurz-stab-brifinky.mjs, ne v JSON
├── kurz-trasovani.html       ← Hra Trasování v městečku (laboratoř kurzu na samostatné stránce, noindex, mimo navigaci a sitemapu; vede na ni blok v lekci 3 modulu Jak stát hlídá nákazy přes `LABORATORE['kurz-trasovani'].stranka` a odkaz pod městem modulu 9, pole `hra` v data/kurz-mesto.json; certifikát nepodmiňuje): ohnisko smyšlené nemoci ve 3D městě rozšířeném z modulu 9; pravidla, šíření, bodování a vzorový řešitel src/kurz-trasovani-jadro.js, rozhraní src/kurz-trasovani.js (`trasovaniHtml`/`wireTrasovani`), scéna src/kurz-trasovani-scena.js + kurz-trasovani-stavebnice.js (three.js líně), 2D náhrada src/kurz-trasovani-mapa.js; data/kurz-trasovani.json, po změně dat nebo pravidel `node scripts/build-trasovani-pripady.mjs`; testy tests/kurz-trasovani.test.js; odkazy závěru hry na lekce (`LEKCE` v src/kurz-trasovani.js) hlídá test proti data/kurz.json
├── o-projektu.html             ← O projektu, metodika
├── newsletter.html             ← Newsletter: teaser, přihlášení k odběru (Brevo přes /api/subscribe), archiv minulých čísel z data/newsletter-log.json — src/newsletter-page.js
├── jak-funguje.html            ← Jak HSPA hodnocení funguje (vysvětlení)
├── model-systemu.html          ← Interaktivní kauzální mapa systému (páky, hrany, režim „Zatlačte na páku")
├── redakce.html                ← Redakční tým a procesy
├── pracovni-skupiny.html       ← Pracovní skupiny MZ (síť PPO, spojky, kalendář)
├── pracovni-skupina.html       ← Detail jedné skupiny (?id=...)
├── pracovni-osoba.html         ← Profil osoby (?id=...): členství + externí odkazy (Hlídač státu)
├── pracovni-osoby.html         ← Kdo je kdo: adresář osob + dvojrole (firmy dle rejstříku)
├── pracovni-ukoly.html         ← Dashboard úkolů z jednání orgánů MZ (hledání, termíny, časová osa)
├── vestniky-mz.html            ← Archiv obsahu Věstníků MZ 1998→ (fulltext, rok × kategorie, PDF odkazy)
├── ochrana-zdravi.html         ← Ochrana veřejného zdraví: respirační sezóna proti 25 letům (ARI/ILI), infekce z ISIN, koupací vody, hluk, riziková práce, vodovody a ČOV, matice krajů, krajské souvislosti s BH korekcí, „co stát nezveřejňuje“; src/ochrana-zdravi.js + .css; pruhy „Kam dál“ (lekce kurzu, indikátory, články podle linked_indicators) a 3D město z kurzu jako rozcestník: src/ochrana-zdravi-vazby.js + data/ochrana-zdravi-vazby.json, testy tests/ochrana-zdravi-vazby.test.js; data/ochrana-zdravi.json (npm run data:ochrana-zdravi, docs/ochrana-zdravi-zdroje.md)
├── zprava-mzd-*.html           ← Přepisy Týdenního monitoringu zdravotních hrozeb MZd (generuje scripts/build-zpravy-mzd.js z data/zpravy-mzd/*.json; fetcher ingest/fetchers/mzd_monitoring.js, workflow zpravy-mzd.yml každý pracovní den, PR třídy A se zmerguje sám; rozbor k číslu píše rutina, PROMPT_ROUTINE.md § 8.1a; odkazy na původní zdroje data/zpravy-mzd-zdroje.json); okénko „Co se děje“ nahoře na ochrana-zdravi.html čte rejstřík data/zpravy-mzd.json
├── indicator.html              ← Stránka jednoho indikátoru (?id=...)
├── 404.html
├── sw-pohotovosti.js           ← Service worker offline cache jen pro /pohotovost* (network-first, bílá listina cest)
├── dist-pohotovosti/           ← (gitignored) druhý výstup repa: samostatný web pohotovostí, `npm run build:pohotovosti-site` (PLAN-POHOTOVOSTI-DOMENA.md); nasazuje druhý Vercel projekt s doménou pohotovost.app; stránky podle města a typu staví scripts/pohotovosti-seo.js
│
├── src/                        ← Frontend ES modules (25 souborů, ~18 000 LOC)
│   ├── app.js                  ← Homepage (hub matrix, dimensions, podcasts, ticker)
│   ├── page-shared.js          ← Sdílené komponenty (nav, header, scroll, patička, pásek „Na kafe 50 Kč“ = Stripe Payment Link v KAFE_URL)
│   ├── clanky.js               ← Hub článků + auto-bootstrap AV pro clanek-*.html
│   ├── article-visuals.js      ← AV designsystem (timeline, bar, table, flow, counter)
│   ├── article-toc.js          ← Table of Contents na stránkách clanek-*.html
│   ├── article-share.js        ← Sdílecí pásek pod článkem (nativní share + intenty, bez cookies)
│   ├── newsletter-box.js       ← Přihláška k newsletteru uvnitř článků, na titulní straně a na poplatcích (texty nabídky: NABIDKA v newsletter-signup.js)
│   ├── glossary-inline.js      ← Inline rozbalovací definice termínů v textu
│   ├── glosar.js               ← Stránka glosáře (vyhledávání, abeceda)
│   ├── hspa-prehled.js         ← HSPA matrix renderer
│   ├── kraje.js + cz-map.js    ← Mapa krajů + krajský dashboard
│   ├── pojistenci.js           ← OIS 11-47 dashboard
│   ├── prevence.js             ← Prevence dashboard
│   ├── pohotovosti.js + pohotovosti-engine.js ← Pohotovosti (render + jádro: svátky, otevřeno teď, vzdálenost, rozcestník „Kam s tím?“, poradní linky ZZS, EN/UK, offline registrace)
│   ├── pohotovosti-shell.js    ← Odlehčený shell samostatného webu pohotovostí (v distu nahrazuje page-shared.js: bez navigace, newsletteru a popupů)
│   ├── strategies.js           ← Strategie + explainery
│   ├── explainers.js           ← Explainery (samostatné kontextové texty)
│   ├── explainer-policy-views.js, strategy-policy-views.js, strategy-links.js
│   ├── indicator.js            ← Detail indikátoru (?id=...)
│   ├── ppo.js + ppo-detail.js  ← Pracovní skupiny MZ (síť, spojky, heatmapa; detail)
│   ├── search.js               ← Globální fulltextové vyhledávání
│   ├── themes.js               ← Tematické linie
│   ├── redakce.js              ← Stránka redakce
│   ├── site-stats.js           ← Statistika hodnocení článků a pokrytí
│   ├── analytics.js            ← Plausible loader
│   ├── schema.js               ← JSON-LD structured data
│   └── styles.css              ← Veškeré CSS (~9 400 LOC, print, a11y, dark mode — tokenový přepínač)
│       + styles.min.css        ← Commitovaný minifikát — po úpravě styles.css VŽDY `npm run build:css`
│
├── data/
│   ├── indicators.json         ← Datový kontrakt HSPA (222 indikátorů: 150 HSPA + 72 monitoring)
│   ├── articles.json           ← Metadata 212+ článků (audit, rubric, tag, linked_indicators)
│   ├── glossary.json           ← 110 termínů (definice, odkazy)
│   ├── dimensions.json         ← 6 dimenzí kvality (přístupnost, efektivita, …)
│   ├── themes.json             ← 5 tematických linií (žít déle ve zdraví, najít nemoc dřív, …)
│   ├── strategies.json         ← Národní strategické dokumenty
│   ├── zdravi2035-plneni.json  ← Zdraví 2035 rozložené na 12 SC × 113 dílčích cílů × 68 indikátorů dokumentu, mapované na kontrakt (validate:plneni)
│   ├── plneni-*.json           ← Datasety plnění dalších strategií (onko-2030, kv-2035, amr, dusevni-zdravi, zdravi-2030, socialni-sluzby, socialni-sluzby-2016-2025) — stejné schéma, validate:plneni
│   ├── ltc-scenare.json        ← Parametry kalkulačky Kdo se o nás postará v roce 2035 (4 scénáře studie Deloitte pro APSS ČR, červen 2026, s citacemi stran; validuje tests/ltc-engine.test.js)
│   ├── pojistovny-hospodareni-rady.json ← Hodnocení MZ 2015–2024 po ZP (příjmy, náklady, provoz, rezervy, fond prevence, státní pojištěnci); stránka Peníze
│   ├── pojistovny-prerozdeleni.json ← Měsíční výběr a částka po přerozdělení po ZP od 1/2019 a relativní saldo přerozdělení (Peníze, přehled)
│   ├── pojistovny-segmenty.json ← Náklady podle segmentů po ZP 2015–2024 (Tabulka č. 3 a 3a Hodnocení MZ; Peníze)
│   ├── pojistovny-instituce.json ← Zákon, vznik, orgány bez jmen, aparát, dohled a limit provozu u 7 ZP (stránka Instituce)
│   ├── pojistovny-smluvni-programy.json ← Inventář smluvních programů pro poskytovatele, každý s citací a datem ověření (Instituce)
│   ├── pojistovny-dostupnost.json ← Co ZP publikují o dostupnosti a § 16 zák. 48/1997 Sb. (Instituce)
│   ├── pojistovny-prispevky.json ← Katalog příspěvků z fondu prevence 7 ZP na rok 2026 (částka, komu, podmínky, společné stropy; každá částka s url a doslovnou citací z webu ZP; stránka Příspěvky)
│   ├── pojistovny-zpravy-siti.json ← Zprávy o síti 2026 (§ 52a): 48 oborů × 7 ZP × ORP/okres/kraj — pracoviště, úvazky, pojištěnci, zájem o smlouvu; inventář náležitostí § 52a u všech 7 ZP; generuje ingest/transform_pojistovny_zpravy_siti.js z textu zpráv v ingest/manual/pojistovny/zpravy-o-siti-2026/
│   ├── pojistovny-zpravy-siti-registr.json + pojistovny-zpravy-siti-mista-<okres>.json + obce-uzemi.json ← Kontext ke zprávám o síti z registru ÚZIS: počet ambulantních míst poskytování po oborech a územích, seznamy míst po okresech (líný load) a převodník obec → ORP/okres pro sekci „Moje území“; generuje ingest/transform_pojistovny_zpravy_siti_registr.js (npm run data:pojistovny-zpravy-siti-registr)
│   ├── prilepky.json           ← Pozměňovací návrhy mimo původní předmět zákona ve zdravotnictví (generuje ingest/fetchers/psp_prilepky.js z otevřených dat Sněmovny; sekce 3 na legislativa.html, src/prilepky.js; validate:prilepky)
│   ├── hlasy-portrety.json + assets/hlasy/portrety/ ← Kreslené portréty členů Výboru pro zdravotnictví (oficiální fotografie z psp.cz překreslená filtrem na rytinu; předlohy ingest/fetchers/psp-fotky.js přes psp-probe.yml s fotky=ano, filtr scripts/build-hlasy-portrety.js); vlastní kresby témat, institucí a situací jsou v src/hlasy-kresby.js
│   ├── hlasy-hlasovani.json    ← Hlasování pléna k bodům, kde členové Výboru pro zdravotnictví vystoupili (název, výsledek, volba každého člena, odkaz na psp.cz; bez hodnocení). Generuje ingest/fetchers/psp-hlasovani.js z otevřených dat Sněmovny v rámci workflow hlasy-projevy.yml; sběrač data ověřuje sama o sebe a při neshodě nic nezapíše; metodika docs/metodika-barometr.md § 8.14
│   ├── hlasy-tagy.json         ← Slovník tagů pro Zdravotnictví dnes (96 tagů: kauzy, nemoci, témata, instituce, formy, úřední rutina; každý se vzory). Tagy přiřazuje mechanicky src/hlasy-tagy.js při sběru; nový tag = záznam do slovníku + `npm run data:hlasy-pretagovat` (bez sítě, platí zpětně); metodika docs/metodika-barometr.md § 8.12
│   ├── hlasy-projevy.json      ← Vystoupení členů Výboru pro zdravotnictví na plénu za posledních 60 dní (doslovný úryvek, bod pořadu, počet slov, odkaz do stenoprotokolu; generuje ingest/fetchers/psp-projevy.js z Actions, psp.cz je z prostředí agenta nedosažitelný; validate:hlasy)
│   ├── vybor-zaznamy.json + vybor-prepisy/ ← Záznamy Výboru pro zdravotnictví z videoarchivu Sněmovny (jen metadata a odkaz, zdroj VIDEO: KPS; ingest/fetchers/vybor-zaznamy.js) a strojové přepisy jednání (ingest/vybor-prepis.js, ElevenLabs Scribe, jména doplňuje člověk; workflow vybor-zaznamy.yml)
│   ├── explainers.json         ← Kontextové texty (politika, reformy, koncepty)
│   ├── prevention.json         ← Vakcinace + screeningy
│   ├── pohotovosti.json        ← 283 pohotovostí s ordinační dobou (VZP + NRPZS + 4 kraje) + 21 denních nemocničních ambulancí (ruční ověření + drift-check citátů při čtvrtletní obnově), online pohotovosti, poplatek, dojezdová analýza (souhrn), rozcestník, poradní linky ZZS, EN/UK
│   ├── dojezdy.json            ← Dojezdová mapa: vzdálenost každé obce k nejbližší otevřené LPS ve 3 referenčních časech (líný load)
│   ├── pohotovosti-okresy.json ← Manifest 75 generovaných okresních stránek pohotovost-*.html (sitemap + rozcestník)
│   ├── pohotovosti-site.json   ← Konfigurace samostatného webu pohotovostí (doména pohotovost.app, název, odkazy zpět na HSPA, Plausible)
│   ├── pohotovosti-seo.json    ← Rešerše hledaných dotazů (našeptávač, 10. 12. 2026) a seznam poptávaných měst bez pracoviště; vstup scripts/pohotovosti-seo.js
│   ├── okruhy.json             ← Sedm okruhů datové stránky (otázka, úvod bez čísel, 4 indikátory); stav.html, src/stav-okruhy.js
│   ├── pohotovosti-akutni.json ← Urgentní příjmy, akutní chirurgie a základny ZZS z NRPZS (líný load)
│   ├── obce-gps.json           ← Gazetteer 6 256 obcí ČR pro vyhledávání podle města
│   ├── regions.json            ← Krajská data (multi-dataset, v2 formát)
│   ├── pojistenci-d5-*.json    ← OIS 11-47 (ZP × kraj × okres)
│   ├── freshness.json          ← Stav čerstvosti dat na indikátor
│   ├── system-model.json       ← Model systému (uzly + kauzální hrany pro model-systemu.html)
│   ├── ppo.json + ppo-osoby.json + ppo-analyza/ ← Pracovní skupiny MZ (builder ingest/ppo/build-web.js z ingest/ppo/out/ + ingest/ppo/analyza/)
│   ├── claims.json             ← Registr kvantitativních tvrzení z článků (drift-check)
│   ├── evidence-audit.json     ← Registr evidence-auditu: studie (PMID/DOI) a verdikty k tvrzením článků a indikátorů (PROMPT_EVIDENCE_AUDIT.md)
│   ├── tags.json               ← Řízený slovník tagů článků + aliasy (validované)
│   ├── series.json             ← Registr článkových sérií (členství = zdroj pravdy)
│   ├── rubrics.json            ← 8 rubrik (primární osa článků, landing pages)
│   ├── search-index.json       ← Fulltextový index článků (build:search-index)
│   ├── cz-regions.geojson      ← GeoJSON krajů
│   └── snapshot-YYYY-MM-DD.json ← Denní snapshoty datového kontraktu
│
├── indicators/                 ← Metodické karty (1 JSON = 1 indikátor)
├── ingest/
│   ├── run.js                  ← Orchestrátor (spouštěn GitHub Actions)
│   ├── transform.js            ← Harmonizace + výpočet signálů
│   ├── transform_pojistenci_d5.js
│   ├── validate*.js            ← Validátory pro indikátory, strategie, explainery, prevenci
│   ├── verify-freshness.js     ← Detekce zastaralých dat
│   ├── fetchers/               ← ÚZIS, ČSÚ, OECD, Eurostat, SÚKL fetchery
│   ├── lib/                    ← HTTP, cache, JSON-stat, SDMX, CSV parsery
│   └── mapping/                ← Mapping tabulky (OECD kódy, ÚZIS kódy)
├── scripts/                    ← Pomocné skripty (generování thumbnails ap.)
└── tests/                      ← ~260 testů (node:test), pokrývá frontend, fetchery, transform
```

## Datový tok

```
GitHub Actions (kvartálně, 1. den čtvrtletí 06:00 UTC)
  ↓ npm run ingest
ingest/fetchers/* → ingest/cache/*
  ↓ npm run transform
data/indicators.json + data/snapshot-YYYY-MM-DD.json
  ↓ git commit + push
Vercel auto-deploy → CDN → uživatel
```

## Datový kontrakt (`data/indicators.json`)

Frontend čte **pouze** tento soubor pro indikátorová data — nezná ÚZIS, ČSÚ ani OECD.

```json
{
  "version": "1.0",
  "generated_at": "2026-05-05T06:00:00Z",
  "indicators": [{
    "id": "nadeje_doziti_total",
    "name": "Naděje dožití při narození",
    "area": "Výsledky",           // Výsledky | Výstupy | Procesy | Struktury
    "domain": "Zdravotní stav",
    "subdomain": "Doba dožití",
    "value": 79.9,
    "unit": "let",
    "year": 2024,
    "trend": [{"year": 2022, "value": 79.5}],
    "benchmark": {"oecd": 81.1, "eu": 80.9},
    "signal": "warn",             // good | warn | bad | neutral
    "direction": "higher_is_better",
    "source": {"name": "ČSÚ", "url": "...", "fetched_at": "...", "origin": "seed|live"},
    "method_card_url": "indicators/nadeje_doziti_total.json"
  }]
}
```

Detailní schémata všech `data/*.json` viz [`docs/data-model.md`](../docs/data-model.md).

## Klíčové příkazy

```bash
npm test                  # Spustí všechny testy (~260)
npm run build:css         # Minifikace styles.css → styles.min.css (NUTNÉ po každé úpravě CSS — hlídá test)
npm run build:generated   # Přegeneruje VŠECHNY generované artefakty (po každém merge/rebase)
npm run setup:git         # Merge driver pro generované soubory (běží i sám po `npm install`)
npm run validate:all      # Validuje indicators + strategies + explainers + prevention
npm run pr:gate -- --base origin/main   # Třída PR (A/B/C) podle GOVERNANCE.md § 3 — co smí zmergovat editor a co čeká na vydavatele
npm run ai:provoz -- check              # Kill switch: exit 1 = provoz pozastaveno, nic nepublikovat ani nemergovat
npm run data:prooperovanost # Prooperovanost slinivky a plic z otevřených dat ÚZIS: stažení (~85 MB), výpočet v Pythonu, deset kol kontroly, zápis do indikátorů, krajů a článků
npm run audit:vypocty     # Odkud jsou čísla na webu: skript, opis, dluh → docs/audit-vypocty.md
npm run validate:pojistovny # Dataset Srovnávače pojišťoven (součást validate:all)
npm run validate:prilepky # Dataset pozměňovacích návrhů mimo předmět zákona (součást validate:all)
npm run data:ochrana-zdravi # Geoportál MZd (koupací vody, ARI/ILI, hlukové mapy) + ISIN + KAPR + NRNP + ČSÚ vodovody → data/ochrana-zdravi-extrakty.json, data/ochrana-zdravi.json, regions.json, indicators.json (~30 s)
npm run data:zpravy-mzd   # Týdenní monitoring zdravotních hrozeb MZd: WordPress REST mzd.gov.cz → PDF → pdftohtml -xml → data/zpravy-mzd/*.json + zprava-mzd-*.html + data/zpravy-mzd.json (jen stránky: npm run build:zpravy-mzd)
npm run transform:zpravy-mzd # Znovu převede stažená čísla bulletinu MZd z PDF v cache (bez sítě) a přestaví stránky; po úpravě převodníku
npm run verify:zpravy-mzd-zdroje # Ověří, že odkazy v data/zpravy-mzd-zdroje.json (původní zdroje a zpravodajství k tématům bulletinu) pořád žijí
npm run data:prilepky    # Odchytávač: otevřená data Sněmovny → data/prilepky.json (psp.cz jde jen z GitHub Actions; denní běh = workflow prilepky.yml)
node ingest/verify-pojistovny-prispevky.js # Znovu stáhne weby ZP a ověří, že citace u každé částky v data/pojistovny-prispevky.json na stránce pořád je (~3 min; drift = přeověřit příspěvek)
npm run audit:pojistovny-uplnost # Má každá ze 7 ZP ve srovnávači stejná data? Tabulka dataset × pojišťovna a seznam mezer (údaj = to, co má vyplněné aspoň polovina ZP)
npm run data:pojistovny-zpravy-siti # Zprávy o síti (§ 52a): stáhne PDF/XLSX z webů ZP, převede na text (pdftotext), snímek Power BI ZP MV (Playwright) a sestaví data/pojistovny-zpravy-siti.json; jen přepočet nad uloženým textem = npm run transform:pojistovny-zpravy-siti
npm run data:pojistovny-zpravy-siti-registr # Registr ÚZIS (NRPZS) + číselník IČZ + vazba ČSÚ obec–ORP → data/pojistovny-zpravy-siti-registr.json, data/pojistovny-zpravy-siti-mista-<okres>.json, data/obce-uzemi.json (stahuje ~100 MB do ingest/cache)
npm run data:pojistovny-mz # Hodnocení MZ 2015–2024 + měsíční přerozdělení → data/pojistovny-{hospodareni-rady,prerozdeleni,segmenty}.json (stahuje z MZ; roční běh = workflow pojistovny-mz.yml)
npm run validate:evidence # Registr evidence-auditu (studie k tvrzením článků a indikátorů)
npm run evidence:queue    # Fronta evidence-auditu (--status | --batch --articles 12 --indicators 8 | --hash soubor)
npm run data:pohotovosti  # Celá pipeline pohotovostí (NRPZS + VZP + kraje → data/pohotovosti.json, ~10 min)
npm run scan:ambulance-hodiny # Projde weby nemocnic a najde KANDIDÁTY na provozní dobu denních ambulancí (~10 min, nepublikuje se)
npm run verify:ambulance-drift # Ověří, že citáty u denních ambulancí jsou pořád na webech nemocnic (kvartálně v cronu; drift = přeověřit)
npm run build:pohotovosti-okresy # Přegeneruje okresní stránky pohotovost-*.html z data/pohotovosti.json (přepisuje jen změněné)
npm run build:pohotovosti-site   # Sestaví samostatný web pohotovostí do dist-pohotovosti/ (druhý Vercel projekt, PLAN-POHOTOVOSTI-DOMENA.md)
npm run verify:freshness  # Kontrola stáří dat (warn > 7 dní, fail > 30 dní)
npm run ingest            # Spustí celý ingest pipeline (seed v dev prostředí)
npm run transform         # Jen transform krok
npm run serve             # Lokální HTTP server
```

## Generované artefakty (nekonfliktní merge)

Čtyři commitnuté soubory se negenerují ručně — vznikají z ostatního obsahu repa:

| Soubor | Builder |
|---|---|
| `data/search-index.json` | `npm run build:search-index` |
| `data/diagnoza-index.json` | `npm run build:diagnoza` |
| `data/souvislosti.json` | `npm run build:souvislosti` |
| `src/styles.min.css` | `npm run build:css` |

### 🚫 V PR je NEcommituj

**Obsahový PR tyhle čtyři soubory nemění.** Neupravuj je ručně, nespouštěj kvůli
nim `build:generated` před commitem a nedávej je do `git add`. Když omylem
skončí v diffu, vyndej je:

```bash
git checkout origin/main -- \
  05_M1_Starter/data/search-index.json \
  05_M1_Starter/data/diagnoza-index.json \
  05_M1_Starter/data/souvislosti.json \
  05_M1_Starter/src/styles.min.css
```

Regeneraci obstará až `.github/workflows/regenerate-artifacts.yml` nad
zmergovaným mainem a výsledek commitne bot.

**Proč:** přepisoval je skoro každý PR i cron, takže se dvě větve na nich potkaly
prakticky vždycky. Kořenový `.gitattributes` je značí `merge=generated`, což
spraví **lokální** rebase — ale **GitHub merge drivery neumí**. Server-side merge
je ignoruje, hlásí konflikt a zablokuje tlačítko, i když `git rebase` na stroji
proběhne bez jediného zásahu. Jediná cesta, jak to odstranit úplně, je nemít ty
soubory v diffu.

`.gitattributes` zůstává jako pojistka pro cesty, které je měnit musí (publikační
cron commituje `search-index.json` přímo na main).

**Testy tím netrpí.** `deploy-check.yml` i `visual-a11y.yml` pouštějí
`build:generated` v runneru před testy, takže drift testy běží nad čerstvým
výstupem a rozbitý builder shodí CI stejně jako dřív. Commit z toho nevzniká.

**Lokálně** po změně obsahu drift testy selžou (artefakty jsou zastaralé) —
`npm run build:generated` je srovná, jen ten výsledek necommituj.

⚠️ Do `merge=generated` patří JEN artefakty, které `build:generated` umí
přegenerovat offline a deterministicky. Nikdy tam nedávej něco taženého ze
sítě (`data/kolonoskopie.json`) — tiché převzetí jedné strany by ztratilo data.

## Stav (květen 2026)

Milníky M1–M11 (datový pipeline, frontend, deploy, CI gate) jsou kompletní.
Aktuálně běží další vlny vývoje:

| Vlna | Stav |
|---|---|
| M1–M11 · ingest pipeline + frontend + deploy | ✅ historie |
| Articles audit & metadata systém | ✅ probíhá kontinuálně |
| Article Visuals designsystem (AV) | ✅ |
| Homepage redesign (hub matrix, dimensions, podcasts) | ✅ |
| Glossary inline rozbalování | ✅ |
| Tematické linie (8 linií) | ✅ |
| Krajský dashboard + OIS 11-47 pojištěnci | ✅ |
| Animation system (count-up, bar fill, IntersectionObserver) | ✅ |
| Brand mark „HSPA Kompas" (logo, favicon, cover, pattern) | ✅ |
| Pohotovosti — celostátní vyhledávání „kde má teď otevřeno" | ✅ |
| Pohotovosti — denní nemocniční ambulance, online pohotovosti, „než vyrazíte" | ✅ |
| Pohotovosti — dojezdová analýza bílých míst, drift-check citátů, 75 okresních stránek | ✅ |
| Zdraví 2035 — plnění strategie po kapitolách a úkolech provázané s indikátory | ✅ |

## Brand — HSPA Kompas

Stálý grafický prvek webu (přístroj orientace: stupnice měří, střelka ukazuje
směr, červený hrot = aktuální směr systému). **Propisuje se automaticky — při
tvorbě nové stránky/článku/coveru ho neřešíš ručně:**

- **Logo + favicon** injektuje `renderBrandMark()` v `src/page-shared.js` na každé
  stránce (přes `renderModuleNav`). Markup `.brand` v HTML needituješ.
- **Cover obrázky** dostávají kompas z `brandCompass()` v
  `ingest/scripts/generate-article-cover.js` (všech 6 stylů) — nový cover ho má sám.
- **Kanonické assety**: `05_M1_Starter/assets/brand/` (PNG generuje
  `node scripts/generate-brand-assets.js`).
- **Pravidla a varianty**: [`docs/visual-components.md`](docs/visual-components.md) §0.
  Závazné pravidlo: červená patří JEN hrotu střelky, zbytek je inkoust.

## Pravidla pro rozšiřování

### Čísla počítá skript, nikdy model
Každé číslo vzniklé výpočtem (součet, podíl, průměr, přepočet, standardizace) spočítal skript uložený
v repu. Model píše skript a vysvětluje výsledek, sám nepočítá: velká data se mu do kontextu nevejdou
a chybu by nikdo nezopakoval. Nové výpočty: `05_M1_Starter/ingest/vypocty/<id>/` (zadání, otisk vstupu,
výpočet v Pythonu, druhý nezávislý přepočet, protokol), postup [`ingest/vypocty/README.md`](05_M1_Starter/ingest/vypocty/README.md).
Původ všech čísel a dluhy: [`docs/audit-vypocty.md`](docs/audit-vypocty.md), hlídá `tests/vypocty.test.js`.

### Přidat nový indikátor
1. Vytvoř `indicators/{id}.json` (metodická karta) — viz existující karty pro strukturu
2. Přidej seed záznam do `data/indicators.json` (pro dev bez síťového přístupu)
3. Případně přidej mapping do `ingest/mapping/oecd_codes.json` nebo `uzis_codes.json`
4. Spusť `npm test` — test "Každý indikátor v data/indicators.json má odpovídající metodickou kartu" musí projít

### Přidat nový fetcher
1. Vytvoř `ingest/fetchers/{source}.js` — viz existující fetchery
2. Exportuj `async function fetch{Source}(opts)` s parametrem `force`
3. Zaregistruj v `ingest/run.js`
4. Napiš test do `tests/{source}.test.js`

### Přidat nový článek
1. Vytvoř `clanek-{slug}.html` podle vzoru existujících článků (article-page layout)
2. Přidej záznam do `data/articles.json` (slug, title, audit-status, topics, linked_indicators)
3. Použij Article Visuals komponenty (`.av-*`) — viz `docs/visual-components.md`
4. Pro draft uveď `"published": false` v `articles.json`

## Signal logika

```javascript
computeSignal(value, benchmark, direction, thresholds)
// direction: 'higher_is_better' | 'lower_is_better' | 'context_dependent'
// thresholds: { good: 2, warn: 5 }  (v %)
// good:    adjusted diff > +good %
// warn:    -warn % ≤ adjusted diff ≤ +good %
// bad:     adjusted diff < -warn %
// neutral: chybí benchmark nebo direction = context_dependent
```

## Audit metadata (článků)

Každý článek má v `data/articles.json` `audit-status`:

| Status | Význam |
|---|---|
| `verified` | obsah ověřen redakcí, čísla zkontrolována, zdroje doplněny |
| `review-pending` | nový/upravený článek, čeká na ověření |
| `partial` | částečně ověřeno (např. text OK, čísla čekají na update) |
| `flagged` | nalezený problém (chybné číslo, zastaralý zdroj) → blocking |
| `draft-flagged` | rozpracovaný draft s otevřenými problémy |

Banner se zobrazuje v hlavičce článku, pokud status není `verified`.

## Publikační pravidla

### Kdy se článek zobrazí v UI

`isArticleVisible(article)` v `src/page-shared.js` rozhoduje o viditelnosti
napříč všemi pohledy (hub `clanky.html`, homepage `index.html`, indicator
detail, prevence, themes, search). Pravidla:

1. **`published === false`** → vždy skrytý (draft jen pro redakci).
2. **`date` (YYYY-MM-DD) v budoucnu** → skrytý (čeká na release den).
3. **`date` dnes, ale teprve před 06:00 lokálního času** → skrytý (vychází v 6:00 ráno).
4. **`date` v minulosti nebo dnes ≥ 06:00** → viditelný.

Pravidlo „v 6:00 ráno" zajišťuje, že nově publikovaný článek se zobrazí
najednou napříč všemi konzumenty (homepage hero, articles hub, related links
na indikátoru) ve stejný okamžik — předvídatelně pro čtenáře, redakci
i analytiku. Když cron pipeline ráno commitne nová data a Vercel rebuild
proběhne před 06:00, čtenáři zaregistrují nové články přesně v 6:00.

### Publikační hygiena — co NESMÍ být v publikovaném článku

Validátor `ingest/validate-articles.js` (`npm run validate:articles`,
součást `npm run validate:all`) kontroluje:

1. **Audit-status ↔ published konzistence**: článek s `audit-status: draft`,
   `flagged` nebo `draft-flagged` v HTML metadata MUSÍ mít `published: false`
   v `articles.json`.
2. **Redakční bannery v publikovaných článcích**:
   - Inline `<p style="background:#fff7e6...">` s "Status:" → fail
   - Texty obsahující „pracovní draft", „auditní revizi", „TODO/XXX/FIXME"
     v `<header class="article-header">` → fail
   - `<aside class="article-review-banner">` v publikovaném článku → fail.
     Tento banner je interní procesní poznámka (status revize, „vytvořeno
     daily routine", „čeká na ruční schválení") a NEPATŘÍ do publikovaného
     textu. V draftu je tolerován (jen varování) — musí být odstraněn před
     publikací.
3. **Drafty mají varování** (ne fail), pokud zůstanou `published: false`.

### Životní cyklus článku

1. **Draft**: HTML soubor `clanek-{slug}.html` + `data/articles.json` záznam
   s `published: false` a `audit-status: draft`. Viditelný jen v `redakce.html`.
2. **Audit**: detailní seznam změn z auditní revize PATŘÍ DO
   `<!-- HTML komentáře -->` (blok `audit:` v hlavičce souboru), NE do
   viditelného textu. Žádné `<aside class="article-review-banner">`,
   žádné inline „Status:" bannery — čtenář publikovaného článku nemá
   vidět redakční proces.
3. **Schválení**: `audit-status` → `verified` (nebo `review-pending`/`partial`
   pokud redakce publikuje s vědomím otevřených bodů — ale BEZ viditelného
   banneru). `published: true` se nastaví společně s konečným `date`.
4. **Release**: o 06:00 lokálního času v `date` se článek automaticky zobrazí
   napříč webem. GitHub Actions cron 06:00 UTC + Vercel rebuild zajistí, že
   `data/articles.json` je v ten okamžik aktuální.

### Publikační fronta — výběr článku dne

Cron `scripts/publish-scheduled.js` (`.github/workflows/publish-articles.yml`,
03:17 UTC, záchranný běh 09:47 UTC) publikuje **jeden článek denně; když je ve frontě víc než
5 připravených článků, vyjde přebytek, nejvýš 3 denně** (`dailyQuota`: 15 ve frontě → 3 denně,
7 → 2, 6 a méně → 1). Fronta se tak sama stahuje zpátky na 5 a články v ní nevisí týdny.
Záchranný běh jen doplní dnešní kvótu. Ruční spuštění (*Run workflow*) má volbu `pocet`:
`auto`, číslo, nebo `vse` = všechny připravené najednou. Každý běh projde všechny
připravené články (včetně nově přidaných) a pořadí určí podle pravidla:

1. **Aktuálnost má přednost** — má-li některý kandidát pole `topical_until`
   (datum, do kdy je téma aktuální), vyhrává ten s **nejbližším** `topical_until`.
   Pole nastav u článků vázaných na událost/termín (novela, akce, výročí).
2. **Jinak nejdéle připravený** — vyhrává článek s nejstarším `ready_since`.
   `ready_since` se orazítkuje automaticky v den, kdy článek poprvé projde
   review holdem (stane se publikovatelným) — redakce ho needituje ručně. Seed
   z `date` vzniku (v minulosti), jinak dnešek → nejstarší drafty jdou ven dřív.
3. `scheduled_for` funguje jako **„ne dřív než"** — článek se nepublikuje
   před tímto datem; prázdné pole = může jít ven hned.

**Co je „připravené" (politika fronty).** Fronta stojí na pravidle „co je
připraveno, jde ven": běžný `draft` z rutiny je obsahově hotový a
cron ho **smí automaticky publikovat**. Zadrží se jen články se skutečným
problémem — `audit-status` `flagged` / `draft-flagged` / `needs-rewrite`,
`_review_note` v `articles.json`, nebo **viditelný blokátor** v HTML (`(DRAFT)`
v `<title>`, `draft` v `article-meta-date`, `<aside class="article-review-banner">`).
Publikovatelné statusy: `draft`, `review-pending`, `partial`, `verified`.

**Povýšení při publikaci.** Vybraný `draft` se v okamžiku publikace automaticky
povýší na `review-pending` (`promoteStatusForPublish`) — publikovaný článek tak
**nikdy nenese status `draft`** (invariant validátoru `validate-articles.js`) a
čtenář vidí férový banner „čeká na ověření". HTML se srovná na `robots: index,
follow` (`applyPublishToHtml`). Redakce článek dodatečně povýší na `verified`
plným auditem.

Publikovaný článek dostane `date` = den publikace (zobrazí se s aktuálním
datem a uplatní se pravidlo viditelnosti v 06:00). Rozhodování při shodě:
`ready_since` → `scheduled_for` → `slug`.

**Redakční číslo `number` přiděluje také až publikace** (`assignPublicationNumber`).
Draft ani PR ho nenastavuje. Dokud si ho bral každý draft jako `max+1`, dva PR
z jedné noci si sáhly pro totéž číslo a kolidovaly na stejném řádku
`articles.json` — první šel zmergovat, druhý spadl do konfliktu, a po „vezmi
obojí" zůstaly dva články se stejným číslem (v korpusu jich takhle bylo 18,
než to validátor začal hlídat). Publikace je sériová, takže tam kolize nastat
nemůže. `validate:articles` odmítne duplicitu i publikovaný článek bez čísla.

**Počty indikátorů ve statickém HTML se ručně nebumpují.** `data-stat` spany
nesou jen zaokrouhlenou formulaci („kolem 190"), přesnou hodnotu doplní za běhu
`src/site-stats.js`. Dřív musel každý PR s novým indikátorem přepsat 191→192
v deseti místech napříč čtyřmi soubory; dva takové PR kolidovaly a při sériovém
merge vznikl špatný součet. Hlídá `tests/site-stats-fallbacks.test.js` —
přesné číslo ve fallbacku neprojde, a zaokrouhlení nesmí utéct od skutečnosti.

## Deploy (Vercel)

- **Root Directory:** `05_M1_Starter`
- **Framework Preset:** Other (statický web)
- **Build Command:** *(prázdné)*
- Po každém push do `main` Vercel automaticky rebuildne
- GitHub Actions cron (kvartálně, 1. den čtvrtletí 06:00 UTC) commituje čerstvá data → Vercel rebuild

## Bezpečnostní pravidla

- Všechna data jsou agregovaná — žádné PII
- `User-Agent: ZdraveCesko-HSPA/1.0` ve všech HTTP požadavcích
- Cron nejvýše jednou denně (rate limit ÚZIS); datový refresh běží kvartálně (1. den čtvrtletí), denně jen monitoring legislativy a publikační fronta
- Žádné API klíče — vše veřejné zdroje

## Další dokumentace

### Helper docs (orientation, doporučeno přečíst v každé nové session)

- [`docs/quickref.md`](docs/quickref.md) — cheatsheet: kde co je, příkazy, datový kontrakt, stavová matice
- [`docs/workflows.md`](docs/workflows.md) — playbooky: nový indikátor, článek, strategie, explainer, menu, cover, fetcher
- [`docs/conventions.md`](docs/conventions.md) — editorial + code konvence, audit lifecycle, sourcing, CSS namespacing
- [`docs/decisions-log.md`](docs/decisions-log.md) — strategická rozhodnutí, odstranění a opravy (co nevracet zpět!)
- [`docs/traps.md`](docs/traps.md) — známé pasti: JSON escaping, schema, test failures, recovery patterns

### Deep reference (otevřít při konkrétní práci)

- [`docs/site-architecture.md`](docs/site-architecture.md) — sitemap, per-page popis, JS moduly map
- [`docs/visual-components.md`](docs/visual-components.md) — AV designsystem + UI komponenty (hub matrix, scorecard, finance donut…)
- [`docs/data-model.md`](docs/data-model.md) — schémata všech JSON datasetů a jejich vztahy
- [`docs/taxonomy-decision.md`](docs/taxonomy-decision.md) — taxonomie HSPA framework
- [`docs/plan-dohodovaci-rizeni.md`](docs/plan-dohodovaci-rizeni.md), [`docs/nzip-dohodovaci-rizeni-katalog.md`](docs/nzip-dohodovaci-rizeni-katalog.md) — dohodovací řízení detail

### Living docs (aktuální plány a backlog)

- [`05_M1_Starter/PLAN-PRACE.md`](05_M1_Starter/PLAN-PRACE.md) — kompletní audit kódu/backlogu/automatizací + sada úkolů U1–U30 pro další vývoj (vstupní bod pro novou session bez konkrétního zadání)
- [`05_M1_Starter/PLAN-KVALITA-PECE.md`](05_M1_Starter/PLAN-KVALITA-PECE.md) — plán implementace Kvality péče (PUK + INDIKO)
- [`05_M1_Starter/PLAN-SYSTEM-MODEL.md`](05_M1_Starter/PLAN-SYSTEM-MODEL.md) — plán stránky Model systému (`model-systemu.html` + `data/system-model.json`): kauzální graf pák a vazeb
- [`05_M1_Starter/PLAN-CLAIMS.md`](05_M1_Starter/PLAN-CLAIMS.md) — plán registru tvrzení (`data/claims.json`): samo-verifikující se korpus, automatická detekce driftu
- [`05_M1_Starter/PLAN-TRI-ZIDLE.md`](05_M1_Starter/PLAN-TRI-ZIDLE.md) — plán herní trilogie „Tři židle" (ministr → ředitel nemocnice → pacient/lékař + perspektivy na Modelu systému)
- [`05_M1_Starter/PLAN-PREHLEDNOST-OBJEVITELNOST.md`](05_M1_Starter/PLAN-PREHLEDNOST-OBJEVITELNOST.md) — plán přehlednosti a objevitelnosti článků (212+ článků: mobilní vyhledávání, taxonomie, kolekce/série, rubriky jako landing pages, fulltext index); **vstupní bod pro práci na navigaci a vyhledávání**
- [`05_M1_Starter/PLAN-KRAJE-GRANULARITA.md`](05_M1_Starter/PLAN-KRAJE-GRANULARITA.md) — audit okresní/obecní granularity krajského dashboardu (42 datasetů, ČSÚ open-data API, okresní drill-down); **vstupní bod pro prohlubování krajských dat**
- [`05_M1_Starter/PLAN-POHOTOVOSTI-DOMENA.md`](05_M1_Starter/PLAN-POHOTOVOSTI-DOMENA.md) — samostatná doména pro pohotovosti jako druhý výstup repa (`npm run build:pohotovosti-site` → `dist-pohotovosti/`, odlehčený shell `src/pohotovosti-shell.js`, konfigurace `data/pohotovosti-site.json`); doména **pohotovost.app**, stránky podle města a typu z rešerše hledaných dotazů (`scripts/pohotovosti-seo.js`, `data/pohotovosti-seo.json`, § Klíčová slova a stavba stránek); **web běží na pohotovost.app (Vercel projekt `pohotovost-app`), staré adresy HSPA přesměrovává 301 `vercel.json`; zbývá Plausible a Search Console**
- [`05_M1_Starter/PLAN-SROVNAVAC-POJISTOVEN.md`](05_M1_Starter/PLAN-SROVNAVAC-POJISTOVEN.md) — Srovnávač zdravotních pojišťoven (`pojistovny.html`, od 21. 11. 2026 znovu pod heslem): diagnóza grafů, koncept „Moje pojišťovna“ (jedna validovaná paleta ZP, emphasis místo rainbow, rozklikávací vysvětlivky), primitivy `src/zp-viz.js`, dotazníky na Neonu, balíčky P0–P5 s třídou PR a agentem; navazuje na `09_Srovnavac_pojistoven_plan.md` a `docs/metodika-srovnavac-pojistoven.md`; **vstupní bod pro práci na srovnávači**
- [`05_M1_Starter/PLAN-SROVNAVAC-ANALYTIK.md`](05_M1_Starter/PLAN-SROVNAVAC-ANALYTIK.md) — Srovnávač pojišťoven, pohled analytika: co jde postavit z veřejných dat MZ (Hodnocení systému v.z.p. 2015–2024 jako XLSX, měsíční výběr pojistného od 2019) bez součinnosti pojišťoven — podstránka Peníze (přerozdělení: kdo platí a kdo bere, hospodaření 2015–2024, náklady podle segmentů), Instituce (zákon, orgány, zaměstnanci, smluvní programy, co ZP publikují o dostupnosti), profil `pojistovna.html?zp=`, export CSV, „Porovnat s“, přepínač roku; balíčky A0–A5 s třídou PR, § 5 = co veřejně není a řeší se dotazem; stav 3. 11. 2026: A0–A5.1 implementováno, viz § 8 Stav; **vstupní bod pro analytické rozšíření srovnávače**
- [`docs/pojistovny-indikatory.md`](docs/pojistovny-indikatory.md) — inventář indikátorů a datasetů o zdravotních pojišťovnách: které údaje ukazují, kdo je u koho pojištěn (OIS 11-47, MZ Hodnocení v.z.p., VZ, ZPP, přerozdělení), co v repu je a chybí, návrh per-ZP indikátorů; vstup pro P5.5 srovnávače
- [`05_M1_Starter/PLAN-ONKO.md`](05_M1_Starter/PLAN-ONKO.md) — návrh sekce „Rakovina: co teď" (`rakovina.html` + `data/onko-navigace.json`): systémová osa nad klinickou `cesta-pacienta.html` — kam patřím, nárok a § 16, na co se ptát, čemu věřit; **čeká na schválení vlastníkem**
- [`05_M1_Starter/PLAN-PORODNI-ASISTENCE-06211.md`](05_M1_Starter/PLAN-PORODNI-ASISTENCE-06211.md) — analýza dat ÚZIS o poporodních návštěvách porodní asistentky (výkon 06211, 2025 Q1 – 2026 Q2, kraj × pojišťovna; data `ingest/manual/uzis-06211/`) a návrh prezentace: 2 indikátory + krajský dataset + per-ZP řez, série 4 článků „Šestinedělí v datech“, doplňující dotaz na ÚZIS; **čeká na schválení vlastníkem**
- [`05_M1_Starter/PLAN-HLASY-VYBOR.md`](05_M1_Starter/PLAN-HLASY-VYBOR.md) — přepis jednání Výboru pro zdravotnictví: sonda psp.cz a videoarchivu, rozhodnutí vydavatele z 3. 12. 2026 jít přes videoarchiv, rutina seznam záznamů → přepis ElevenLabs → ověřené citace do Hlasů; § 8 = aktuální stav; **zbývá klíč ELEVENLABS_API_KEY, zkušební přepis a rozhodnutí o zveřejnění plného přepisu**
- [`05_M1_Starter/PLAN-PRILEPKY.md`](05_M1_Starter/PLAN-PRILEPKY.md) — odchytávač pozměňovacích návrhů mimo předmět zákona (zdravotnický zákon vložený do cizího tisku a naopak): výsledky sondy psp.cz, metodika bez jazykového modelu, limity, workflow `prilepky.yml`; § 7 = návrh registru raných signálů, **čeká na rozhodnutí vydavatele**
- [`docs/datove-zdroje-reserse-2026-12.md`](docs/datove-zdroje-reserse-2026-12.md) — rešerše nových datových zdrojů (ÚZIS, ČSÚ, kraje a města, OECD, Eurostat, ECDC, KZP) s dotazy, ověřením a pořadím; **vstupní bod pro výběr nových indikátorů**
- [`BACKLOG.md`](BACKLOG.md) — backlog (historický; aktuální vstupní bod je PLAN-PRACE.md)
- [`05_M1_Starter/PLAN-VERIFIKACE-INDIKATORU.md`](05_M1_Starter/PLAN-VERIFIKACE-INDIKATORU.md) — plán přepnutí indikátorů z „Ilustrativní" na „Ověřeno" (živé zdroje po dávkách); **samostatný vstupní bod pro tu práci**
- [`05_M1_Starter/PLAN-DATA-NZIP-LIVE.md`](05_M1_Starter/PLAN-DATA-NZIP-LIVE.md) — NZIP/ÚZIS větev verifikace: živé indikátory z „Datového zpravodajství" + doplnění datasetů ke článkům, s **povinným ověřovacím protokolem dat** (kojení-proof); **samostatný vstupní bod pro tu práci**
- [`STATUS_AUDIT_2026-05-18.md`](STATUS_AUDIT_2026-05-18.md) — historický audit stavu
- [`PROMPT_ROUTINE.md`](PROMPT_ROUTINE.md) — **jediná rutina agenta** (jeden běh denně, jeden soubor, nejvýš jeden PR a jedna issue za běh, report = tělo PR, žádné soubory za běh v repu): discovery → 1 článek (routing vč. evergreen backlogu a kadenční pojistky), legislativa + Barometr (VeKLEP, `plan_items`, Ověřovna), údržba korpusu (auto-fix denně, obsahové revize jen v kvartálním okně 2.–8. den čtvrtletí), nový indikátor (pondělí / reaktivně), videa dne (blok V: mluvený dialog „Kompík a Florence“ / s hostem + sólo Kompík/Florence podle skillu `animovane-prispevky`, hlasy, hudba a efekty z ElevenLabs), fronta Bufferu jen z videí (do 10/kanál, žádné obrázkové karty ani Story), newsletter (pátek kontrola, fallback), Týdny zdraví (draft 42 dní dopředu), evidence-audit (neděle 6 + 4), nezávislý audit A–F. Konektory `PubMed`, `Consensus`, `hlidac_statu`, `Buffer`, `Brevo`, `ElevenLabs`; nastavení Routine viz `docs/scheduled-sessions.md`. Nahradila rutiny denní, noční, indikátorovou, sociální, newsletterovou a Týdnů zdraví (2026-09-13)
- [`05_M1_Starter/PROMPT_EVIDENCE_AUDIT.md`](05_M1_Starter/PROMPT_EVIDENCE_AUDIT.md) — evidence-audit: ověření všech článků a indikátorů proti recenzované literatuře (PubMed ověřuje, Consensus hledá); orchestrace `.claude/workflows/evidence-audit.js` (Sonnet rešerše → Opus adjudikace → sériový zápis), fronta `npm run evidence:queue`, registr `data/evidence-audit.json` (`validate:evidence`); po dávkách 12 + 8, obnovitelné
- [`05_M1_Starter/PROMPT_STRET_ZAJMU_ROUTINE.md`](05_M1_Starter/PROMPT_STRET_ZAJMU_ROUTINE.md) — rutina „Střet zájmů v poradních orgánech MZ“ (`data/ppo-coi.json`): pětistupňový žebřík vazba → relevantní vazba → potenciální střet → doložený projev → porušení pravidla; ověření identity proti Hlídači státu, globální i per-orgán statistiky. **Střet zájmů není překážka — má se přiznat.** Čeká na schválení vlastníkem
- [`docs/social-copywriting-manual.md`](docs/social-copywriting-manual.md) — jak psát příspěvky (hlavní věc do 1. věty, věcně ale poutavě, délky per síť, checklist)
- [`docs/social-buffer-prvni-prispevky.md`](docs/social-buffer-prvni-prispevky.md) — hotové launch příspěvky (etalon tónu a struktury)

## Soubory pro ignorování při hledání

- `ingest/cache/` — gitignored raw odpovědi ze zdrojů
- `node_modules/`
- `*.lock`
- `data/snapshot-*.json` — denní snapshoty (historie datového kontraktu)
- `data/search-index.json` — generovaný fulltextový index (`npm run build:search-index`)
