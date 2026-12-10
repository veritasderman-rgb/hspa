# Známé pasti a jak se jim vyhnout

Konkrétní problémy, do kterých Claude session padla v minulosti. Nelze obejít neznalostí — musí se ověřit dopředu.

---

## JSON traps

### 1. České uvozovky v JSON `notes` (FATAL)

**Trap**: V `data/strategies.json` / `data/explainers.json` v poli `notes` použiješ české uvozovky `„"` obsahující anglické `"` uvnitř → `JSON.parse` selže s `SyntaxError: Expected ',' or '}' after property value`.

**Příklad selhání**:
```json
"notes": "Konference „Data místo dojmů. Měření kvality" (NIKEZ 2025)"
```
Zde `„Data místo dojmů. Měření kvality"` obsahuje `"` na konci, ale JSON to interpretuje jako uzavření string value → break.

**Řešení**: Přeformulovat bez vnořených anglických uvozovek, nebo escapovat backslash:
```json
"notes": "Konference Data místo dojmů (NIKEZ 2025)"
"notes": "Konference \"Data místo dojmů\" (NIKEZ 2025)"
```

**Detekce**: `node -e "JSON.parse(require('fs').readFileSync('data/{file}.json'))"`. Pokud projde, OK.

### 2. Trailing commas v JSON

JSON standard neumožňuje trailing commas. Pokud editor je vloží, `JSON.parse` selže. Validátor `validate.js` to detekuje s clear error.

### 3. Validní `scope` pro strategie (NE `institutional`!)

Schema (`ingest/validate-strategies.js`):
```js
const VALID_SCOPES = ['framework', 'program', 'action_plan', 'strategy', 'guideline'];
```

`institutional` zde NENÍ. Pokud chceš zachytit instituci jako rámec (např. NIKEZ), použij `scope: framework`.

### 4. Validní `category` pro explainery

Schema (`ingest/validate-explainers.js`):
```js
const VALID_CATEGORIES = ['money', 'classification', 'actors', 'process', 'inspiration'];
```

Pokud zavádíš nový explainer typu „regulační rámec" nebo „klinický koncept", patří pravděpodobně do `process` nebo `inspiration`.

---

## HTML/CSS traps

### 5. Stylesheet path: `src/styles.css` NE `../src/styles.css`

Některé starší články omylem mají `<link rel="stylesheet" href="../src/styles.css">` — to nefunguje (článek je v root level vedle `src/`, ne v podadresáři).

**Vždy**:
```html
<link rel="stylesheet" href="src/styles.css">
<script type="module" src="src/clanky.js"></script>
```

### 6. Duplicit CSS pravidla `.masthead-strip`

Po PR #402 (cleanup persona/score) zůstal duplikát `.masthead-strip` block. PR #405 ho odstranil, ale podobná duplicity může vzniknout znovu při ručních editacích. Vždy ověř, že každý selector je definován **jen jednou** v `styles.css`.

### 7. `<aside class="article-review-banner">` v publikovaném článku

`validate-articles.js` zablokuje merge, pokud:
- `audit-status: verified | review-pending | partial`
- `published: true`
- Soubor obsahuje `<aside class="article-review-banner">`

Banner je interní procesní poznámka — patří do HTML komentáře `<!-- audit: ... -->`, NIKDY do viditelného textu.

---

## Test traps

### 8. 6 pre-existing test failures (xlsx, csv-parse)

`npm test` ukazuje:
```
# pass 349
# fail 6
```

Tyto 6 selhání pocházejí z chybějících npm packages `xlsx` a `csv-parse` v některých dev environmentech:
```
tests/csu.test.js
tests/csu_sha.test.js
tests/social-distribution.test.js
tests/sukl.test.js
tests/sukl_mr.test.js
tests/uzis_nzis.test.js
```

**Nejsou způsobeny tvými změnami**. Pokud jejich počet zůstane na 6, OK. Pokud naroste, něco je rozbité.

**Fix permanentně**: `npm install` (devDependencies obsahují `xlsx` v dev, ale ne v repu z důvodu velikosti).

### 9. Daily routine commitne soubory, které měníš

Týdenní refresh (pondělí 06:00 UTC) a denní rutina commitují:
- `data/snapshot-YYYY-MM-DD.json`
- `data/freshness.json` (update)
- `discovery/discovery-YYYY-MM-DD.md`
- `discovery/routing-YYYY-MM-DD.md`
- Občas i `data/indicators.json` při live refresh

**Pokud tvůj PR drží dlouho a cron mezitím proběhne**: rebase na latest main před push, jinak konflikt.

---

## Git workflow traps

### 10. Lokální branch divergence od remote main

Pokud spustíš `git pull origin main` a daily routine mezitím přidal commity, `main` na remote bude napřed.

**Vždy ze stavu remote**:
```bash
git fetch origin main
git checkout main
git reset --hard origin/main    # destruktivní, ale safe pokud nic lokálně needitovaného
# NEBO
git pull --ff-only origin main  # safe, fail pokud divergence
```

Pak teprve `git checkout -b claude/...`.

### 11. PR target = `main`

Vždy `--base main`. Nepúšet PR proti jinému branchi (například feature branch z jiného PR).

### 12. Webhook subscribe je per-session

Pokud sesssion vytvořila PR a dostala `subscribe_pr_activity` webhook, zůstane subscribed do merge / close / unsubscribe. **Neopakuj subscribe** — duplicate eventy.

---

## Visual / SVG traps

### 13. Inline SVG `<text>` font-family

V inline SVG v HTML je font-family řešený CSS, ale když SVG rasterizuje `@resvg/resvg-js` (cover generátor), používá fallback font systému. Pro reproducible covery deklaruj font v `<style>` uvnitř SVG, ne externě.

### 14. `prefers-reduced-motion` MUSÍ být u každé nové animace

Pravidlo:
```css
@keyframes nsvDraw { to { stroke-dashoffset: 0; } }
.nsv-anim-line { animation: nsvDraw 1.6s ease forwards; }

@media (prefers-reduced-motion: reduce) {
  .nsv-anim-line { animation: none; stroke-dashoffset: 0; }
}
```

A11y guideline — pokud chybí, audit selže.

### 15. SVG `viewBox` aspect ratio musí ladit s container

Pokud inline SVG má `viewBox="0 0 1200 630"` a container je `max-width: 100%`, výška scale-uje proporcionálně. Pokud zapomeneš `viewBox`, SVG bude zobrazený s default width 300px na desktop — vypadá to rozbitě.

---

## Data freshness traps

### 16. Stará data (`year`) ve `data/indicators.json`

Validátor `verify-freshness.js`:
- Warn > 7 dní starý `fetched_at`
- Fail > 30 dní

Pokud daily routine nepublikuje něco nového, `fetched_at` zaostává. Pokud ti CI selže s freshness error, není to tvá chyba — je to selhání cronu.

### 17. Snapshoty `data/snapshot-*.json` patří do gitu

Nejsou gitignored! Cron commituje denní snapshot. Ale ty bys neměl(a) tyto soubory ručně měnit.

---

## License a sourcing traps

### 18. Re-publikace dat bez explicitní licence

Pokud zdroj nepublikuje CC licence (CC-BY, CC-BY-SA, CC0), **defaultem platí autorský zákon**. Re-publikace bez souhlasu = právně problematické.

**Workflow**:
1. Před scrapingem ověř licenci na webu zdroje.
2. Pokud chybí, e-mail provozovateli s žádostí.
3. Souhlas zaznamenej do `data/{source}-scraping-log.json` nebo do `source_attribution` v JSON.
4. V UI viditelně atribuj.

Aktuální status:
- PUK (KZP) — ✅ souhlas
- INDIKO (FBMI ČVUT) — ✅ souhlas
- ÚZIS otevřená data — veřejně licensované (CC-BY většinou)
- OECD HAaG — veřejně dostupný PDF, citace s odkazem dostačuje
- Eurostat — veřejná data, CC-BY

### 19. Scraping vs API

Pokud zdroj nabízí JSON/CSV/API endpoint, **vždy ho preferovat** před scrapingem. Důvody:
- Stabilita (HTML struktura se mění, API méně)
- Etika (méně zatěžuje server zdroje)
- Údržba (parser scraperu vyžaduje pravidelnou údržbu)

---

## Performance traps

### 20. Cover obrázky > 100 KB

Generátor `generate-article-cover.js` vyrábí PNG cca 30-80 KB. Pokud přes 100 KB, něco je s SVG (možná příliš detailní path, neoptimalizovaný `viewBox`, embedded base64).

Lighthouse penalizuje > 200 KB obrázky.

### 21. Inline SVG > 50 KB

Pokud složitý decision tree má 10+ nodes, SVG markup roste. Pokud `narok-svg-figure` blok přes 50 KB, zvaž rozsekání do více figures.

### 22. JS bundle size

Celkový JS na stránku by neměl přesáhnout 100 KB. `src/` celkem ~18 000 LOC = ~300 KB nezavedené, ale jednotlivá stránka načítá jen vlastní entry point + sdílené `page-shared.js` + dependency tree.

Žádný bundler, žádný tree-shaking — všechno se posílá tak, jak je. Pokud přidáváš nový JS modul, drž ho focused.

---

## Recovery patterns

### Pokud cron commituje uprostřed mého PR

```bash
git fetch origin main
git rebase origin/main   # nebo merge
# Pokud conflict v data/snapshot-*.json: použij verzi z origin/main (jejich snapshot)
git rebase --continue
npm run build:generated  # generované artefakty vzaly jednu stranu — přegeneruj
# generované artefakty ale NEcommituj (viz níže) — jen ať sedí testy
git push --force-with-lease origin claude/branch-name
```

### Generovaný soubor v PR (search-index, diagnoza-index, souvislosti, styles.min.css)

**Tyhle čtyři soubory do obsahového PR nepatří.** Necommituj je. Když ti spadnou
do diffu, vyhoď je:

```bash
git checkout origin/main -- \
  05_M1_Starter/data/search-index.json \
  05_M1_Starter/data/diagnoza-index.json \
  05_M1_Starter/data/souvislosti.json \
  05_M1_Starter/src/styles.min.css
```

Regeneruje je `.github/workflows/regenerate-artifacts.yml` až nad zmergovaným
mainem. V PR je před testy dogeneruje CI v runneru, takže drift testy projdou
i s prázdným diffem.

**Proč takhle:** `.gitattributes` je značí `merge=generated`, což spraví lokální
rebase — jenže **GitHub merge drivery neumí**. Server-side merge je ignoruje,
hlásí konflikt a zablokuje tlačítko, i když `git rebase` na stroji proběhne bez
zásahu. Když soubory v diffu nejsou, není na čem konfliktovat.

**Lokálně** po změně obsahu drift testy selžou — artefakty jsou zastaralé.
Srovná je `npm run build:generated`, jen ten výsledek nedávej do commitu.

**Když konflikt přesto přijde** (PR ze starší větve, cron, který na main
commituje `search-index.json` přímo):

```bash
git rebase origin/main            # merge driver to vyřeší tiše
cd 05_M1_Starter && npm run build:generated
git checkout origin/main -- data/search-index.json data/diagnoza-index.json \
  data/souvislosti.json src/styles.min.css   # ať nezůstanou v diffu
```

Bez `npm run setup:git` merge driver neexistuje a konflikt přijde jako dřív —
zkontroluj `git config --get merge.generated.driver` (má vrátit `true`).
`npm install` ho nastaví sám.

### Pokud validátor selže na neviditelný diff

Často to jsou:
1. Trailing whitespace (málokdy)
2. České uvozovky (viz § 1)
3. Smazaný `id` referenced z `linked_indicators`
4. Trailing comma

Spusť konkrétní validátor s plnou cestou:
```bash
node ingest/validate-strategies.js
node ingest/validate-explainers.js
node ingest/validate-articles.js
```

Error message obvykle ukáže konkrétní řádek.

### Pokud Vercel preview HTTP 500 ale lokální HTTP 200

Pravděpodobně:
1. Chybí `<meta charset>` (Vercel je striktní)
2. Cors blokuje fetch v JS (lokálně OK přes file:// nebo http-server, na Vercelu strict)
3. Nepodporovaný ES2024 feature v starším Node runtime (Vercel default je Node 20)

Otevři `https://vercel.com/{team}/{project}` → Deployments → konkrétní build → Runtime Logs.

---

## Ingest / fetcher traps (doplněno 2026-06-10)

### Unit testy fetcherů přepisují reálnou ingest/cache

**Trap**: Testy `fetchSukl*` (a obecně fetcherů volajících `writeCache`) zapisují
do skutečné `ingest/cache/` — po `npm test` jsou agregáty (např.
`sukl_mr_aggregated.json`) přepsané miniaturními testovacími daty. Pokud po
testech spustíš transform nebo cílený zápis do `data/indicators.json` z cache,
zapíšeš testovací hodnoty (stalo se: `vypadky_leciv_aktivni` → 1).

**Řešení**: Po `npm test` VŽDY znovu spusť živé fetchery před jakýmkoli čtením
cache; hodnoty do datového kontraktu zapisuj jen z čerstvě fetchnuté cache.
(Dlouhodobý fix: testy přesměrovat do temp dir — zatím neimplementováno.)

### data.gov.cz CKAN API je mrtvé (404)

**Trap**: `nrhzs_providers.js` a postupy stavěné na
`data.gov.cz/api/3/action/package_search` dostanou 404 — národní katalog přešel
na NKOD2 (funguje jen SPARQL endpoint `data.gov.cz/sparql`). Stejně tak
`data.mzcr.cz/api/3/...` neexistuje.

**Řešení**: Nové ÚZIS/NKOD integrace stavět na SPARQL dotazech do NKOD2; datové
sady NRHZS jsou 7z archivy (potřeba dekomprese, `unzipEntry` v `sukl.js` umí jen ZIP).

### OECD sdmx.oecd.org: HTTP 500 na velké odpovědi přes HTTP/1.1

**Trap**: Velké dataflows (PYLL, SURG_PROC, SHA…) vrací přes node fetch/undici
HTTP 500; přes HTTP/2 (curl) fungují. Malé datasety projdou — záludné při
testování „funguje mi to".

**Řešení**: `oecd_sdmx2.js` má fallback `fetchHttp2` (lib/http.js) — při 5xx
automaticky přepne transport. U obřích datasetů (DSD_SHA) navíc použij
`key`-path filtr v mappingu, ne `/all`.

### SÚKL přesouvá soubory do datovaných adresářů

**Trap**: URL typu `/soubory/LEKARNY{datum}.csv` neexistují — aktuální seznam
lékáren je `/soubory/SOD{YYYYMMDD}/LEKARNY{YYYYMMDD}.zip` a datum nelze odvodit.

**Řešení**: `discoverLekarnyUrl()` čte odkaz z katalogové stránky. Pro nové SÚKL
datové sady vždy discovery z katalogu, nikdy hádání URL. (MR feed `mr.zip` je
výjimka — stabilní cesta.)

### ÚZIS data.mzcr.cz: katalog (CKAN API i web) je mrtvý, fungují jen přímé distribuce (2026-06-10)

**Trap**: Pro zlivnění nových ÚZIS indikátorů je potřeba znát distribuční URL
(`https://data.mzcr.cz/data/distribuce/{ID}/...csv[.gz]`). Discovery selhává:
- `data.mzcr.cz/api/3/action/package_search|package_list` → **404**
- `opendata.mzcr.cz/api/3/action/package_show?id=...` → **HTML** (ne JSON; portál migroval)
- `data.mzcr.cz/dataset?q=...` a `/sitemap.xml` → **404**
- NKOD2 SPARQL (`data.gov.cz/sparql`) → dotazy na ÚZIS/NRHZS vrací **prázdný** result

**Co funguje**: přímé distribuce s pevně známým číselným ID (ověřeno: kolorektál
`/62/`, mamograf `/263/`, NRH `/469/`). Těch 6 už je v `ingest/mapping/uzis_codes.json`.

**Řešení pro nový ÚZIS indikátor**: distribution ID nelze dohledat strojově —
otevřít data.mzcr.cz v prohlížeči, najít datovou sadu, zkopírovat URL distribuce
(CSV/CSV.GZ) do `primary_url` v `uzis_codes.json` + napsat extractor (každý ÚZIS
export má jinou strukturu sloupců). Bez ID **NEHÁDAT** — nechat seed.

### NZIP indikátory degradují na seed bez commitnuté cache (Codex #570)

**Trap**: NZIP fetcher (`nzip_opendata`) neběží v denním cronu (185 MB mikrodata →
timeout). Pokud cache `ingest/cache/nzip_*.json` NENÍ v repu, `extractFromNzip`
vrátí při cronu null, `buildIndicator` fallbackne na seed a přepíše `origin: live`
→ `seed`. Příští `npm run transform` v cronu tak degraduje nově ověřené NZIP
indikátory zpět na ilustrativní.

**Řešení**: Předpočítané NZIP cache (malý JSON s `cz`+`trend`, NE 185 MB CSV) jsou
**vyjmuty z .gitignore** (`ingest/cache/*` + `!ingest/cache/nzip_*.json`) a
commitnuty. Transform je v cronu čte → indikátory zůstávají live. Roční obnova
hodnot: `npm run ingest:nzip` (přepíše cache novými daty), pak commit.

### PUK onko-chirurgie: „národní referenční hodnota" ≠ hodnota za aktuální rok (2026-07-10)

**Trap**: Onko-chirurgické stránky PUK (`90denni-mortalita-po-resekci-karcinomu-jicnu`,
`...-plic`, `mortalita-po-resekci-jater`) nemají hodnotu v CanvasJS stripLine, jen
v próze. Text zní „**Národní referenční hodnota** 90denní standardizované mortality
činí **za sledované období** 7,28 %". To je **víceletý referenční benchmark**, NE
hodnota za aktuální rok. Skutečná hodnota roku je zmíněna zvlášť („V roce 2024 došlo
k poklesu mortality (**3,18 %**)") a přesně ta už je v `clinical-quality.json` jako
seed. Naivní parser na „národní referenční hodnota … činí … X %" tedy vytáhne
**špatné číslo**:
- jícen: referenční 7,28 % vs. skutečný rok 2024 = **3,18 %** (seed je správně)
- plíce: referenční 2,80 % (období 2022–2024) vs. seed **2,34 %** (rok 2024)
- játra: referenční „3,15 % (**30**denní), resp. 7,22 % (**90**denní)" — parser navíc
  chytne 30d místo 90d; seed **5,19 %** (rok 2024)

**Řešení**: NEscrapovat value_national z prózy těchto stránek. `parsed-no-value` je
tady **správný** výstup — `transform_clinical_quality.js` ho přeskočí a zachová
správnou seed hodnotu (aktuální rok). Případný referenční benchmark by patřil do
samostatného pole (`reference_value`), ne do `value_national`. Ověřeno 2026-07-10:
pokus přidat „strategy 5 (body-text-referencni)" do `extractNationalValue()` byl
revertován, protože degradoval 3 správné seedy.

## Deploy traps

### Druhý Vercel projekt ze stejného Root Directory čte kořenový `vercel.json`

`pohotovost-app` (web pohotovost.app) i `hspa` mají Root Directory `05_M1_Starter`. Vercel čte
`vercel.json` z Root Directory, ne z výstupního adresáře, takže `dist-pohotovosti/vercel.json` se
neuplatní a oba projekty sdílí kořenový `05_M1_Starter/vercel.json` (hlavičky, přesměrování, funkce, cron).
Pravidla pro jeden web proto patří do kořenového souboru s podmínkou `has`/`missing` na hostitele.
Pro pohotovost.app je generuje `npm run sync:pohotovosti-vercel` a hlídá je `tests/pohotovosti-site.test.js`.
Viz `05_M1_Starter/PLAN-POHOTOVOSTI-DOMENA.md` § Past.
