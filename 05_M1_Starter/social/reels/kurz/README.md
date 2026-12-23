# Videa ke kurzu (styl `vyklad`)

Krátká vysvětlující videa do `kurz.html`: 16:9, mluvený komentář, grafy a schémata.
Renderer je sdílený s animovanými příspěvky (`social/reels/render.js`), styl
`social/reels/lib/vyklad-scene.js`.

```bash
node social/reels/render.js social/reels/kurz/<slug>.json --check        # validace
node social/reels/render.js social/reels/kurz/<slug>.json --sheet --out /tmp/kv   # arch 12 snímků
node social/reels/render.js social/reels/kurz/<slug>.json --frame 12.5 --out /tmp/kv
node social/reels/render.js social/reels/kurz/<slug>.json --fit-voice    # délky beatů podle hlasu
node social/reels/render.js social/reels/kurz/<slug>.json --out <adresář> # MP4 + plakát
```

Hotová videa a hlasové stopy nejsou v repu (stovky MB). Videa jsou na Vercel Blob,
adresy drží `data/kurz-videa.json`. Hlas: `social/reels/kurz/voice/<slug>/NN.mp3`
(gitignored) a vedle něj `NN.json` s časy slov z ElevenLabs (titulky jdou podle nich).

## Scénář

```json
{
  "slug": "kurz-penize-l1-a", "style": "vyklad", "format": "landscape",
  "module": "penize", "lesson": 1, "video": "penize-L1-a",
  "title": "Tři plátci a jedna sazba pojistného",
  "kicker": "Kurz · Modul 1 · Kudy tečou peníze",
  "source_line": "Zdroje: zákon č. 592/1992 Sb.",
  "voice_credit": "Hlas: syntetický hlas vydavatele (ElevenLabs). Text a grafika: AI.",
  "facts": [{ "quote": "doslovná věta z data/kurz.json" }],
  "beats": [ { "type": "…", "dur": 12, "title": "…", "line": "…", "spoken": "…", "source": "…" }, { "type": "outro", "dur": 5, "punch": "…" } ]
}
```

Každý beat kromě `outro` má:
- `title` nadpis scény (do 60 znaků, jeden řádek);
- `line` komentář, jak se ukáže v titulcích (číslice, zkratky), 1–4 věty;
- `spoken` tentýž komentář pro hlas: čísla slovy, zkratky rozepsané, stejný počet vět jako `line`;
- `source` krátký pramen scény („zákon č. 592/1992 Sb.“, „Ministerstvo zdravotnictví“), když ho scéna má;
- `tts` (volitelné) text pro hlas s režií ElevenLabs v4: stejná slova jako `spoken`, navíc tagy v hranatých závorkách (`[pause]`, `[seriously]`, `[calmly]`…) a jedno dvě slova VELKÝMI písmeny; když chybí, mluví se `spoken`;
- `dur` délku v sekundách (před hlasem odhad: slova ÷ 2,3 + 1,5; `--fit-voice` ji přepíše).

Prvky se objevují postupně během řeči. Prvek smí nést `"s": 2` = objev se se začátkem
druhé věty titulků.

| `type` | Pole |
|---|---|
| `cislo` | `value` („13,5 %“), `label`, `items` (až 4 štítky) |
| `sloupce` | `bars: [{ label, value (číslo), text („283,3 mld. Kč“), hi?, mute?, inner?: { label, value, text } }]`, `note?`; nejvýš 8 sloupců, všechny ve stejné jednotce a za stejné období |
| `rozpad` | `total: { label, text, value }`, `parts: [{ label, value, text, hi? }]`, `note?`; části se nesmí sčítat nad celek, zbytek zůstane bez čísla |
| `tok` | `nodes: [{ id, label, sub?, col, row, hi? }]`, `edges: [{ from, to, label?, dash? }]`; nejvýš 4 sloupce × 3 řady |
| `osa` | `points: [{ date, label, hi? }]`; 2–5 bodů |
| `vypocet` | `lines: [{ text, note?, result? }]`; 2–4 řádky, poslední `result: true` |
| `karty` | `cards: [{ title?, value?, text?, hi?, icon? }]`, `note?`; 2–6 karet. Pro údaje, které se nemají srovnávat na jedné ose |
| `tabulka` | `head?: [..]`, `rows: [[..], ..]`; nejvýš 4 sloupce × 6 řádků, krátké buňky |
| `dokument` | `doc` (název předpisu nebo dokumentu), `part?` (paragraf, tabulka), `quote?` (krátká doslovná věta), `points?: [..]` |
| `organigram` | `nodes: [{ id, label, sub?, parent?, level?, icon?, hi?, s? }]`, `edges?: [{ from, to, label?, dash?, s? }]`; strom institucí shora dolů, nejvýš 9 uzlů, 4 úrovně a 5 větví vedle sebe |
| `cesta` | `stops: [{ label, sub?, icon?, s? }]`, `token?: { label?, icon? }`; 3–5 stanovišť zleva doprava, mezi nimi se nese žeton |
| `stupne` | `variant`: `schody` \| `pyramida` \| `skala`, `steps: [{ label, sub?, tag?, hi?, s? }]`, u škály `ramp?`: `zemita` (výchozí) \| `semafor` \| `neutral`; 3–5 stupňů |
| `vyjev` | `scene` (jméno z knihovny), `labels: [{ text, at, s? }]`; kreslený výjev, nejvýš 5 popisků |
| `outro` | `punch` (pointa), `cta?` |

## Obrazy, které se staví s hlasem

Čtyři typy jsou určené pro výklad „po komenském“: obraz vzniká před očima a jeho části přicházejí
s větou, která o nich mluví (`"s": 2` = se začátkem druhé věty titulků; `s` mimo počet vět je chyba).
Kreslí je `lib/vyklad-scene.js`, kresby samotné jsou v `lib/vyklad-kresby.js`.

**`organigram`** Uzel bez `parent` je kořen. Úroveň se bere z hloubky ve stromu, `level` (1–4) ji
přepíše. Spojnice k uzlu vyroste od rodiče a teprve pak se uzel objeví. `edges` jsou vazby mimo strom
(radí, dozoruje): šipka s popiskem, `dash` = čárkovaně. U čtyř úrovní je mezi řadami málo místa, vazbu
mimo strom tam veď jen mezi sousedy a popisek drž na jednom slově.

**`cesta`** Všechna stanoviště jsou vidět hned, zatím šedě. Žeton (`token.label`, jedno dvě slova,
a/nebo `token.icon`) stojí nad prvním a s větou každého dalšího stanoviště k němu obloukem přeletí;
projitá stanoviště a dráha zůstanou zvýrazněné. Stanoviště bez `icon` dostane pořadové číslo.

**`stupne`** První stupeň je vždy ten nejnižší.
- `schody`: schody rostou zleva doprava, text je uvnitř schodu (`tag` = krátký nadpisek).
- `pyramida`: `steps[0]` je základna, patra se staví odspodu, popisky stojí vpravo; `tag` (do 3 znaků) uvnitř patra.
- `skala`: barevná škála zleva doprava, každý stupeň potřebuje `tag` (písmeno nebo značka do 3 znaků).
  Celá škála se ukáže hned; ukazatel pak dojede na stupeň s `hi` (s jeho větou `s`, jinak v půli řeči)
  a ten povyroste. Výchozí `ramp: "zemita"` jde od zelené po hnědou, `neutral` od papírové po jantarovou.
  `ramp: "semafor"` nese skutečné barvy značení potravin A až E (tmavě zelená, světle zelená, žlutá,
  oranžová, červená): je to vědomá výjimka z pravidla „červená jen pro hrot střelky“, platí jen pro tuhle
  škálu jako informační barva dat a nikde jinde se červená nepoužívá.

**`vyjev`** Kresba se do 1,2 s dokreslí tah po tahu, popisky s vodicí linkou přicházejí s větami.
`at` je jméno kotvy, nebo `[x, y]` v rozsahu 0–1 (zlomek šířky a výšky plátna výjevu). Popisky stojí
ve sloupcích vlevo a vpravo; linka vede od popisku vodorovně prázdným pruhem nad kresbou a nad kotvou
spadne dolů. Na jedné straně smějí být nejvýš 3 popisky a dohromady 4 řádky (šířka sloupce je asi
17 znaků), jinak by linky vedly přes kresbu. Vlastní `[x, y]` vol tak, aby nad bodem nic nebylo.

| `scene` | Co je na obraze | Kotvy |
|---|---|---|
| `ordinace` | lékař za stolem s kartou, pacient na lehátku, zelený kříž | `lekar`, `pacient`, `karta`, `stul`, `lehatko`, `kriz` |
| `detska-ordinace` | lékař se stříkačkou, dítě na lehátku, rodič s očkovacím průkazem, výškový metr | `lekar`, `dite`, `rodic`, `prukaz`, `strikacka`, `metr` |
| `hygiena` | budova úřadu, úředník s razítkem, rozhodnutí na úřední desce | `urad`, `urednik`, `razitko`, `rozhodnuti`, `deska`, `stul` |
| `laborator` | mikroskop, laborantka, stojan se zkumavkami, baňka, Petriho miska | `mikroskop`, `laborant`, `zkumavky`, `banka`, `miska`, `stul` |
| `firma` | výrobní hala s linkou a strojem, dva pracovníci v přilbách, závodní lékař s brašnou | `hala`, `linka`, `stroj`, `pracovnik`, `lekar`, `brasna` |
| `jidelna` | výdejní pult, kuchařka podává talíř, hrnec, mísa ovoce, dítě s tácem a další ve frontě | `pult`, `kucharka`, `hrnec`, `ovoce`, `tac`, `dite` |
| `obchod` | regál s obaly, zákaznice drží obal s pětidílným štítkem vpředu, košík | `regal`, `obal`, `stitek`, `zakaznik`, `kosik` |
| `domacnost` | kuchyňská linka s kohoutkem a sklenicí vody, rodina u stolu s jídlem | `kohoutek`, `voda`, `rodina`, `dite`, `jidlo`, `stul` |
| `kongres` | plátno s grafem, řečník u pultu na pódiu, publikum zezadu, stánek vystavovatele s dárkem | `platno`, `recnik`, `podium`, `publikum`, `stanek`, `darek` |
| `komise` | jednací stůl se čtyřmi členy, předseda drží dokument, jeden člen hlasuje, hodiny | `clen`, `predseda`, `dokument`, `hlasovani`, `hodiny`, `stul` |

Nový výjev se přidá do `DEF` v `lib/vyklad-kresby.js`: plátno 1000 × 540, podlaha na y = 505, jedna
tloušťka tahu, tahy v pořadí odzadu dopředu, žádný text. Nad y = 175 nesmí být nic (vedou tudy linky)
a kotva má ležet na horním okraji věci tak, aby svislice nad ní nic neprotínala. Polohu kotev hlídá test.

**Piktogramy (`icon`)** pro uzly organigramu, stanoviště a žeton cesty a pro `karty`
(`cards: [{ …, icon }]`, kreslí se v pravém horním rohu karty):
`lekar`, `pacient`, `dite`, `urad`, `laborator`, `tovarna`, `skola`, `talir`, `lahev`, `cigareta`, `voda`,
`dum`, `koruna`, `dokument`, `lupa`, `obalka`, `pilulka`, `darek`, `podium`, `vaha`, `stit`.

## Pravidla (hlídá validátor)

- Každé číslo v `title`, `line` a v datech scény musí stát v některé citaci ve `facts`;
  citace musí být doslova v `data/kurz.json`. Čísla zapsaná slovy ve `spoken` hlídá autor.
- Když se text kurzu opraví až po natočení, patří původní citace do `puvodni-citace.json`. Je to seznam
  videí k přetočení; po přetočení se záznam odstraní.
- Graf nesmí klamat: sloupce jen stejné jednotky a období, rozpad jen skutečné části celku.
  Co se nedá poctivě nakreslit na jednu osu, patří do `karty` nebo `tabulka`.
- Co se nevejde, je chyba, ne ořez: počty prvků, délky textů v uzlech, pod stanovišti, ve stupních
  a vedle výjevu, neznámý `scene`, `icon`, `variant` nebo kotva.
- Žádná jména osob. Poslední beat je `outro`.

## Hlas

Celé video se namlouvá jednou nahrávkou (odstavec = beat, mezi odstavci `[pause]`), aby tón držel pohromadě.
Na beaty se dělí podle časů slov z ElevenLabs; když je služba nevrátí, podle pauz tak, aby tempo řeči
vyšlo ve všech beatech stejně (ověřeno na 68 nahrávkách s časy slov). Mezi scénami není žádný přechodový zvuk.
Video smí mít nejvýš 110 s.
