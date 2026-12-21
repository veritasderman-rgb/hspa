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
| `karty` | `cards: [{ title?, value?, text?, hi? }]`, `note?`; 2–6 karet. Pro údaje, které se nemají srovnávat na jedné ose |
| `tabulka` | `head?: [..]`, `rows: [[..], ..]`; nejvýš 4 sloupce × 6 řádků, krátké buňky |
| `dokument` | `doc` (název předpisu nebo dokumentu), `part?` (paragraf, tabulka), `quote?` (krátká doslovná věta), `points?: [..]` |
| `outro` | `punch` (pointa), `cta?` |

## Pravidla (hlídá validátor)

- Každé číslo v `title`, `line` a v datech scény musí stát v některé citaci ve `facts`;
  citace musí být doslova v `data/kurz.json`. Čísla zapsaná slovy ve `spoken` hlídá autor.
- Graf nesmí klamat: sloupce jen stejné jednotky a období, rozpad jen skutečné části celku.
  Co se nedá poctivě nakreslit na jednu osu, patří do `karty` nebo `tabulka`.
- Žádná jména osob. Poslední beat je `outro`.

## Hlas

Celé video se namlouvá jednou nahrávkou (odstavec = beat, mezi odstavci `[pause]`), aby tón držel pohromadě.
Na beaty se dělí podle časů slov z ElevenLabs; když je služba nevrátí, podle pauz tak, aby tempo řeči
vyšlo ve všech beatech stejně (ověřeno na 68 nahrávkách s časy slov). Mezi scénami není žádný přechodový zvuk.
Video smí mít nejvýš 110 s.
