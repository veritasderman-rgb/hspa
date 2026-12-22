# HSPA Monitor — UI Components

Katalog všech vizuálních komponent v `05_M1_Starter/`. Dva oddíly:

1. **Article Visuals** (`.av-*`) — 5 generických komponent pro články v `clanek-*.html`
2. **Page-level komponenty** — hub matrix, scorecard, dim grid, finance donut, podcast card, gap section, AI disclaimer, audit banner

Plus na konci: **Animation patterns** (IntersectionObserver, count-up, bar fills, prefers-reduced-motion).

Pro per-page popis stránek (kde se komponenty používají) viz [`site-architecture.md`](site-architecture.md).

---

# 0a. Dark mode (U28)

Web má světlý i tmavý režim postavený na **tokenové vrstvě** v `:root`
(`--paper --paper2 --ink --ink-mut(2) --rule(2) --red --red-soft`, signály
`--good --warn --bad --neutral`, `--modal-bg`, tint plochy `--surface-warn
--surface-tint`). ~90 % CSS jede přes `var(--…)`, takže dark režim = přepsání
bázových tokenů; aliasy (`--bg --text --border …`) i přímé použití se propíšou samy.

**Jak se přepíná:**
- **Default = světlo.** Uživatel bez volby dědí systémové téma přes
  `@media (prefers-color-scheme: dark)` (bez JS, bez probliknutí).
- **Ruční přepínač** v nav liště (`.theme-toggle`, `themeToggleHtml()` +
  `wireThemeToggle()` v `page-shared.js`) nastaví `data-theme="dark|light"` na
  `<html>` a uloží volbu do `localStorage['hspa-theme']`. Ruční volba vyhrává nad
  systémem (`:root[data-theme="dark"]`, resp. `:not([data-theme="light"])` v media query).
- Brzká inicializace (`initThemeEarly()` IIFE) nastaví `data-theme` co nejdřív;
  obalená `try/catch` (import v node/testech bez DOM nespadne).

**Pravidla:**
- Nové barvy piš přes tokeny, ne raw hex — jinak v dark režimu „vypadnou".
- **Brand pravidlo platí i v dark:** červená (`--red`, v dark rozjasněná na `#e0563a`)
  patří jen hrotu střelky kompasu; zbytek je inkoust (`--ink`).
- Barevné chip/badge s vlastním světlým tintem a tmavým textem zůstávají čitelné
  v obou režimech (standardní chování) — neřeš je.
- Print styly (`@media print`) drží černou na bílé — dark je neovlivňuje.
- Vizuální regrese (`tests/e2e/visual.spec.js`) běží ve světlém režimu (default),
  takže baselines drží; dark snímky lze doplnit později přes `colorScheme:'dark'`.
- Regresní guard: `tests/dark-mode.test.js` (dark blok v CSS + minifikátu, exporty přepínače).

## Paleta pojišťoven (`--zp-*`)

Jedna paleta pro Atlas pojištěnců (`src/pojistenci.js`) i Srovnávač pojišťoven
(`src/pojistovny*.js`). Tokeny jsou v `src/styles.css` (light v `:root`, dark v
`:root[data-theme="dark"]`), mapování kód → token a pomocné funkce v `src/zp-palette.js`
(`zpColor(kod)` → `var(--zp-111)`, `zpColorResolved(kod)` → hex pro ECharts,
`onThemeChange(cb)` pro překreslení po přepnutí tématu). Pevné pořadí podle kódu,
paleta se nikdy nerecykluje; barva série v JS není (hex jen v metadatech `ZP[].brand`).

**Rozhodnutí vydavatele (2. 11. 2026):** barvy drží napříč celou stránkou podle
pojišťovny a vycházejí z jejího **brandu**, ne z referenční dataviz palety. Každá
pojišťovna si tedy nese odstín svého loga (VZP je červená), upravený ve světlosti a
sytosti tak, aby paleta prošla validátorem dataviz (`validate_palette.js`: pásmo
světlosti, chroma, CVD ΔE ≥ 8 u sousedů v pořadí kódů, normal-vision ΔE ≥ 15) v light i
dark a nekolidovala se stavovými barvami webu.

| Kód | ZP | Brand originál (zdroj) | Light | Dark | Proč upraveno |
|---|---|---|---|---|---|
| 111 | VZP ČR | `#e6300e` červená (logo; CSS webu `.Logo { color:#d22d0f }`) | `#fe4160` | `#b30420` | k malinové/karmínu (h 32 → 17–24) a mimo stavovou `--red`: ΔE 15,7 light / 15,0 dark (originál 9,0). Dark = hluboký karmín (kontrast 2,6 : 1, WARN) |
| 201 | VoZP | `#166937` tmavě zelená (logo) | `#0b9353` | `#288f5f` | od stavové `--good` `#2f6b1f` (ΔE 3,0 → 11,9 light / 10,0 dark): světlejší, k smaragdu |
| 205 | ČPZP | `#00aee7` azurová (symbol loga; text loga je karmínový `#ce1141`, `theme-color` `#061ba6`) | `#1db4ee` | `#069ee3` | do pásma světlosti; od RBP se liší světlostí (karmín nese VZP) |
| 207 | OZP | `#702082` fialová (logo) | `#772689` | `#9934b2` | light skoro beze změny (L do pásma), dark světlejší |
| 209 | ZPŠ | `#f36f21` oranžová (háček v logu „zpš“, písmo `#58595b`) | `#f56c0c` | `#ac642d` | light téměř originál; dark pálená oranž, aby nesplynula se stavovou `--red`/`--warn` (ΔE 10,0 / 14,1) |
| 211 | ZP MV ČR | `#283796` navy (logo) | `#3344a7` | `#5c4dd6` | zesvětlena do pásma (L 0,39 → 0,44); od RBP rozlišena světlostí a odstínem |
| 213 | RBP | `#00a3e0` azurová (ikona, web `#0197cf`) | `#0f8cbf` | `#007ea1` | tmavší než ČPZP (ΔE ČPZP↔RBP 12,2) |
| ostatní | při zvýraznění jedné ZP | — | `= --neutral` | `= --neutral` | — |

Brand zdroje stažené 2. 11. 2026 (HTTP 200 u všech sedmi webů, UA `ZdraveCesko-HSPA/1.0`);
URL a barvy originálů jsou i v `ZP[].brand` (`src/zp-palette.js`).

**Validátor (`--surface` = `--paper`):** light `#fbf8f1` PASS (pásmo, chroma, CVD worst
adjacent VoZP↔VZP ΔE 8,5, normal-vision 19,4), kontrast WARN u ČPZP 2,3 a ZPŠ 2,8 : 1;
dark `#17140f` PASS (CVD 9,8, normal-vision 17,0), kontrast WARN jen u VZP 2,6 : 1.
WARN = relief rule: viditelné popisky / tabulkové dvojče (Srovnávač je má vždy).

**Pravidla:**
- **Série = brand rodina, stavy = ikona + text.** Barva série nikdy nenese stav, stav
  nikdy nenese jen barva. Žádná informace jen barvou.
- **`--red` zůstává hrotu kompasu a stavu bad** (`--bad`). VZP je červená rodina, ale
  vždy ΔE ≥ 15 od `--red` (hlídá `tests/zp-palette.test.js`); ostatní série ≥ 9
  od `--red`/`--good`/`--warn`. Nejtěsnější místa: ZPŠ dark vs `--red` 10,0, VoZP dark vs
  `--good` 10,0.
- **Text se nikdy nebarví barvou série** (kontrast ČPZP/ZPŠ na `--paper` je 2,3–2,8 : 1);
  identitu nese tečka/pruh vedle popisku, popisek zůstává `--ink`.
- **Popisek uvnitř barevného segmentu** (`--zpv-on-*` v sekci zp-viz): bílá/téměř černá
  podle jasu série. Light: 111 tmavý (5,5), 201 tmavý (4,8), 205 tmavý (7,9), 207 bílý
  (8,7), 209 tmavý (6,3), 211 bílý (8,3), 213 tmavý (5,0). Dark: 111 bílý (7,1), 201 tmavý
  (4,6), 205 tmavý (6,3), 207 bílý (6,0), 209 bílý (4,6), 211 bílý (6,0), 213 bílý (4,7).
- Do canvasu (ECharts) barvy čti přes `zpColorResolved()` a při `onThemeChange()` graf
  překresli; inkoust, pozadí tooltipu a font čti z tokenů (`--ink`, `--paper`, `--rule2`,
  `--sans`), ne natvrdo (`themeTokens()` v `pojistenci.js`, vzor `cz-choropleth.js`).
- Nová pojišťovna = brand z loga + nový token v obou tématech, ověřit validátorem
  (`node <dataviz>/scripts/validate_palette.js "<7 hexů>" --mode light --surface "#fbf8f1"`
  a `--mode dark --surface "#17140f"`).
- Testy: `tests/zp-palette.test.js` (7 unikátních, definice v obou tématech, rychlá
  kontrola pásma/chroma/ΔE/CVD, VZP vs `--red` ΔE ≥ 15, odstup od stavových barev,
  validátor dataviz je-li v prostředí).

---

# 0. Brand mark — HSPA Kompas

Stálý grafický prvek webu. **Přístroj orientace, ne medicínská ikona** — kruhová
stupnice měří, střelka ukazuje směr, index drží benchmark. Žádný kříž, srdce, EKG
ani stock-medical.

### Význam
| Prvek | Co znamená |
|---|---|
| **Stupnice** (graduovaný kruh) | měření a benchmark — „monitor" jako přístroj |
| **Index ▲** (vyplněný hrot nahoře) | pravý sever / cílová hodnota (OECD, EU) |
| **Střelka** (plná polovina vzhůru-vpravo) | vektor zlepšení, „správný směr" |
| **Mezera** (úhel index↔střelka) | výkonnostní mezera, kterou HSPA čte |

### Pravidla použití (závazná)
1. **Červená patří JEN hrotu střelky** (`var(--red)` `#B8361E` = aktuální směr
   systému). Stupnice, index a kruh zůstávají inkoustové (`var(--ink)`).
2. **Škálování podle velikosti** — ≤16 px jen kruh + střelka + index (favicon);
   32–48 px přidá hlavní rysky; ≥120 px plná stupnice s minoritními ryskami (hero).
3. **Inverze na tmavém pozadí**: ink `#1F1A14` → paper `#FBF8F1`; pivot drží barvu
   pozadí. V inline použití dědí ink přes `currentColor`, akcent zůstává `--red`.

### Kanonické assety — `05_M1_Starter/assets/brand/`
| Soubor | Použití |
|---|---|
| `compass-mark.svg` (48, červený hrot) | primární značka |
| `compass-mono.svg` (48, plně inkoust) | tam, kde se akcent nehodí |
| `compass-hero.svg` (180, plná stupnice) | hero / velké plochy |
| `compass-pattern.svg` (64 dlaždice) | bezešvá textura pozadí |
| `favicon.svg` + `favicon-32.png` + `apple-touch-icon.png` | favicony |
| `og-default.svg` / `og-default.png` (1200×630) | default social-share náhled stránek bez vlastního coveru |

PNG varianty generuje `node scripts/generate-brand-assets.js` z kanonických SVG.
Designový list (specimen) k prvku: [`hspa-compass-specimen.html`](../hspa-compass-specimen.html) v rootu repa.

### Kam se prvek propisuje — a proč ho NEŘEŠÍŠ ručně
- **Hlavička (logo)** — `renderBrandMark()` v `src/page-shared.js` injektuje SVG
  kompas vlevo od wordmarku „HSPA monitor" na **každé** stránce (volá se z
  `renderModuleNav`, který běží všude). Markup `.brand` v HTML needituješ.
  CSS: `.brand-logo` / `.brand-compass` v `styles.css`.
- **Favicon / apple-touch** — `renderBrandMark()` injektuje `<link rel="icon">`
  do `<head>`, pokud ho stránka už nemá staticky. Cesty jsou root-absolutní
  (`/assets/brand/…`), aby fungovaly i z `/manifest/`.
- **Cover obrázky článků** — `brandCompass()` v
  `ingest/scripts/generate-article-cover.js` přidává glyf vedle wordmarku do
  patičky coveru ve **všech 6 stylech**. Nový/regenerovaný cover ho má automaticky.
- **Default OG** — `og-default.png` je nastavený staticky v `index.html` a v
  generátoru manifest stránek; pro nové statické stránky doplň stejné `og:image`.
- **Hero explainer** — sekce „Náš symbol" na `o-projektu.html` (`.brand-symbol-*`)
  s legendou a jemnou animací střelky (`prefers-reduced-motion`-aware).
- **Pattern textura** — opt-in utilita `.brand-pattern-bg` (jemné kompasové pole
  na pozadí; použito na homepage `.ed-hero`).

### Maskot Kompík (animované příspěvky)

Z kompasu se stala postava: **Kompík** — tělo = ciferník značky, na temeni střelka
(ukazovátko a měřič nálady; jediná červená věc, stejné pravidlo jako u značky).
Tvář a logo série „Kompík vysvětluje": `assets/brand/maskot/` (`kompik-avatar.png`
profilovka, `kompik-logo.png`, `kompik.png`, modelový list `kompik-list.png`),
generuje `npm run brand:maskot` ze stejného kódu jako videa
(`social/reels/characters/`). Postava, obsazení, formát videí a pravidla:
skill [`.claude/skills/animovane-prispevky/`](../.claude/skills/animovane-prispevky/SKILL.md).

---

# 1. Article Visuals (`.av-*`)

Designsystem pěti vizuálních komponent pro články v `05_M1_Starter/clanek-*.html`.
Cíl: konzistentní, dostupný, low-friction způsob, jak do textu vložit timeline,
srovnávací bary, datovou tabulku, flow diagram a animovaný počet.

- **Zdrojový kód:** `05_M1_Starter/src/article-visuals.js`
- **Styly:** sekce `AV — Article Visuals` v `05_M1_Starter/src/styles.css`
- **Bootstrap:** auto-spuštěno z `src/clanky.js` na každé stránce sekce Články
- **Žádný build step, žádné dependencies** — pure HTML + CSS, JS jen progressive enhancement

## Společné principy

1. **Progressive enhancement.** Markup je samonosný. Když JS selže nebo není povolen,
   komponenty pořád vypadají rozumně — bary jen nebudou mít vypočtené šířky,
   countery zobrazí finální hodnotu napsanou v HTML.
2. **Idempotence.** Opakované volání `enhanceArticleVisuals()` nezpůsobí duplikaci.
   Inicializované elementy se označí atributem `data-av-init="1"`.
3. **Bezbariérovost.** Komponenty respektují `prefers-reduced-motion` (žádná
   animace) a používají sémantický markup (`<ol>`, `<table>`, `<figure>`).
4. **Společný rámec `.av-figure`.** Volitelný wrapper, který dává komponentě
   editorial vzhled (rámeček, kicker titulek, footer s poznámkou o zdroji).

```html
<figure class="av-figure">
  <figcaption class="av-figure-h">Titulek / kicker</figcaption>
  <!-- AV komponenta -->
  <p class="av-figure-note"><strong>Zdroj:</strong> …</p>
</figure>
```

### Rozšířené layouty

`article-page` má `max-width: 720px` (čitelnost serif textu). Pro vizuály, které
v 720 px sloupci tísní (data-table 4+ sloupců, flow 5+ kroků, dlouhá timeline),
jsou k dispozici dva modifikátory:

- **`.av-figure-wide`** — figura překročí 720 px sloupec a roztáhne se na
  `min(1100px, calc(100vw - 48px))`, centrovaná do viewportu. Text zůstává
  v 720 px sloupci. Na mobilu (< 720 px) padá zpět na 100 %.

  ```html
  <figure class="av-figure av-figure-wide">…</figure>
  ```

- **`.av-aside`** / **`.av-aside-left`** — wrapper kolem malého bloku
  (typicky jednoho `.av-counter-block` nebo krátké `.av-bar-compare`-list),
  který se floatuje vedle textu. Na viewportu ≥ 1024 px se posouvá záporným
  marginem do prázdné plochy okolo článku (NYT/Guardian margin chart). Na
  mobilu padá zpět do toku, plná šířka.

  ```html
  <aside class="av-aside">
    <div class="av-counter-block av-counter-block-bad">
      <span class="av-counter" data-value="500000">500 000</span>
      <span class="av-counter-label">pacientů</span>
    </div>
  </aside>
  <p>Text obtéká aside… (nezapomeň na <code>av-aside-clear</code>
  před dalším h3, pokud aside neskončí přirozeně před nadpisem)</p>
  <div class="av-aside-clear"></div>
  ```

Tipy:
- `av-figure-wide` použij pro data-table, flow, timeline, široký bar-compare.
- `av-aside` použij pro 1× counter blok nebo krátký bar (3–4 položky)
  jako margin highlight vedle relevantního odstavce.
- `av-counter-grid` (4 dlaždice) ponechej **bez** wide — počítá s plnou
  šířkou článku.

---

## 1. `.av-timeline` — chronologie

Vertikální timeline s body na ose. Stavy: `done` (vyplněný bod), `now` (červený
puls), `future` (přerušovaný obrys). Pro každou položku: datum/rok, titulek,
volitelný popis a tag.

### Markup

```html
<ol class="av-timeline">
  <li class="av-timeline-item av-timeline-item-done">
    <time class="av-timeline-date">6. 9. 2025</time>
    <h4 class="av-timeline-title">Zákon 264/2025 Sb. publikován</h4>
    <p class="av-timeline-desc">NIS2 transpoziční norma, účinnost 1. 11. 2025.</p>
    <span class="av-timeline-tag">Sbírka</span>
  </li>
  <li class="av-timeline-item av-timeline-item-now">
    <time class="av-timeline-date">květen 2026</time>
    <h4 class="av-timeline-title">Přechodná lhůta</h4>
    <p class="av-timeline-desc">Většina nemocnic 11–13 měsíců do termínu.</p>
    <span class="av-timeline-tag">Teď</span>
  </li>
  <li class="av-timeline-item av-timeline-item-future">
    <time class="av-timeline-date">listopad 2026</time>
    <h4 class="av-timeline-title">Konec přechodné lhůty</h4>
  </li>
</ol>
```

### Třídy stavů

| Třída | Význam |
|---|---|
| `av-timeline-item-done` | hotové (vyplněný bod) |
| `av-timeline-item-now` | probíhá (červený puls) |
| `av-timeline-item-future` | plánováno (přerušovaný obrys) |
| `av-timeline-item-warn` | upozornění (jen tag obarven `--warn`) |

### Kdy použít
- Legislativní procesy (návrh → vláda → PS → Senát → účinnost → přechodná lhůta)
- Historické epochy (3 epochy zmrazení platby státu 1993–2026)
- Roll-out reformy v čase (kapitace, P4P, eHealth modul po modulu)

---

## 2. `.av-bar-compare` — srovnávací bary

Horizontální bar chart bez Chart.js — pure CSS s flexbox / grid. Vhodné pro
3–8 položek, ne pro time-series.

### Markup

```html
<figure class="av-figure">
  <figcaption class="av-figure-h">Podíl státní platby na příjmech systému (%)</figcaption>
  <ol class="av-bar-compare av-bar-compare-list"
      data-max="30" data-unit="%">
    <li class="av-bar-row av-bar-row-highlight"
        data-value="28" data-label="Česko"
        data-note="5,9 mil. státních pojištěnců"></li>
    <li class="av-bar-row" data-value="6"   data-label="Polsko"></li>
    <li class="av-bar-row" data-value="4.4" data-label="Německo"></li>
    <li class="av-bar-row" data-value="4"   data-label="Nizozemsko"></li>
  </ol>
  <p class="av-figure-note">Zdroj: SZP ČR, BMG, NFZ, RIVM (2024).</p>
</figure>
```

### Data atributy
- `data-max` — maximum osy (volitelné, default = nejvyšší hodnota v setu)
- `data-unit` — jednotka přidaná za hodnotu (volitelná, např. `%`, `mld Kč`)
- `data-value` — hodnota (povinné)
- `data-label` — popisek řádku (povinné)
- `data-note` — drobná poznámka pod barem (volitelné)
- `data-display` — vlastní textové vyjádření hodnoty (volitelné, přebije
  auto-formátování — užitečné pro „~3,2 %" nebo „> 100 Kč")

### Modifikátory řádků
- `av-bar-row-highlight` — náš případ (červený)
- `av-bar-row-good` — pozitivní (zelený)
- `av-bar-row-bad` — negativní (červený, jinak než highlight)

### Kdy použít
- Mezinárodní srovnání jedné metriky (CZ vs. DE vs. SK vs. NL)
- Podíly z celku (kde donut by byl příliš)
- Před/po srovnání 2 stavů

---

## 3. `.av-data-table` — datová tabulka

Standardizovaná tabulka pro vícesloupcové srovnání. Sticky první sloupec na
mobilu řešen horizontálním scrollem v `.av-data-table-wrap`.

### Markup

```html
<figure class="av-figure">
  <figcaption class="av-figure-h">Mezinárodní paralely investic do kyberbezpečnosti zdravotnictví</figcaption>
  <div class="av-data-table-wrap">
    <table class="av-data-table">
      <thead>
        <tr>
          <th scope="col">Země</th>
          <th scope="col">Program</th>
          <th scope="col" class="av-num">Rozpočet</th>
          <th scope="col">Období</th>
        </tr>
      </thead>
      <tbody>
        <tr class="av-row-highlight">
          <th scope="row">Česko</th>
          <td>Op. program Zdravotnictví + NPO</td>
          <td class="av-num av-bad">desítky mil. Kč/rok</td>
          <td>2026–2028</td>
        </tr>
        <tr>
          <th scope="row">Francie</th>
          <td>CaRE (ANSSI)</td>
          <td class="av-num">750 mil. EUR</td>
          <td>2023–2027</td>
        </tr>
        <tr>
          <th scope="row">Německo</th>
          <td>KHZG (15 % na IT bezpečnost)</td>
          <td class="av-num av-good">≥ 4,3 mld. EUR</td>
          <td>2020–2024</td>
        </tr>
      </tbody>
    </table>
  </div>
  <p class="av-figure-note">Zdroj: Cybersecurity Action Plan EK 2025, ANSSI CaRE, BMG.</p>
</figure>
```

### Třídy buněk
- `av-num` — pravé zarovnání + `tabular-nums` (na `<th>` i `<td>`)
- `av-good`, `av-bad`, `av-mut` — sémantická obarvení hodnot

### Třídy řádků
- `av-row-highlight` — zvýraznění (světle červený podtisk, červený popisek)

### Kdy použít
- Mezinárodní srovnání s 3+ sloupci
- RACI / odpovědnostní matrix (kdo × co × kdy)
- Scénáře s parametry (cesta A/B/C × dopady)
- **Ne** pro buňky s celými větami — na to je `.av-stack` (§ 7); první sloupec tabulky má `nowrap` a na mobilu přeteče

---

## 4. `.av-flow` — flow diagram

Horizontální (na desktopu) nebo vertikální (na mobilu) řetěz kroků se šipkami.
Pro lineární proces 3–6 kroků. Pro větvení (RACI, datový tok 1-N) použij
`av-data-table` nebo SVG.

### Markup

```html
<figure class="av-figure">
  <figcaption class="av-figure-h">Datový tok eHealth (NCEZ ↔ ÚZIS ↔ pojišťovny ↔ poskytovatel)</figcaption>
  <ol class="av-flow">
    <li class="av-flow-step av-flow-step-good">
      <span class="av-flow-num"></span>
      <h4 class="av-flow-title">Pacient u praktika</h4>
      <p class="av-flow-desc">eRecept, eŽádanka generována v ambulantním IS.</p>
      <span class="av-flow-tag">Funguje 99 %</span>
    </li>
    <li class="av-flow-step">
      <span class="av-flow-num"></span>
      <h4 class="av-flow-title">NCEZ centrální brána</h4>
      <p class="av-flow-desc">Validace, podpis, předání směrem k laboratoři / lékárně.</p>
    </li>
    <li class="av-flow-step av-flow-step-warn">
      <span class="av-flow-num"></span>
      <h4 class="av-flow-title">Pojišťovna</h4>
      <p class="av-flow-desc">Úhradová kontrola, výplata.</p>
      <span class="av-flow-tag">Latence 30 d</span>
    </li>
  </ol>
</figure>
```

### Modifikátory kroku
- `av-flow-step-good` — zelený top border
- `av-flow-step-warn` — oranžový
- `av-flow-step-bad` — červený

`.av-flow-num` automaticky generuje „Krok 01", „Krok 02" … přes CSS counter.

### Kdy použít
- Lineární proces (žádost → vyřízení → kontrola → výplata)
- Datový tok (kde data vznikají → kam jdou)
- Sled fází reformy

---

## 5. `.av-counter` — animovaný počet

Velké číslo, které animuje od 0 do cílové hodnoty, když uživatel scrolluje do
viewportu. Respektuje `prefers-reduced-motion` — tehdy se zobrazí finální
hodnota okamžitě bez animace.

### Markup (inline v textu)

```html
<p>
  Reforma zasáhne <span class="av-counter"
    data-value="96" data-suffix=" nemocnic">96 nemocnic</span>
  a přibližně <span class="av-counter"
    data-value="200000" data-suffix=" kontaktů ročně">200 000 kontaktů ročně</span>.
</p>
```

### Markup (blok s popisem)

```html
<div class="av-counter-grid">
  <div class="av-counter-block av-counter-block-bad">
    <span class="av-counter" data-value="96">96</span>
    <span class="av-counter-label">nemocnic s LPS</span>
    <span class="av-counter-foot">stav k 1. 1. 2026</span>
  </div>
  <div class="av-counter-block av-counter-block-good">
    <span class="av-counter" data-value="9600" data-prefix="až "
          data-suffix=" Kč">až 9 600 Kč</span>
    <span class="av-counter-label">cílová sazba za výkon</span>
    <span class="av-counter-foot">vs. 90 Kč v 2025</span>
  </div>
</div>
```

### Data atributy
- `data-value` — cílová numerická hodnota (povinné pro animaci; bez tisícových oddělovačů)
- `data-decimals` — počet desetinných míst (default 0)
- `data-prefix`, `data-suffix` — text před/po (volitelné, např. `" Kč"`, `"+"`, `"−"`)
- `data-duration` — doba animace v ms (default 1200, clamp 200–5000)

### Modifikátory bloku
- `av-counter-block-good`, `-warn`, `-bad`, `-neutral` — top border + barva čísla
- (default = červená, varianta `-neutral` = inkoust)

### ⚠️ Kdy NEpoužívat `data-value`

Animace `Intl.NumberFormat('cs-CZ')` přepíše innerText na formátované číslo —
což může zlikvidovat sémantiku původního obsahu. Pokud chceš zachovat plnou
`.av-counter` typografii (velké červené serif číslo) bez animace, jen vynechej
`data-value`. JS pak skip animaci, statický text zůstane.

| Anti-pattern | Co se stane | Fix |
|---|---|---|
| `data-value="2027">1. 1. 2027` | "2 027" — ztratí se den a měsíc | vynechej data-value |
| `data-value="1981">1981` | "1 981" — tisícový oddělovač u roku | vynechej data-value |
| `data-value="15">12–19` | "15" — range se zhroutí na point | vynechej data-value |
| `data-value="4" data-suffix="–8 měs.">4–8 měs.` | "4 –8 měs." během animace | vynechej data-value |
| `data-value="6.4" data-suffix=" %">+6,4 %` | "6,4 %" — chybí znaménko | přidej `data-prefix="+"` |

### Kdy použít
- 2–4 hero čísla na konci sekce („velký dopad")
- Inline zvýraznění klíčové **numerické** hodnoty v odstavci
- Pro **kontextové text** (data, roky, ranges) jen styling bez `data-value`
- **Ne** pro time-series — na to je `.av-timeline` nebo line chart

---

## 6. `.av-trend` — animovaná časová řada

SVG čárový graf, který se „nakreslí" (draw-on-scroll přes stroke-dashoffset),
když uživatel scrolluje do viewportu; body a popisky pak nabíhají se
zpožděním. Respektuje `prefers-reduced-motion` — tehdy statický finální stav.
Osa X je **úměrná roku**, ne pořadí bodu — nerovnoměrné řady (2000, 2015,
2021…) se nekreslí jako rovnoměrné. Popisky hodnot nesou první, poslední a
minimální bod; ostatní body jen tečku.

### Markup

```html
<figure class="av-trend" data-unit="%">
  <figcaption class="av-trend-h">Podíl plně kojených při propuštění (ČR)</figcaption>
  <div class="av-trend-chart"
       data-points='[{"year":2000,"value":90.6},{"year":2021,"value":72.4},{"year":2024,"value":75.1}]'
       data-min="66" data-max="96"
       data-break-year="2020" data-break-label="změna vykazování"></div>
  <p class="av-trend-note">Zdroj: ÚZIS — NRRZ…</p>
</figure>
```

### Data atributy

| Atribut | Kde | Význam |
|---|---|---|
| `data-points` | `.av-trend-chart` | JSON pole `{year, value}` (min. 2 body) |
| `data-unit` | chart nebo figure | jednotka k popiskům hodnot |
| `data-min` / `data-max` | `.av-trend-chart` | rozsah osy Y (default: rozsah dat ±12 %) |
| `data-break-year` | `.av-trend-chart` | svislá přerušovaná linka (změna metodiky) |
| `data-break-label` | `.av-trend-chart` | popisek break linky |

### Kdy použít

- Vývoj jednoho ukazatele v čase, kde tvar křivky JE sdělení (pokles → dno →
  obrat), typicky na landing pages (Týdny zdraví) a v článcích.
- NE pro srovnání více sérií (zatím jedna čára) — na to `.av-bar-compare`
  nebo `.av-data-table`.

Pure geometrie je exportovaná jako `trendGeometry(points, {min, max})`
(testovatelná bez DOM, `tests/article-visuals.test.js`).

## 7. `.av-stack` — stohované karty pro textové srovnání

Pro srovnání, kde buňky nesou **věty, ne čísla**: tvrzení × zdroj × verdikt,
téma × kdo × citát, varianta × dopad. `.av-data-table` je na to špatně —
první sloupec má `white-space: nowrap` a na mobilu celá tabulka scrolluje,
takže dlouhý text přeteče mimo obrazovku (zjištěno v článku
`obcan-v-siti-ochrana-verejneho-zdravi-2026`). Karty se stohují pod sebe,
na viewportu ≥ 640 px volitelně do dvou sloupců.

### Markup

```html
<figure class="av-figure">
  <figcaption class="av-figure-h">Tvrzení z měsíčníku vedle indikátorů</figcaption>
  <ol class="av-stack">
    <li class="av-stack-item av-stack-item-good">
      <h4 class="av-stack-h">293 nových diagnóz HIV v roce 2025 (Fošum, Dlouhý)</h4>
      <p class="av-stack-meta"><a href="indikator-hiv_nove_diagnozy.html">Nově diagnostikované případy HIV</a> · 2,7 na 100 000 (2025) · EU 5,3</p>
      <p class="av-stack-body"><strong class="av-good">Sedí.</strong> 2,7 na 100 000 odpovídá 293 případům…</p>
    </li>
    <li class="av-stack-item">
      <h4 class="av-stack-h">Roztříštěnost 17 organizací</h4>
      <p class="av-stack-meta">Vepřek · Fošum · Smejkal</p>
      <blockquote class="av-stack-quote">„Covid jsme zvládli výjimkami, dočasnými zákony a obrovským nasazením lidí, ne systémem.“ <cite>Matyáš Fošum</cite></blockquote>
    </li>
  </ol>
  <p class="av-figure-note">Zdroj: …</p>
</figure>
```

### Části karty
- `av-stack-h` — titulek (serif, 1 řádek až 2)
- `av-stack-meta` — malý muted řádek: autoři, indikátor s hodnotou, datum (odkazy dědí barvu)
- `av-stack-body` — věta/dvě sans; úvodní verdikt zvýrazni `<strong class="av-good|av-warn|av-bad|av-mut">`
- `av-stack-quote` — doslovný citát (serif kurzíva) s `<cite>` autora

### Modifikátory
- `av-stack-item-good | -warn | -bad | -neutral` — barva levé linky (verdikt)
- `av-stack-cols` na `<ol>` — dva sloupce od 640 px (vhodné pro 4–6 krátkých karet)

### Kdy použít
- Tvrzení vs. indikátor (verdikt + zdůvodnění)
- „Kdo co říká“ — téma × jména × citát
- Jakékoli srovnání se 2+ větami v buňce; pro čísla zůstává `.av-data-table`

### Sourozenec: `.av-quote` — samostatný citát v toku textu

Pro doslovný výrok mimo kartu (referát „co kdo říká“, rozhovor, stanovisko).
Serif kurzíva s červenou levou linkou a `<cite>` s autorem a zdrojem.

```html
<blockquote class="av-quote">
  <p>„Připravenost se nekupuje za pochodu. Laboratoře, data a vyškolení lidé musejí existovat dřív, než hrozba přijde.“</p>
  <cite>Matyáš Fošum, Občan v síti 9/2026</cite>
</blockquote>
```

Pravidlo: citát je **doslovný** (ověřitelný ve zdroji), zkrácení značí „…“, autor
a zdroj jsou vždy v `<cite>`. Max 2–3 věty; delší pasáž patří do prózy s uvozovkami.

---

## Migrace z existujících patternů

Existující CSS třídy v `styles.css` jsou bohaté, ale nesourodé. Postupná migrace
(scope mimo etapu 7) — ekvivalence:

| Stávající | AV ekvivalent | Poznámka |
|---|---|---|
| `cmp-funnel` + `cmp-stage` | `av-flow` | Mapování `cmp-stage-bad/good` → `av-flow-step-bad/good`. |
| `rpp-timeline` | `av-timeline` | Markup struktura téměř identická. |
| `article-flow` (in/out 2-sloupcový) | `av-data-table` 2-col **nebo** ponechat | Specifický pattern „funguje × nefunguje". |
| `drg-scenarios` | `av-data-table` | Třídy `drg-bad`, `drg-cap` → `av-bad`, `av-mut`. |
| `waffle-100` | ponechat (specifický 100-cell vizuál) | AV `bar-compare` neřeší 100-cell. |
| `sha-donut` | ponechat (specifický donut) | AV nemá pie/donut variantu. |
| `vakc-gauge`, `kapitace-stairs` | ponechat (case-specific) | Mimo rozsah generického DS. |
| `stat-num`, `num-big`, `big-number`, `hero-stat` | `av-counter` | Animace + jednotné formátování. |
| `cekani-table`, `hly-compare`, `sha-comp-grid` | `av-data-table` | Sjednotit při dalším auditu. |

Migrace je **opt-in** — staré třídy zůstávají funkční, dokud nebude separátní
PR „AV migrace". Nové články píš v `.av-*` označení.

---

## JS API

```js
import { enhanceArticleVisuals } from './article-visuals.js';

// Auto-bootstrap (volá se z clanky.js):
enhanceArticleVisuals();

// Manuálně po pozdějším insertu HTML:
const section = document.querySelector('#novy-blok');
enhanceArticleVisuals(section);
```

Pure helpery (testovatelné):
- `barWidthPct(value, max)` → 0–100
- `formatNumber(value, decimals)` → `"154,6"` (cs-CZ locale)
- `easeOutQuart(t)`, `clampInt(v, min, max, fallback)`

## Testy AV

`05_M1_Starter/tests/article-visuals.test.js` — pure logika + smoke test
(import v `clanky.js`, existence této dokumentace, popsané všechny 5 komponent).
DOM-závislé části testujeme nepřímo přes existenci AV markup v cílových
článcích (které jsou auditovány v `VISUAL_INVENTORY_*.md`).

```bash
cd 05_M1_Starter
npm test
```

---

# 2. Page-level komponenty

Komponenty mimo články — používané na homepage, hubu článků a meta-stránkách.
Na rozdíl od AV nejsou generické (mají per-stránka kontext), ale jsou opakovaně
použitelné v rámci své domény.

## 2.1 Hub matrix — `.hub-matrix-*`

Mřížka navigačních dlaždic s vizuálním vážením podle početu položek. Použito na
`clanky.html` (témata × počet článků) a v menším rozsahu na `index.html` (hub
modulárních odkazů).

| | |
|---|---|
| **Zdrojový kód** | `src/clanky.js` (renderer `hub-matrix-tile`), `src/app.js` (homepage hub) |
| **CSS** | `.hub-matrix-*`, `.hub-section-*`, `.hub-stat-*` v `styles.css` |
| **Použito na** | `clanky.html`, `index.html` |

### Markup

```html
<section class="hub-matrix-section" aria-labelledby="hubMatrixH">
  <div class="ed-kicker">Mapa korpusu</div>
  <h3 class="hub-section-h" id="hubMatrixH">Procházet podle oblasti</h3>
  <p class="hub-matrix-lead">Osm tematických oblastí…</p>
  <div class="hub-matrix-grid" id="hubMatrix" role="navigation">
    <button class="hub-matrix-tile hub-matrix-tile-l" data-topic="financovani">
      <span class="hub-matrix-tile-label">Financování</span>
      <span class="hub-matrix-tile-count">18</span>
    </button>
    <button class="hub-matrix-tile hub-matrix-tile-m" data-topic="prevence">…</button>
    <button class="hub-matrix-tile hub-matrix-tile-s" data-topic="eu-rules">…</button>
  </div>
</section>
```

### Modifikátory velikosti

| Třída | Velikost | Kdy |
|---|---|---|
| `hub-matrix-tile-l` | velká | ≥ 66 % maxima v setu |
| `hub-matrix-tile-m` | střední | 33–66 % |
| `hub-matrix-tile-s` | malá | < 33 % |

Velikost se počítá v JS (`renderHubMatrix(articles)` v `clanky.js`) podle
proporcionálního zastoupení tématu v korpusu.

### Statistiky nad matrix — `.hub-stat-*`

```html
<div class="hub-stats">
  <div class="hub-stat">
    <span class="hub-stat-num av-counter" data-value="65" id="statPublished">—</span>
    <span class="hub-stat-lbl">vydaných článků</span>
  </div>
  <div class="hub-stat">
    <span class="hub-stat-num av-counter" data-value="12" id="statUpcoming">—</span>
    <span class="hub-stat-lbl">v přípravě</span>
  </div>
</div>
```

## 2.2 Scorecard — `.scorecard` / `.sc-*`

Souhrnný přehled signálů (good/warn/bad/neutral). Na homepage nad seznamem
indikátorů.

| | |
|---|---|
| **CSS** | `.scorecard`, `.sc-tile`, `.sc-good/-warn/-bad/-neutral/-total`, `.sc-num`, `.sc-lbl` |
| **Použito na** | `index.html` |

### Markup

```html
<div class="scorecard" id="scorecard" role="region" aria-label="Souhrnný přehled signálů">
  <div class="sc-tile sc-total">
    <span class="sc-num" id="scTotal">80</span>
    <span class="sc-lbl">Celkem</span>
  </div>
  <div class="sc-tile sc-good">
    <span class="sc-num" id="scGood">23</span>
    <span class="sc-lbl">Dobré</span>
  </div>
  <div class="sc-tile sc-warn">…</div>
  <div class="sc-tile sc-bad">…</div>
  <div class="sc-tile sc-neutral">…</div>
</div>
```

Hodnoty se plní z JS po načtení `data/indicators.json` (`countSignals(indicators)`).

## 2.3 Dim grid — `.dim-*` / `.dimnav-*`

Šest dimenzí kvality (přístupnost, kvalita, efektivita, equity, udržitelnost,
bezpečnost) jako grid + sub-navigace. Na homepage a v `hspa-prehled.html`.

| | |
|---|---|
| **Zdrojový kód** | `src/app.js` (homepage), `src/hspa-prehled.js` (přehled) |
| **CSS** | `.dim-card`, `.dim-card-h`, `.dim-card-desc`, `.dim-card-stat`, `.dim-card-link`, `.dimnav-*` |
| **Použito na** | `index.html`, `hspa-prehled.html` |

### Markup

```html
<div class="dim-grid">
  <a class="dim-card" href="hspa-prehled.html#dim-accessibility">
    <span class="dim-card-icon">🚪</span>
    <h3 class="dim-card-h">Přístupnost</h3>
    <p class="dim-card-desc">Mohu se dostat k péči včas?</p>
    <span class="dim-card-stat">
      <span class="av-counter" data-value="12">12</span> indikátorů
    </span>
  </a>
  <!-- × 6 dimenzí -->
</div>
```

Data: `data/dimensions.json` (`dimensions: [{id, name, description, icon, indicator_ids}]`).

## 2.4 Finance donut — `.finance-*`

Donut graf + dlaždice se segmenty výdajů zdravotních pojišťoven. Pouze na
homepage, jediná stránka, která používá Chart.js (canvas).

| | |
|---|---|
| **Zdrojový kód** | inline v `src/app.js`, sekce `renderFinanceDonut()` |
| **CSS** | `.finance-lead`, `.finance-wrap`, `.finance-chart-*`, `.finance-tile-*`, `.finance-cta-*` |
| **Použito na** | `index.html` (jediná stránka s Chart.js) |

### Markup

```html
<div class="finance-wrap">
  <div class="finance-chart-wrap">
    <canvas id="financeDonut" aria-label="Donut graf struktury úhrad ZP"></canvas>
    <div class="finance-chart-center" aria-hidden="true">
      <div class="finance-chart-center-value">
        <span class="av-counter" data-value="459" data-duration="1600">0</span>
      </div>
      <div class="finance-chart-center-unit">mld Kč</div>
      <div class="finance-chart-center-year">2023</div>
    </div>
  </div>

  <div class="finance-tiles">
    <a class="finance-tile finance-tile-luzkova" href="indicator.html?id=podil_vydaje_luzkova_pece">
      <span class="finance-tile-fill" data-target-width="55.9"></span>
      <span class="finance-tile-dot"></span>
      <span class="finance-tile-label">Lůžková péče</span>
      <span class="finance-tile-value">
        <span class="av-counter" data-value="55.9" data-decimals="1">0</span>&nbsp;%
      </span>
      <span class="finance-tile-abs">
        <span class="av-counter" data-value="256.7" data-decimals="1">0</span>&nbsp;mld&nbsp;Kč
      </span>
    </a>
    <!-- ambul, leky, other -->
  </div>
</div>

<aside class="finance-cta">
  <p class="finance-cta-text">Stojí za přečtení…</p>
  <a class="finance-cta-link" href="clanek-financovani-segmenty-2026.html">Číst článek →</a>
</aside>
```

### Klíčové detaily

- `data-target-width="55.9"` — bar fill animace (procenta šířky) animovaná IntersectionObserverem
- `av-counter` uvnitř — count-up animace
- Hard-coded hodnoty v HTML (data nejdou z `indicators.json`) — homepage hero content
- Chart.js načítán z CDN přes `<script src=…>` v `<head>`

## 2.5 Podcast card — `.podcast-*`

Karta posledního dílu podcastu na homepage.

| | |
|---|---|
| **CSS** | `.podcast-card`, `.podcast-cover`, `.podcast-meta`, `.podcast-title`, `.podcast-cta` |
| **Použito na** | `index.html` |

### Markup

```html
<aside class="podcast-card">
  <img class="podcast-cover" src="assets/podcast-cover.jpg" alt="">
  <div class="podcast-body">
    <span class="podcast-meta">Díl 7 · 14 minut · Spotify</span>
    <h3 class="podcast-title">Kam plyne 459 miliard</h3>
    <p class="podcast-desc">Rozhovor s ekonomkou o struktuře výdajů.</p>
    <a class="podcast-cta" href="https://open.spotify.com/show/…">Poslechnout →</a>
  </div>
</aside>
```

## 2.6 Gap section — `.gap-*`

Sekce „co nám chybí" — vizualizace mezery mezi 122 indikátory rámce a 80 v
dashboardu. Progress bars per doména.

| | |
|---|---|
| **Zdrojový kód** | `src/hspa-prehled.js` (renderer) |
| **CSS** | `.gap-section`, `.gap-row`, `.gap-domain`, `.gap-progress`, `.gap-progress-fill`, `.gap-stats` |
| **Použito na** | `hspa-prehled.html`, částečně `index.html` |

### Markup

```html
<section class="gap-section">
  <h3 class="gap-section-h">Co nám chybí</h3>
  <p class="gap-section-lead">
    Z <strong data-stat="frameworkTotal">122</strong> indikátorů máme
    <strong data-stat="hspaCount">71</strong>. Zbývá <strong data-stat="hspaGap">51</strong>.
  </p>

  <div class="gap-rows">
    <div class="gap-row" data-domain="Zdravotní stav">
      <span class="gap-domain">Zdravotní stav</span>
      <div class="gap-progress" aria-label="9 z 12 indikátorů">
        <span class="gap-progress-fill" data-target-width="75"></span>
      </div>
      <span class="gap-progress-text">9 / 12</span>
    </div>
    <!-- × 12 domén -->
  </div>
</section>
```

`data-target-width` se animuje při scrollu (IntersectionObserver, ease-out).

## 2.7 AI disclaimer — `.ai-*`

Banner upozorňující, že část obsahu byla vygenerována AI. Zobrazuje se na
úvodu článku (pod hlavičkou) a v patičce sekcí.

| | |
|---|---|
| **CSS** | `.ai-disclaimer`, `.ai-disclaimer-icon`, `.ai-disclaimer-text`, `.ai-disclaimer-link` |
| **Použito na** | některé `clanek-*.html` (kde audit-status v metadatech to vyžaduje), o-projektu.html |

### Markup

```html
<aside class="ai-disclaimer" role="note">
  <span class="ai-disclaimer-icon" aria-hidden="true">🤖</span>
  <span class="ai-disclaimer-text">
    Tento text vznikl s pomocí AI a byl redakčně ověřen.
    <a class="ai-disclaimer-link" href="o-projektu.html#metodika">Více o metodice</a>
  </span>
</aside>
```

## 2.8 Audit banner — `.audit-*` / `.disclaimer-*`

Top-of-page banner zobrazený nad článkem podle hodnoty `audit-status` v
`data/articles.json`. Renderuje `src/clanky.js` na load.

| Audit status | Banner | Barva |
|---|---|---|
| `verified` | žádný | — |
| `review-pending` | „Tento článek čeká na redakční review." | žlutá |
| `partial` | „Text ověřen, čísla čekají na aktualizaci." | žlutá |
| `flagged` | „Pozor — nalezený problém v textu/datech." | červená |
| `draft-flagged` | „Draft s otevřenými problémy. Nepublikováno." | červená |

### Markup

```html
<div class="audit-banner audit-banner-warn" role="status">
  <span class="audit-banner-icon" aria-hidden="true">⚠️</span>
  <span class="audit-banner-text">
    <strong>Review pending</strong> — Článek byl nedávno upraven a čeká na redakční ověření.
  </span>
  <a class="audit-banner-link" href="redakce.html">Otevřít redakci →</a>
</div>
```

CSS modifikátory: `audit-banner-warn` (žlutá pro review-pending/partial),
`audit-banner-bad` (červená pro flagged/draft-flagged).

## 2.9 Doložka — `.dlz-*`

Klikatelné doložky kvantitativních tvrzení v článcích. Číslo v textu, které je
evidované v registru tvrzení, se obalí nenápadným chipem — klik otevře panel
s průkazem původu (metrika, hodnota + rok z textu, párovaný indikátor, aktuální
hodnota datového kontraktu, primární zdroj). K tomu badge v `.article-meta`
(„N čísel s doloženým původem“) a agregované statistiky korpusu na
`redakce.html#duveryhodnost` (sloty `[data-dlz-stat]`, plní `src/redakce.js`).

| | |
|---|---|
| **CSS** | `.dlz-chip`, `.dlz-mark`, `.dlz-panel`, `.dlz-badge` |
| **JS** | `src/dolozka-engine.js` (čistá logika — drift, párování, statistiky; bez DOM), `src/dolozka-inline.js` (DOM — offset mapping, chipy, panel) |
| **Data** | `data/claims.json` (registr tvrzení) + `data/indicators.json` (kontrakt) |
| **Použito na** | `clanek-*.html` (chipy + panel + badge), `redakce.html#duveryhodnost` (statistiky) |

### Stavová logika (driftStatus)

| Stav | Podmínka | V panelu |
|---|---|---|
| `current` ✓ | relation `exact` + check `auto` + hodnota odpovídá kontraktu | „Odpovídá datovému kontraktu“ |
| `changed` ⚠ | relation `exact` + check `auto` + kontrakt dnes uvádí jinou hodnotu | „Kontrakt dnes uvádí X — text vznikl s hodnotou Y" |
| `reference` · | vše ostatní (manual / related / bez `indicator_id`) | „Referenční údaj“ + `source_note`, bez verdiktu |

Chipy nesou `data-dlz-status`, sufix ✓/⚠ řeší CSS přes `::after`. Jen design
tokeny, dark mode výhradně přes `[data-theme="dark"]`.

## 2.10 Primitivy srovnávače (`.zpv-`)

Grafové primitivy srovnávače pojišťoven — `05_M1_Starter/src/zp-viz.js`
(balíčky P1.2 + P2.1, `PLAN-SROVNAVAC-POJISTOVEN.md` § 2.4). Čisté funkce:
data + options → HTML/SVG string, bez DOM a bez knihoven; testy
`tests/zp-viz.test.js`. CSS v sekci `/* === Srovnávač pojišťoven: vizuální
primitivy … (.zpv-) === */` na konci `styles.css`.

**Společný kontrakt** (staví na něm `src/zp-interact.js` a `src/pojistovny.js`):

- Grafy vrací `<figure class="zpv zpv-figure zpv-<typ>">` s `<figcaption class="zpv-cap">`
  (title · sub · meta · „Zdroj: …“), plochou `.zpv-plot` s `role="group"` +
  složeným `aria-label` (všechny hodnoty) a tabulkovým dvojčetem
  `<details class="zpv-table"><summary>Zobrazit jako tabulku</summary>…`.
  Matice (heatmap, dotMatrix, coverageMatrix) jsou rovnou `<table>` ve
  fokusovatelném `.zpv-scroll` se sticky prvním sloupcem — dvojče nemají.
  *Proč ne `figure role="img"`:* role img má „children presentational“, schovala
  by tabulku i fokusovatelné marky (axe `nested-interactive`, serious). Každý
  mark proto nese vlastní `role="img"` + `aria-label`.
- Datový mark: třída `zpv-mark`, `data-zp="<kód ZP>"` nebo `data-key="<klíč>"`,
  barva `var(--zpv-mark-color, var(--ink))` (výchozí inkoust, `opacity:.85`).
  Fokusovatelné marky mají `tabindex="0"` + `data-tip` (hodnota · rok · zdroj);
  řádek (`.zpv-row`, hit area ≥ 26 px) nese stejné `data-zp`/`data-tip`.
  U `indexedLines` je fokus/tip na `<g class="zpv-series">` (+ průhledná 24px
  `.zpv-hit` cesta), `path`/`circle` uvnitř jsou `zpv-mark` bez tabindexu.
- Tooltip (`src/zp-interact.js`, `TIP_SELECTOR = '.zpv-mark, [data-tip]'`):
  hover i focus na marku **nebo na libovolném prvku s `data-tip`** (buňky heatmapy,
  dot matrix, matice pokrytí, semaforu; řádek baru). Mark bez vlastního `data-tip`
  (kolečko v dot matrix) bere text z nejbližšího předka s `data-tip`. Buňka heatmapy
  má `tabindex="0"` jen tehdy, když nese popis (`cell().tip`) — jinak by tooltip jen
  opakoval viditelný text; popis je vždy i v `sr-only`.
- Barvy ZP: `.zpv [data-zp="111"] { --zpv-zp: var(--zp-111) }` … pro 7 kódů;
  `.zpv-figure.is-colored .zpv-mark` bere `--zpv-zp` vždy (segmentedBar,
  indexedLines). Zvýraznění „Moje pojišťovna“ dodává jiný balíček přes
  `--zpv-mark-color`. Části bez identity ZP (`data-key`) v segmentedBar dostanou
  `data-slot="0…4|other"` = tóny inkoustu.
- Animace: `data-zpv-anim="bar|seg|line|dot|count"` + `--i` (stagger 60 ms).
  Skryté jen pod `main.zpv-anim-ready`, odhalí je `.is-in`; pravidla jsou
  v `@media screen and (prefers-reduced-motion: no-preference)` → bez JS,
  v tisku i při reduce je vidět konečný stav. Count-up (`.zpv-count`) řeší JS.
- Null hodnota se nikdy nekreslí, píše se „nedohledáno“ (`NA_TEXT`).
- Inline `style=` jen `--w`, `--i`, `--x` (nulová osa a záporné bary `rankedBars`
  s `allowNegative`) a `width` (segmenty, spojnice dumbbellu).
- Čísla: `fmtValue()` píše záporné hodnoty typografickým minus „−“ (U+2212) a jednotku
  přes nezlomitelnou mezeru; count-up (`fmtCount()` v `zp-interact.js`) dává stejný text,
  takže animace „−7,5“ nepřepíše na „-7,5“.

| Funkce | Vstup | Výstup / poznámky |
|---|---|---|
| `rankedBars(items, {title, sub, unit, dec, ref:{value,label,kind:'zone-below'\|'zone-above'\|'line'}, sort:'desc'\|'none', maxv, source, sortNote, allowNegative, signed})` | `items[{kod\|key, label, value, rok?, zdroj?, note?, tip?}]` | HTML bary ≤ 20 px, 4px zaoblená špička, hodnota na špičce (rezerva `zpv-vw-s/m/l`); reference = pás 8 % nebo hairline v tracku (hodnota má podklad v barvě povrchu, linka ji nepřeškrtne), popisek v záhlaví; pod seřazeným grafem „Řazeno podle hodnoty, nejde o hodnocení“ (`sortNote:false` vypne). **`allowNegative:true`** = diverging bar: nulová osa `.zpv-zero` (`--x`), záporné bary rostou doleva (`.zpv-bar--neg`, zaoblení vlevo), hodnota vlevo od špičky (`.zpv-val--neg`), rezerva pro popisek i vlevo; jedna barva, směr nese poloha a znaménko. Bez záporných hodnot je výstup shodný jako bez volby. **`signed:true`** = kladné hodnoty dostanou „+“ (záporné mají „−“ vždy) — pro změny („Změna kmene 2015 → 2025“) |
| `segmentedBar(parts, {title, sub, unit, dec, maxParts:6, otherLabel:'Ostatní', source})` | `parts[{kod\|key, label, value}]` | tall bar 28 px, 2px mezery, podíl uvnitř od 14 % (7–14 % jen v kontejneru ≥ 720 px), legenda názvů v pořadí segmentů, fold zbytku do „Ostatní“; tabulka nese všechny části |
| `statTiles(tiles, {title?})` | `tiles[{value, unit, label, meta, decimals, prefix}]` | `<ul class="zpv zpv-stats">`; `<b class="zpv-count" data-value data-decimals>` s konečnou hodnotou jako textem, proporcionální číslice |
| `meter(value, {max, min, label, thresholds:[{at,signal}], text, unit, dec})` | číslo | `role="meter"` + `aria-valuenow/min/max/valuetext`; track = světlejší krok barvy signálu (`good/warn/bad/neutral`) |
| `indexedLines(series, {title, sub, base:'first'\|rok, source, unit, dec})` | `series[{kod\|key, label, points[{year, value}]}]` | SVG `viewBox 0 0 360 232`, index základ = 100, jedna osa, hairline mřížka, 2px čáry (`pathLength=1`), koncové tečky r 4 s prstencem, direct labels s leader lines (při přeplnění jen legenda), legenda vždy; dvojče = řádek na rok (index + absolutní hodnota) |
| `dumbbell(items, {title, sub, unit, dec, fromLabel:'plán', toLabel:'skutečnost', source, sort, maxv})` | `items[{kod\|key, label, from, to}]` | HTML; „from“ prázdné kolečko `--ink-mut`, „to“ plný mark; hodnota vždy u plného bodu (při poklesu vlevo od něj přes `--x`, není-li místo, za prázdným bodem); osa od 0,9 × minima, když by body ležely v úzkém pásu (v záhlaví „Osa nezačíná nulou“); `sortNote` jako u `rankedBars`; rozdíl v % v tooltipu a v tabulce |
| `heatmap(rows, cols, cell, {title, sub, levels, source, sortable:true, rowHeader, foot})` | `cell(row,col) → {level:0..3\|null, text?, tipText?, tip?}` | `<table class="zpv-matrix zpv-heat">`, `td.zpv-cell[data-level]` s textem stupně (nebo vlastním `text`, např. počtem), popis v `data-tip` + `sr-only` (`tipText` = co stojí za dvojtečkou v tooltipu, výchozí `text`; `foot` = věta `p.zpv-foot` pod legendou); rampa `--zpv-ramp-0..3` (light `--paper2`→`#1c5cab`, dark →`#6da7ec`); hlavičky `button.zpv-sort[data-col]` + `aria-sort="none"` (chování jinde); skrytá věta `[data-zpv-sortnote]` („Řazeno podle stupně, nejde o hodnocení pojišťoven“), kterou po prvním seřazení odkryje `zp-interact.js` |
| `dotMatrix(rows, cols, cell, {title, sub, scoreLabel:'n/10', source, rowHeader})` | `cell → true\|false\|'partial'\|null` | kolečka `.zpv-pip--yes/no/part` s `role="img"` + `aria-label`, „—“ pro null; poslední sloupec `meter` (ano = 1, částečně = 0,5, / počet známých) |
| `coverageMatrix(rows, cols, cell, {title, sub, source, labels, rowHeader})` | `cell → 'ano'\|'castecne'\|'ne'\|null\|{stav, tip}` | stav vždy ikona (✓ ½ ✕) + text, ikona v `--good/--warn/--bad`, text v inkoustu (SC 1.4.1) |

Pomocné exporty: `foldParts`, `indexSeries`, `niceTicks`, `dodgeLabels`,
`meterSignal`, `dotScore`, `diffPct`, `sortDesc`, `pct`, `fmtValue`,
`NA_TEXT`, `ZP_KODY`, `HEAT_LEVELS`, `COVERAGE_STATES`.

**Heatmapa s počtem (nabídka prevence, `buildPrevHeatmap`).** Barva buňky zůstává
redakční stupeň (`level`, rampa a legenda se čtyřmi slovy se nemění, řazení jede
podle `data-level`), ale **text v buňce je počet nalezených položek** — částí
`popis` oddělených čárkou nebo středníkem (`pocetPolozek`: „screeningy, omezené
benefity“ = 2; prázdný popis = „—“). Tooltip říká stupeň a co rešerše našla
(`tipText: 'stupeň základní'`, `tip: 'popis rešerše má 2 položky: …'`).
Pod legendou je povinná věta `foot` „Číslo v buňce = počet položek v textu rešerše
(části popisu oddělené čárkou nebo středníkem), ne ověřený počet programů: záleží na
podrobnosti zápisu … Odstín = redakční stupeň.“ Číslo je počet položek v textu
rešerše („HPV, klíšťovka, chřipka“ = 3, „široká škála očkování“ = 1), ne počet
programů ani kvalita či objem; proto stupeň zůstává odstínem a nehodnotí se podle
čísla (nález Codex na PR #1354).

**Stáří dat (`src/pojistovny-stari.js`).** Každá podstránka srovnávače ukazuje
(1) pod `.zpc-mod-head` (na přehledu v hero) jednu větu `p.zpc-stari` „Data: CRP
2025 · MZ 2024 · VZ 2024 (OZP 2025, ZPŠ 2020)“ a (2) nad patičkou „Zdroje dat
srovnávače“ sbalený `details.zpc-acc.zpc-stari-acc` „Stáří dat na této stránce“
s tabulkou dataset · k datu/rok · zdroj · stav. Obojí skládá `stariRadky()` ze
**stejného registru** (`STARI_REGISTR`), který čte roky a data za běhu z datasetů,
které stránka načítá (`rok_crp`, `rok_hospodareni`, `rok_vz`, `reserse.datum`,
`ref_datum`, `stav_k`, `generated_at`); řádek, jehož soubor stránka nenačetla, se
vynechá. Míchají-li se na stránce dva roky téže veličiny (náklady 2024 a 2025,
výroční zprávy o prevenci 2020/2024/2025), blok přidá `p.zpc-stari-warn`
(„Pozor, míchají se roky …“) a summary dostane poznámku „míchají se roky“.
Nový dataset = jeden řádek v registru (`vyber(dataset) → {kDatu, kratce, roky,
stav}`, `stranky` = kde se ukazuje, `velicina` = skupina pro detekci míchání).

**Záložky srovnávače (`.zpc-tabs`)** jsou ve dvou skupinách (`ZP_SKUPINY` v
`src/pojistovny-shell.js`): „Pro pojištěnce“ vlevo (Přehled, Kmen a hospodaření,
Prevence, Aplikace, Zdravotní gramotnost) a „Pro redakci a data“ vpravo
(`.zpc-tabs-grp--redakce`: Metodika a semafor, Indikátory a data) — písmo 13 px,
za svislým oddělovačem. Každá skupina je vlastní `<ul>` pojmenovaný skrytým
`span.zpc-tabs-lbl.sr-only` (`aria-labelledby`). Na úzkém displeji se celý pás
posouvá do stran a skupiny jdou za sebou. Rozcestník na přehledu (`temaKartyHtml`)
má totéž dělení: velké karty `.zpc-tema-card` a pod nadpisem „Pro redakci a data“
(`.zpc-ov-h3`) menší `.zpc-tema-card--mini` bez věty.

**Mobil (indexedLines):** SVG se škáluje rovnoměrně (žádné
`preserveAspectRatio="none"`). ViewBox 360 je šitý na telefon (390px viewport ≈
358px graf → text 12 jednotek ≈ 12 px). Na širších kontejnerech SVG končí na
`max-width: 600px` a container query ≥ 480 px zmenší písmo na 9 jednotek
a čáru na 1,5 → text 12–15 px, čára 2–2,5 px. Popisky se rozmísťují pro
12 jednotek (horší případ).

---

# 3. Animation patterns

Všechny animace v projektu sdílí stejné principy. Implementace v
`src/article-visuals.js` (helpery + IntersectionObserver bootstrap) a
inline v některých page modulech (např. `src/app.js` pro finance-tile-fill).

## 3.1 IntersectionObserver bootstrap

Animace se spouští, **až když element vstoupí do viewportu** — ne při loadu.
To zachová percieved performance a respektuje user attention.

```js
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    if (entry.target.dataset.avInit === '1') return;  // idempotence
    entry.target.dataset.avInit = '1';
    animate(entry.target);
    observer.unobserve(entry.target);
  });
}, { threshold: 0.2, rootMargin: '0px 0px -10% 0px' });

document.querySelectorAll('.av-counter, .finance-tile-fill, .gap-progress-fill')
  .forEach(el => observer.observe(el));
```

**Threshold 0.2** = element musí být alespoň z 20 % v viewportu.
**rootMargin -10%** = trigger se zpozdí, aby animace nezačala hned u horního okraje.

## 3.2 Count-up (`.av-counter`)

Implementace v `src/article-visuals.js`:

```js
function animateCounter(el, value, decimals, duration, prefix, suffix) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = prefix + formatNumber(value, decimals) + suffix;
    return;
  }
  const start = performance.now();
  function tick(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = easeOutQuart(t);
    el.textContent = prefix + formatNumber(value * eased, decimals) + suffix;
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function easeOutQuart(t) { return 1 - Math.pow(1 - t, 4); }
function formatNumber(v, d) {
  return new Intl.NumberFormat('cs-CZ', {
    minimumFractionDigits: d, maximumFractionDigits: d
  }).format(v);
}
```

**Klíčové detaily:**
- `Intl.NumberFormat('cs-CZ')` zajistí české formátování (desetinná čárka, tisícové mezery)
- `easeOutQuart` zpomalí ke konci — vizuálně „přistává" na čísle
- `prefers-reduced-motion` skipuje animaci, finální hodnota okamžitě
- Idempotence přes `data-av-init="1"` flag

## 3.3 Bar fills (`.finance-tile-fill`, `.gap-progress-fill`)

CSS-driven s JS triggerem. Inicializační stav `width: 0`, target přes
`data-target-width`. Po triggeru:

```js
function fillBar(el) {
  const target = parseFloat(el.dataset.targetWidth);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.style.width = target + '%';
    return;
  }
  el.style.transition = 'width 900ms cubic-bezier(0.22, 1, 0.36, 1)';
  requestAnimationFrame(() => { el.style.width = target + '%'; });
}
```

CSS:

```css
.finance-tile-fill,
.gap-progress-fill {
  display: block;
  height: 100%;
  width: 0;
  background: var(--accent);
}
```

## 3.4 Tabular numerals

Všechna animovaná čísla mají `font-variant-numeric: tabular-nums` v CSS.
Bez tohoto by se šířka čísla měnila s každou cifrou a vyvolávalo by to
„skákání" layoutu během animace.

```css
.av-counter,
.sc-num,
.hub-stat-num,
.gap-progress-text,
.finance-tile-value {
  font-variant-numeric: tabular-nums;
}
```

## 3.5 `prefers-reduced-motion`

Každá animační funkce nejdřív checkuje:

```js
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  // skip animation, set final state immediately
  return;
}
```

Týká se: count-up, bar fills, scroll progress, in-viewport fade-ins.
**Nevztahuje se na esenciální transitions** (hover, focus) — ty jsou OK.

## 3.6 Idempotence: `data-av-init="1"`

Všechny animované elementy se po inicializaci označí flagem `data-av-init="1"`.
Opakované volání `enhanceArticleVisuals()` (např. po `innerHTML` insert)
nezpůsobí duplicitní animaci.

```js
function enhance(root) {
  root.querySelectorAll('.av-counter:not([data-av-init="1"])').forEach(el => {
    initCounter(el);
    el.dataset.avInit = '1';
  });
}
```

Stejný flag respektují `finance-tile-fill`, `gap-progress-fill`, `av-bar-row-fill`.

## 3.7 Performance

- **RAF (requestAnimationFrame)** používá všechny animace — žádný `setTimeout`/`setInterval`
- **`observer.unobserve(el)`** po prvním spuštění — observer si neudržuje referenci na hotové elementy
- **Žádné JS scroll listenery** — vše přes IntersectionObserver
- **Žádné dependencies** — pure DOM + RAF + IntersectionObserver

---

## Per-stránka katalog komponent

| Stránka | AV komponenty | Page-level komponenty |
|---|---|---|
| `index.html` | counter (intenzivně), bar-compare ojediněle | scorecard, dim-grid, finance-donut, hub-matrix, podcast-card, gap-section |
| `clanek-*.html` | všech 5 | audit-banner (pokud non-verified), ai-disclaimer (občas) |
| `clanky.html` | counter (stats) | hub-matrix, hub-stats |
| `hspa-prehled.html` | counter | gap-section, dim-grid |
| `tematicke-linie.html` | counter | theme-cards (per-stránka, nenamespaceováno do AV) |
| `kraje.html` | counter | kraje-mapa (SVG, page-specific) |
| `pojistenci.html` | counter | pojistenci-atlas (SVG + Canvas, page-specific) |
| `prevence.html` | counter, bar-compare | prevention-cards, action-cards |
| `strategie.html` | counter | strategy-cards, responsibility-matrix, gantt |
| `glosar.html` | — | glossary-search, glossary-list |
| `indicator.html` | bar-compare, counter | indicator-card, cz-map |

---
*Verze 2.0 · květen 2026*

---

## Kurz: prostředí „Linky“

Platí jen pro `kurz.html` (`<body class="kur-linky">`, `src/kurz-linky.css` po `src/kurz.css`, mapa linek na úvodu
`src/kurz-linky-mapa.js` + `.css`). `kurz-laborator.html` a `kurz-trasovani.html` dál používají jen `kurz.css`.

- **Písmo** Overpass (`--serif` i `--sans`), `ascent-override` ho srovnává na střed řádku.
- **Plochy**: inkoust (`--inkoust`: lišta, linka modulu, kvíz) a papír; oddělený blok = `--paper2` s rohem 20 px, bez rámečku a stínu. Na inkoustu se tokeny `--ink` a `--paper` obrátí.
- **Červená** (`--tady`, na inkoustu `--tady-inkoust`) jen „tady jste“ a chybná odpověď. Hlídá `tests/kurz-linky.test.js`.
- **Barva linky** (`--linka` na `.kur-modul`, z `BARVY_LINEK`): číslo modulu, podtržení odkazů a zvýraznění v obrázcích přes `--akcent`; ten uvnitř kurzu nahrazuje i `--red`, takže starší komponenty se přebarví samy.
- **Zastávky** `.kur-bod`: hotovo = fajfka (`.kur-je-hotovo`), tady = červený střed (`.kur-je-tady`), kvíz = čtverec. Do 980 px je linka v lepivé hlavičce `.kur-osnova--lista`.
- **Kvíz**: jeden formulář, vidět je jedna otázka; skryté otázky zůstávají ve stránce, proto rozpracované odpovědi přežijí návrat do lekce.

## Kurz: obrázky v textu lekcí a barevná výjimka „semafor“

Obrázky lekcí kurzu (`data/kurz-grafiky.json`, kreslí `src/kurz-grafika.js`, styly `.kur-graf*` v `src/kurz.css`)
používají jen tokeny webu: inkoust, papír, odstíny `--graf-*` a červenou pro zvýraznění (`hi`).

**Jediná výjimka** je typ `stupne` ve variantě `skala` s `ramp: "semafor"`: pět polí v barvách značení potravin
A až E (`#038141`, `#85bb2f`, `#fecb02`, `#ee8100`, `#e63e11`), stejných ve světlém i tmavém režimu a stejných
jako ve videu (`SEMAFOR` v `social/reels/lib/vyklad-scene.js`). Důvod: bez skutečných barev by škála značení
zkreslovala. Pravidla:

- `ramp` smí být jen `"semafor"`, jen u `variant: "skala"` a jen s pěti stupni (`validujGrafiky`).
- Barvu nikdy nenese jen barva: pod škálou je seznam, kde má každý stupeň písmeno, popisek a řádek
  „barva pole: tmavě zelená / světle zelená / žlutá / oranžová / tmavě oranžová“ (`SEMAFOR` v `src/kurz-grafika.js`).
- Písmo na poli je bílé na tmavě zelené a tmavě oranžové, inkoustové na ostatních.
- Jinde v kurzu ani na webu se tyto barvy nepoužívají.
