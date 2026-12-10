# Samostatná doména pro pohotovosti — druhý výstup repa

**Stav (10. 12. 2026): samostatný web běží na https://pohotovost.app (Vercel projekt `pohotovost-app`, `www` → 308 na doménu bez `www`); HSPA Monitor staré adresy přesměrovává 301 (krok 4). Zbývá Plausible a přihlášení sitemapy v Search Console.**

## Rozhodnutí

Vyhledávání pohotovostí („Kde je nejbližší pohotovost, která má otevřeno“ + 75 okresních stránek) se vyvádí
na vlastní doménu jako **druhý výstup téhož repa**, ne jako oddělený projekt. Důvody (rozbor 7. 9. 2026):

- Uživatel pohotovostí je ve stresu, na mobilu, často v noci; přichází z Googlu na dotaz „pohotovost Klatovy“ a
  HSPA ho nezajímá. Na HSPA Monitoru dostával celý shell dashboardu: navigaci, masthead, newsletter a popupy
  („Týdny zdraví“, vedra). Newsletter popup u člověka, který hledá dětskou pohotovost ve tři ráno, je škodlivý.
- Nástroj přitom vznikl z analýzy reformy 290/2025 a jeho zjištění (registr pohotovostí s provozní dobou neexistuje,
  kraje mají otevřená data jen ze čtvrtiny, dojezdová bílá místa) jsou HSPA obsah — ten na HSPA Monitoru zůstává.
- Neutrální servisní značka se dá nabídnout krajům, záchrankám a NZIP k odkazování; PWA s offline režimem se
  s vlastní ikonou a jménem chová jako aplikace.

**Dělba:** nová doména = vyhledávání, „Co dělat teď“, rozcestník „Kam s tím?“, poradní linky ZZS, EN/UK, okresní
stránky, offline režim, hlášení změn. HSPA Monitor = dojezdová analýza, pokrytí po krajích, plnění zákonného
minima, kontext reformy (indikátory + článek) a odkaz „najít pohotovost“ na novou doménu.

## Doména

**pohotovost.app** (rozhodnutí vydavatele z 10. 12. 2026). Kanonická je adresa bez `www`; `www` se na ni přesměrovává.
Starší kandidát z rešerše ze 7. 9. 2026 (`kdejepohotovost.cz`) tím padá; `pohotovosti.cz` i `pohotovost.cz` jsou obsazené.

Doména je jediná hodnota, kterou je při změně nutné přepsat: `data/pohotovosti-site.json` → `host` + `url`.

Stav k 10. 12. 2026: doména je odebraná z projektu `hspa` a připojená k projektu `pohotovost-app`
(kroky 1 a 2 hotové, ověřeno: `pohotovost.app` 200, `www.pohotovost.app` 308 → `pohotovost.app`).

## Klíčová slova a stavba stránek

Podklad: 315 dotazů do našeptávače Googlu (cs, CZ) 10. 12. 2026, 1 887 unikátních návrhů; závěry a seznam
poptávaných měst v `data/pohotovosti-seo.json`. Našeptávač neudává objemy hledání, jen které dotazy existují.

Co z rešerše plyne:

- Lidé hledají **[typ] + [město]**: „pohotovost Brno“, „zubní pohotovost Ostrava“, „dětská pohotovost Plzeň“,
  „pohotovostní lékárna Liberec“, „lspp brno“. Okres ani kraj nehledá nikdo.
- Nejčastější přívlastky: otevírací doba, kontakt/telefon, dnes, ordinační hodiny, víkend, svátek, cena/poplatek,
  nejbližší, pro dospělé.
- 182 měst se v návrzích objevilo; 26 z nich žádné pracoviště v datech nemá (Říčany, Chodov, Český Brod…).

Co z toho web staví (`scripts/pohotovosti-seo.js`, vše se počítá z `data/pohotovosti.json` při buildu):

| Adresa | Dotaz | Kolik |
|---|---|---|
| `/{mesto}` | pohotovost {město}, lékařská pohotovost {město}, lspp {město} | 146 |
| `/zubni-pohotovost-{mesto}`, `/detska-pohotovost-{mesto}`, `/pohotovostni-lekarna-{mesto}` | typ + město | 135 |
| `/lekarska-pohotovost`, `/detska-pohotovost`, `/zubni-pohotovost`, `/pohotovostni-lekarna` | typ bez města | 4 |
| `/poplatek`, `/nez-vyrazite`, `/mesta` | poplatek/cena, bez kartičky pojištěnce, seznam měst | 3 |

Pravidla, která hlídá `tests/pohotovosti-site.test.js`:

- Titulek a `h1` jsou dotaz v prvním pádě („Zubní pohotovost Brno“); přívlastky jsou v titulku, popisku a v `h2`.
- Stránka typu vzniká jen tam, kde ve městě takové pracoviště je. Kde není, řekne to stránka města a ukáže
  nejbližší se vzdáleností vzdušnou čarou. Město bez pracoviště nemá v titulku slib, jen „nejbližší pohotovost“.
- Popisek do výsledku vyhledávání nese fakta z dat (počet pracovišť, hodiny slovy, telefon), u každé stránky jiný.
- Strukturovaná data: `BreadcrumbList`, `ItemList` pracovišť s hodinami, `FAQPage` z týchž otázek, které jsou vidět.
- Rozpisy střídavých služeb se do statických stránek nepečou (stárnou po dnech); stránka odkáže na vyhledávání.
- Žádná rada podle příznaků. Dotazy typu „kdy na pohotovost s horečkou“ web neobsluhuje (GOVERNANCE.md).

Co web zatím neobsluhuje, i když to lidé hledají: oční, ORL, chirurgickou a gynekologickou pohotovost (data máme
jen pro 21 denních nemocničních ambulancí) a anglické dotazy („emergency dentist Prague“).

## Co je v repu

| Soubor | Role |
|---|---|
| `data/pohotovosti-site.json` | doména, název, popis, odkazy zpět na HSPA, volitelná doména Plausible |
| `scripts/build-pohotovosti-site.js` (`npm run build:pohotovosti-site`) | vyrobí `dist-pohotovosti/` (gitignored): `index.html` z `pohotovosti.html`, stránky měst a typů ze `scripts/pohotovosti-seo.js`, podmnožina `src/`, data pohotovostí, service worker, manifest, sitemap, robots, 404, `vercel.json` |
| `src/pohotovosti-shell.js` | odlehčený shell — v distu nahrazuje `src/page-shared.js` (stejné exporty: bez navigace, mastheadu, newsletteru a popupů; patička s provozovatelem; „Souvislosti“ vedou absolutně na HSPA) |
| `src/pohotovosti.js`, `src/pohotovost-okres.js` | registrace SW: v samostatném režimu (`window.POH_SITE.standalone`) scope `/` |
| `tests/pohotovosti-site.test.js` | build do temp adresáře: shell bez navigace/newsletteru, canonical na vlastní doméně, absolutní odkazy na HSPA, SW cesty, sitemap/manifest/vercel.json, pokrytí exportů shellu |

Odkazy v obsahu se při buildu přepisují: `pohotovosti.html` → `/`, `pohotovost-<okres>.html` → `/<okres>`,
ostatní stránky HSPA Monitoru → `https://skorezdravotnictvi.cz/<stránka>` (absolutně), `src/`, `assets/`, `data/` → od kořene.
Datový pipeline (ingest, transform, drift-check, `build:pohotovosti-okresy`) zůstává jeden; samostatný web se
z něj jen sestavuje. **Přebuild = každý deploy** (Vercel spouští build command), takže web má vždy data z mainu.

## Kroky mimo repo (redakce)

1. **Doména**: `pohotovost.app` je koupená a ve Vercelu; je potřeba ji odebrat z projektu `hspa` a přidat k novému projektu (bez `www` jako hlavní, `www` přesměrovat).
2. **Vercel — nový projekt** nad týmž GitHub repem:
   - Root Directory `05_M1_Starter`, Framework Preset *Other*
   - Build Command `npm run build:pohotovosti-site`
   - Output Directory `dist-pohotovosti`
   - Production Branch `main`; Ignored Build Step lze nechat výchozí (build je levný)
   - Domains: přidat doménu, nastavit DNS podle pokynu Vercelu (A/CNAME)
3. **Plausible** (volitelné): založit web pro novou doménu a název domény zapsat do
   `data/pohotovosti-site.json` → `analytics.plausible_domain`; build pak přidá Plausible skript i CSP výjimku.
4. **Přepnutí HSPA Monitoru** (až doména odpovídá, samostatný PR):
   - do `05_M1_Starter/vercel.json` přidat 301 přesměrování (JSON níže),
   - v `src/page-shared.js` → `SITE_TOOLS` položka `pohotovosti` odkazuje na `https://pohotovost.app/`,
   - v `scripts/generate-sitemap.js` vynechat `/pohotovosti.html` a `pohotovost-*.html` z hlavní sitemap,
   - v `sw-pohotovosti.js` hlavního webu nic — po přesměrování ho prohlížeč odregistruje sám (scope už nemá stránky),
   - do článku/indikátoru o pohotovostech doplnit odkaz „najít pohotovost“ na novou doménu.

```json
"redirects": [
  { "source": "/pohotovosti", "destination": "https://pohotovost.app/", "permanent": true },
  { "source": "/pohotovosti.html", "destination": "https://pohotovost.app/", "permanent": true },
  { "source": "/pohotovost-:okres", "destination": "https://pohotovost.app/:okres", "permanent": true },
  { "source": "/pohotovost-:okres.html", "destination": "https://pohotovost.app/:okres", "permanent": true }
]
```

Stránky jsou několik týdnů staré, SEO reset je zanedbatelný; 301 zachová, co Google stihl zaindexovat.

## Past: Vercel čte vercel.json z Root Directory, ne z distu

Projekt `pohotovost-app` má Root Directory `05_M1_Starter`, takže Vercel u něj čte
**`05_M1_Starter/vercel.json`**. Vygenerovaný `dist-pohotovosti/vercel.json` se nepoužije. První nasazení
proto dostalo hlavičky HSPA (`Permissions-Policy: geolocation=()` vypnula hledání podle polohy) a okresní
aliasy (`/brno-mesto` → `/brno`) vracely 404. Funkce z `api/` a cron se nasadí i do `pohotovost-app`;
bez `CRON_SECRET` v tom projektu cron vrací 401 a nic nerozesílá.

Oprava (10. 12. 2026): pravidla distu jsou v kořenovém `vercel.json` s `has: [{ type: "host" }]`
na `pohotovost.app` a náhledové domény `pohotovost-app*.vercel.app`, bezpečnostní hlavičky
a přesměrování HSPA mají `missing` na tutéž podmínku. Po změně okresů, měst nebo hlaviček v
`scripts/build-pohotovosti-site.js` spusť `npm run sync:pohotovosti-vercel`; shodu hlídá
`tests/pohotovosti-site.test.js`.

## Co ještě zbývá (follow-up)

- **Ořezaný CSS.** Dist zatím nese celý `styles.min.css` (~470 kB, po kompresi ~70 kB). Bezpečný ořez vyžaduje
  seznam tříd generovaných v JS (`poh-*`, `av-*`, `ed-*`, `tool-sibling-*`, `empty-state*`) a vizuální kontrolu;
  udělat až s Playwright screenshoty obou stránek na mobilu.
- **Vložitelný widget** „nejbližší pohotovost“ pro weby obcí a nemocnic (iframe/`<script>` na `/embed`).
- **Vlastní ikona PWA** (dnes kompas HSPA) a OG obrázek s názvem webu.
- **Nabídka odkazu** krajům, ZZS a NZIP až po přepnutí domény.
