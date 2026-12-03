# Plán: přepis jednání Výboru pro zdravotnictví

**Stav:** návrh, čeká na rozhodnutí vydavatele (§ 6). Nic z fáze 1–3 není postavené.
**Datum:** 3. 12. 2026
**Navazuje na:** `hlasy.html`, `data/hlasy.json`, `docs/metodika-barometr.md` § 8.

## 1. Cíl

Vědět, co kdo řekl na jednání Výboru pro zdravotnictví Poslanecké sněmovny.
Plénum má stenozáznam, výbor ne: z jeho schůze existuje jen zápis (shrnutí)
a někdy zvukový záznam. Co na výboru zaznělo, se dnes nedá dohledat jinak než
poslechem.

## 2. Co už je hotové (fáze 0)

- 25 členů výboru je v `data/hlasy.json` (`osoby[]`, pole `klub`, `psp_url`).
  Automat je hledá v titulcích všech sledovaných kanálů, takže sekce „Kdo co
  řekl“ na `hlasy.html` zachytí i jejich výroky v médiích.
- Sekce „Výbor pro zdravotnictví Sněmovny“ na `hlasy.html` vede u každého člena
  na profil na psp.cz a na jeho vystoupení na plénu (stenozáznamy na Hlídači
  státu, od nejnovějšího). U předsedy výboru je to k 3. 12. 2026 581 vystoupení.

## 3. Co zjistila sonda psp.cz (3. 12. 2026)

`https://www.psp.cz/robots.txt` má jedinou skupinu `User-agent: *` a v ní mimo
jiné:

```
Disallow: /doc/
Disallow: /sqw/text/orig2.sqw
Disallow: /*.mp3$
```

| Co | Kde | Smí se strojově? |
|---|---|---|
| Seznam schůzí výboru, metadata dokumentů | `hp.sqw?k=3205&kk=3`, `hp.sqw?k=3206&ido=1767&td=22&cu=<č.>` | ano |
| Obalová stránka dokumentu (jen nadpis a odkazy) | `/sqw/text/text2.sqw?idd=…` | ano |
| Zvukový záznam schůze (MP3, např. 11. schůze, 36 MB) | `/sqw/text/orig2.sqw?idd=291647` | **ne** |
| Zápis, pozvánka, prezentace, hlasovací protokol (DOCX/PDF) | `/sqw/text/orig2.sqw?idd=…` | **ne** |
| Stenozáznamy pléna | `/eknih/2025ps/stenprot/…` | ano |
| Otevřená data (členství ve výborech, hlasování pléna) | `hp.sqw?k=1300` | ano, s uvedením zdroje |
| Videoarchiv | `videoarchiv.psp.cz` (robots.txt neexistuje) | ano, za podmínek KPS |

Další zjištění:

- Zvuk není u každé schůze. U 11. schůze (14. 10. 2026) je, u 13. schůze
  (11. 11. 2026) k 3. 12. 2026 není.
- Videoarchiv má kategorii „Jednání výborů“. Doložené jsou záznamy seminářů
  výboru; **zda tam jsou i řádné schůze, sonda nepotvrdila** (seznam se načítá
  skriptem).
- Podmínky videoarchivu: uvést zdroj „Kancelář Poslanecké sněmovny (VIDEO:
  KPS)“; nejsou dovoleny úpravy měnící obsah, monetizace a užití v politické
  kampani. Plné znění (`videoarchiv.psp.cz/podminky.php`) je potřeba přečíst
  ručně, sonda má jen shrnutí.

**Závěr:** rutina, která by sama stahovala zvuk výboru z psp.cz, by porušovala
`robots.txt`. Takovou nenavrhuji. Zákaz platí pro všechny roboty, takže výjimka
vydavatele z metodiky § 8.3 se na něj nevztahuje.

## 4. Tři cesty ke zvuku

| | Cesta | Co obnáší | Riziko |
|---|---|---|---|
| A | **Souhlas Kanceláře PS** | Jeden dopis: žádost o souhlas se strojovým stahováním zvukových záznamů výboru, případně o jejich zasílání. Záložně žádost podle zákona č. 106/1999 Sb. | Čas (týdny). Bez odpovědi se nic neděje. |
| B | **Videoarchiv** | Ověřit ručně, zda tam schůze výboru jsou, a přečíst podmínky. Pokud ano, automat bere zvukovou stopu odtud. | Zákaz „monetizace“: web má pásek „Na kafe“. Vyžaduje výklad podmínek, případně dotaz na KPS. |
| C | **Ruční vložení** | Člověk stáhne MP3 z psp.cz v prohlížeči a nahraje ho do úložiště. Přepis a vše další už dělá rutina. | Žádné právní. Pracnost: jedna schůze ≈ 2 minuty, výbor zasedá zhruba jednou měsíčně (14 schůzí od listopadu 2025). |

Doporučení: začít cestou **C** (jde hned), souběžně poslat dopis **A**. Cestu B
otevřít, jen když ruční ověření potvrdí, že schůze výboru ve videoarchivu jsou.

## 5. Návrh rutiny (stejná pro všechny tři cesty)

1. **Hlídání schůzí** (automat, týdně). Čte dovolenou stránku se seznamem schůzí
   a zapisuje do `data/vybor-schuze.json`: číslo, datum, body programu, které
   dokumenty existují a zda má schůze zvuk. Když přibude zvuk, založí úkol
   v průběžné issue. Tohle jde postavit bez ohledu na rozhodnutí o zvuku.
2. **Zvuk.** Podle zvolené cesty: stažení se souhlasem (A), z videoarchivu (B),
   nebo soubor nahraný člověkem (C). Zvuk se do repa necommituje; leží
   v úložišti mimo git (například Vercel Blob; výběr úložiště je součást fáze 2).
3. **Přepis.** ElevenLabs Scribe přes konektor, který už používá rutina videí:
   čeština, rozlišení mluvčích, časové značky. Schůze trvá dvě až čtyři hodiny;
   cenu jedné schůze ověří první zkušební přepis.
4. **Kdo mluví.** Přepis rozliší hlasy jako „mluvčí 1, 2…“, jména nezná.
   Jméno se k hlasu přiřadí jen tam, kde ho předsedající vyvolá („slovo má pan
   poslanec…“) nebo kde se řečník představí. Zbytek zůstane „mluvčí neurčen“.
   Přiřazení potvrzuje člověk.
5. **Uložení.** `data/vybor-prepisy/<schůze>.json`: úseky s časem, mluvčím,
   textem a příznakem `overeno`. Hlavička nese zdroj, datum a větu „strojový
   přepis, může obsahovat chyby“.
6. **Zveřejnění.** Stránka schůze: program, plný přepis s časy a odkazem na
   originální záznam, hledání. Do „Kdo co řekl“ a do záznamů Hlasů jde výrok
   jen po poslechu člověkem, s časem v záznamu.

### Co rutina nedělá

- Nestahuje nic, co `robots.txt` zakazuje.
- Nepřipisuje výrok jménu bez potvrzení člověkem. Chybně přiřazený výrok
  jmenovanému poslanci je nejhorší možná chyba této funkce (GOVERNANCE § 6).
- Neshrnuje jednání jazykovým modelem do vět typu „poslanec X prosazoval…“.
  Zveřejňuje se přepis a ověřené citace, ne výklad.

### Třída změn

Vše je třída C: nová stránka, nový workflow, jmenované osoby. Merguje vydavatel.

## 6. Co potřebuji rozhodnout

1. **Cesta ke zvuku:** C hned a A souběžně (doporučení), nebo jinak?
2. **Dopis Kanceláři PS:** mám připravit návrh textu k odeslání vaším jménem?
3. **Podmínky videoarchivu:** je pásek „Na kafe“ podle vás monetizace? Pokud
   si nejste jistý, patří otázka do téhož dopisu.
4. **Rozpočet na přepis:** souhlas se zkušebním přepisem jedné schůze
   (11. schůze, 36 MB), aby byla známa cena a kvalita.
5. **Hloubka zveřejnění:** plný strojový přepis veřejně s upozorněním, nebo
   jen interně a veřejně pouze ověřené citace?

## 7. Fáze

| Fáze | Obsah | Závisí na |
|---|---|---|
| 0 | Členové výboru, odkazy na plénum | hotovo |
| 1 | Hlídání schůzí (`data/vybor-schuze.json`, workflow, sekce na `hlasy.html`) | rozhodnutí 1 není potřeba |
| 2 | Zkušební přepis jedné schůze, vyhodnocení kvality a ceny | rozhodnutí 1 a 4 |
| 3 | Stránka schůze s přepisem, ověřené citace do Hlasů | rozhodnutí 5, výsledek fáze 2 |
| 4 | Podvýbory (sedm) a další výbory | fáze 3 v provozu |
