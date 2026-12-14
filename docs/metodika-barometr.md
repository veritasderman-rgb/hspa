# Metodika — Barometr politických prohlášení

> Veřejná metodika projektu Zdravé Česko (Skóre zdravotnictví). Tento dokument
> je závazný ve dvou směrech: čtenáři vysvětluje, jak Barometr čte politické
> sliby a výroky, a redakčnímu systému definuje **přesné enumy a rozhodovací
> pravidla** — validátor (`ingest/validate-barometr.js`) i UI z něj přímo
> vycházejí. Změna metodiky = změna tohoto dokumentu s viditelným záznamem
> v changelogu datasetu.

**Dataset:** `data/barometr.json` · **Souvisí:** `data/indicators.json`
(indikátory a trendy), `data/legislativa.json` (legislativní radar a plán),
`data/claims.json` (registr tvrzení z článků).

---

## 1. Co Barometr je a co není

Barometr politických prohlášení drží politiku za slovo **daty, která už
měříme**. Skládá se ze dvou částí:

- **Závazky** — sliby z programového prohlášení vlády a veřejných vystoupení
  ministra zdravotnictví, přeložené na falzifikovatelné checkpointy a průběžně
  vyhodnocované proti indikátorům a legislativnímu procesu.
- **Ověřovna** — jednotlivé výroky politiků o zdravotnictví, konfrontované
  s indikátory a primárními zdroji.

**Étos (závazné zásady):**

1. **Žádné predikce.** Nehodnotíme, co se „asi stane". Stavy a verdikty se
   počítají výhradně ze zveřejněných dat a doložitelných událostí.
2. **Žádné motivy.** Nepřipisujeme úmysl („lže", „klame", „chce zakrýt").
   Hodnotíme vztah výroku k datům, ne osobu.
3. **Verbatim citace.** Každý závazek i výrok citujeme doslova, se zdrojem
   (název, URL) a datem. Parafráze nikdy nenahrazuje citaci.
4. **Zamrazená baseline.** Výchozí hodnota indikátoru se fixuje k datu slibu
   a už se nemění (s výjimkou zpětné revize zdrojových dat — viz § 6).
5. **Interpretace je naše — a lze ji rozporovat.** Překlad slibu na měřitelný
   checkpoint je redakční krok, viditelně oddělený od citace. Kdo nesouhlasí
   s interpretací, rozporuje interpretaci, ne citaci.
6. **Právo na odpověď a viditelné opravy.** Viz § 6.

---

## 2. Závazek vs. interpretace

Každá položka Závazků má dvě přísně oddělené vrstvy:

| Vrstva | Pole v datasetu | Kdo za ni ručí | Lze rozporovat? |
|---|---|---|---|
| **Závazek** | `citace_verbatim` + `zdroj {nazev, url, datum}` | autor výroku (vláda, ministr) | ne — je to doslovný citát z primárního zdroje |
| **Interpretace** | `interpretace` + `linked_indicators` + `legislativa_ids` | redakce Zdravého Česka | ano — je to náš falzifikovatelný checkpoint |

**Pravidla pro závazek (citaci):**

- Citace musí být **doslovná** a dohledatelná v primárním zdroji (programové
  prohlášení na vlada.gov.cz, tisková zpráva MZ, stenozáznam, oficiální
  dokument). Zdroj se uvádí s URL a datem vzniku dokumentu.
- Citace nesmí vynechat část věty, která mění smysl (podmínky, termíny,
  „budeme usilovat" vs. „zajistíme").

**Pravidla pro interpretaci (checkpoint):**

- Interpretace překládá slib na **měřitelný obsah**: který indikátor
  (z `data/indicators.json`) by se měl pohnout kterým směrem, případně jaký
  legislativní krok (z `data/legislativa.json`) má nastat.
- Interpretace musí být **falzifikovatelná**: musí být předem jasné, jaká data
  by znamenala „plní se" a jaká „opačný směr".
- Interpretace volí **nejbenevolentnější rozumné čtení** slibu (steel-man):
  pokud slib jde číst více způsoby, měříme ten, který je pro slibujícího
  nejpříznivější a přitom má věcný obsah.
- Ke každému měřitelnému závazku se fixuje **baseline**: poslední hodnota
  indikátoru dostupná k datu slibu (`baseline_value`, `baseline_year`
  z pole `trend`) a chtěný směr (`direction_wanted`).

---

## 3. Taxonomie stavů závazků

### 3.1 Enum `stav` — kanonický výčet

Validátor a UI používají **přesně tyto strojové hodnoty** (snake_case, ASCII):

| `nazev_enum` | Česká UI label | Rozhodovací pravidlo (zkráceně) |
|---|---|---|
| `nema_meritelny_obsah` | Nemá měřitelný obsah | Ze slibu nelze odvodit falzifikovatelný checkpoint — žádný indikátor, žádný doložitelný legislativní akt, žádná ověřitelná událost. Přiděluje se při interpretaci a bez reinterpretace se nemění. |
| `ceka_na_data` | Čeká na data | Checkpoint existuje, ale od data slibu ještě nebylo publikováno žádné nové datové období indikátoru ani nenastal (a podle harmonogramu ještě nemusel nastat) sledovaný legislativní krok. Neutrální výchozí stav měřitelných závazků. |
| `plni_se` | Plní se | Nová data se pohybují chtěným směrem nad toleranční pásmo (§ 3.3), nebo sledovaný legislativní proces postupuje vpřed (§ 3.4). |
| `bez_pohybu` | Bez pohybu | Nová data jsou k dispozici, ale změna od baseline leží uvnitř tolerančního pásma; nebo legislativní krok měl podle harmonogramu nastat a nenastal. |
| `opacny_smer` | Opačný směr | Nová data se pohybují proti chtěnému směru nad toleranční pásmo; nebo byl sledovaný předpis stažen/zamítnut, případně byl přijat krok jdoucí proti závazku. |
| `splneno` | Splněno | Číselný cíl doložitelně dosažen, nebo slíbený jednorázový akt doložitelně vykonán (předpis platný, program spuštěn). Terminální stav — viz § 3.5. |

Poznámka k odchylce od pracovního konceptu: koncept počítal s pěti stavy;
metodika přidává `ceka_na_data`, protože označit čerstvý závazek „bez pohybu"
dřív, než vůbec mohla vyjít nová data, by bylo nefér vůči slibujícímu.
„Bez pohybu" je zjištění z dat, ne default.

### 3.2 Baseline — zamrazení výchozího bodu

- `baseline_value` a `baseline_year` = **poslední hodnota v poli `trend`
  indikátoru dostupná k datu slibu** (`zdroj.datum`). U ročních dat to typicky
  znamená rok předcházející slibu — např. slib z března 2026 dostane baseline
  z roku 2024 nebo 2025 podle toho, co bylo v době slibu publikováno.
- Pokud datová řada začíná až po datu slibu, baseline = první dostupná hodnota
  po slibu; tato výjimka musí být uvedena v `interpretace`.
- Baseline se po zafixování **nemění**. Jedinou výjimkou je zpětná revize
  zdrojových dat (statistický úřad opraví historickou hodnotu) — pak se
  baseline opraví na revidovanou hodnotu téhož roku a změna se zapíše do
  changelogu (§ 6).

### 3.3 Rozhodovací pravidla — indikátorová větev

Pro závazek s `linked_indicators` se stav počítá z **poslední publikované
hodnoty** indikátoru (poslední záznam `trend`) proti baseline. Definice:

- **Pokrok** `P` = (poslední hodnota − `baseline_value`), se znaménkem
  otočeným, pokud `direction_wanted = lower_is_better`. Kladné `P` = pohyb
  chtěným směrem.
- **Toleranční pásmo** `T` = max(0,5 % z |`baseline_value`|, rozlišení řady).
  *Rozlišení řady* = 10^(−d), kde `d` je největší počet desetinných míst,
  s nímž zdroj hodnoty v `trend` publikuje (např. naděje dožití na 1 desetinné
  místo → rozlišení 0,1). Pásmo brání tomu, aby se šum zaokrouhlení vydával
  za trend.

Algoritmus (vyhodnocuje se v tomto pořadí, první platné pravidlo vyhrává):

1. Závazek bez checkpointu → `nema_meritelny_obsah` (přiděleno při
   interpretaci, algoritmus ho nemění).
2. Má-li závazek **explicitní číselný cíl** a poslední hodnota ho dosáhla
   (ve směru `direction_wanted`) → `splneno`.
3. Není-li od data slibu publikováno žádné nové datové období
   (poslední `trend.year` ≤ `baseline_year`) → `ceka_na_data`.
4. `P > +T` → `plni_se`.
5. `P < −T` → `opacny_smer`.
6. Jinak (|`P`| ≤ `T`) → `bez_pohybu`.

**Minimální délka pozorování a roční data:**

- Stav `plni_se` / `opacny_smer` / `bez_pohybu` vyžaduje **alespoň jedno celé
  nové datové období** publikované po datu slibu. U ročních řad (většina
  indikátorů) to znamená: slib z roku 2026 se poprvé věcně vyhodnotí, až vyjdou
  data za rok 2026 (typicky v roce 2027); do té doby `ceka_na_data`.
- Stav se přepočítává, jen když do `trend` přibude nový datapoint (noční
  rutina) — ne podle kalendáře.
- Je-li k dispozici **jen jedno** nové období, `stav_duvod` to musí výslovně
  uvést („zatím jediné nové datové období") — jednoletá změna může být výkyv.
- Je-li nových období více a trajektorie není monotónní (např. zlepšení, pak
  zhoršení), rozhoduje **kumulativní** srovnání poslední hodnoty s baseline
  (kroky 4–6); `stav_duvod` popíše průběh.
- Slib daný v průběhu roku se přičítá k dobru/tíži až od prvního **celého**
  období po slibu; hodnota za rok, v němž byl slib vysloven, se komentuje
  v `stav_duvod`, ale sama o sobě stav nemění, pokud byla většina roku před
  slibem. Hraniční případy rozhoduje redakce ve prospěch slibujícího
  (steel-man) a zdůvodní to v `stav_duvod`.

**Více indikátorů u jednoho závazku:** interpretace určí, který indikátor je
**primární** (rozhoduje o stavu); ostatní jsou kontextové a komentují se
v `stav_duvod`. Bez určení primárního indikátoru platí: stav = nejhorší
z vyhodnocených stavů se mění pouze tehdy, shodují-li se všechny indikátory;
jinak `bez_pohybu` s vysvětlením rozporu. (Doporučení: primární indikátor
určovat vždy.)

### 3.4 Rozhodovací pravidla — legislativní větev

Pro závazek, jehož checkpoint je legislativní akt (`legislativa_ids` na
`data/legislativa.json`), se stav odvozuje z fází radaru
(`pripominky → vyporadani → vlada → parlament → dokonceno`), případně z plánu
legislativních prací (`plan_items`, pole `plan_termin`):

1. Předpis nabyl platnosti (fáze `dokonceno` a předpis vyhlášen) a slib
   nezahrnuje nic dalšího → `splneno`.
2. Předpis je v procesu a od data slibu, nebo za posledních 12 měsíců, se
   posunul o fázi vpřed → `plni_se`.
3. Předpis v procesu bez posunu fáze déle než 12 měsíců, **nebo** plánovaný
   termín předložení (`plan_termin`) uplynul a materiál není ve VeKLEP,
   **nebo** od slibu uplynulo více než 6 měsíců a proces vůbec nezačal
   → `bez_pohybu`.
4. Předpis byl stažen či zamítnut, nebo byl přijat akt jdoucí proti obsahu
   závazku → `opacny_smer`.
5. Proces nezačal a lhůty z bodu 3 ještě neuplynuly → `ceka_na_data`.

**Kombinovaný závazek** (indikátor i legislativa): interpretace určí primární
větev; druhá větev se komentuje v `stav_duvod`. Typicky je legislativa
prostředek a indikátor cíl — pak je primární indikátorová větev, dokud
existují data, a legislativní větev slouží jako předstihový signál.

### 3.5 Stav `splneno` a sliby typu „udržíme"

- `splneno` je **terminální** u jednorázových aktů (přijetí zákona, spuštění
  programu) a u dosažení číselného cíle bez udržovací složky.
- Sliby typu **„udržíme / nezhoršíme X"** nemohou být `splneno` průběžně —
  vyhodnocují se stavy `plni_se` / `bez_pohybu` / `opacny_smer` po celé
  sledované období (typicky volební období) a `splneno` až po jeho konci.
- Pokud se po `splneno` objeví skutečnost, která splnění zpochybní (zákon
  zrušen dřív, než nabyl účinnosti; cíl dosažen jen změnou metodiky výpočtu),
  stav se změní zpět s povinným záznamem v changelogu.

### 3.6 `stav_duvod`, `stav_od` a `historie`

- `stav_duvod` je **věcné zdůvodnění s čísly**: baseline → aktuální hodnota,
  rok, zdroj; u legislativy fáze a data. Žádná hodnocení osob, žádné motivy.
- `stav_od` = datum, kdy aktuální stav začal platit (datum přepočtu, který ho
  nastavil).
- Každá změna stavu přidává záznam do `historie[]` (starý stav, nový stav,
  datum, důvod). Historie se nikdy nemaže.

---

## 4. Taxonomie verdiktů Ověřovny

### 4.1 Co Ověřovna hodnotí

Ověřovna hodnotí **faktická tvrzení** ve veřejných výrocích politiků
o zdravotnictví. Nehodnotí:

- **hodnotové postoje** („považuji za správné…") — nejsou faktickým tvrzením,
- **predikce a záměry** („příští rok bude…", „chystáme…") — nelze je ověřit
  daty; záměry patří do Závazků, ne do Ověřovny,
- **výroky bez dohledatelného primárního záznamu** (z doslechu, bez URL) —
  takové se do datasetu vůbec nezařazují.

### 4.2 Enum `verdikt` — kanonický výčet

| `nazev_enum` | Česká UI label | Rozhodovací pravidlo (zkráceně) |
|---|---|---|
| `sedi_s_daty` | Sedí s daty | Všechna faktická tvrzení výroku odpovídají nejlepším dostupným datům v rámci tolerance (§ 4.3) a výrok nezamlčuje kontext, který by vyznění obrátil. |
| `nesedi` | Nesedí s daty | Alespoň jedno **ústřední** tvrzení výroku je v rozporu s daty nad toleranci — a to i při nejbenevolentnějším rozumném čtení (steel-man). |
| `zavadejici_kontext` | Zavádějící kontext | Jednotlivá čísla sedí (v toleranci), ale výběr, srovnání nebo rámování zamlčuje kontext, který podstatně mění vyznění — např. účelově zvolený výchozí rok, záměna ukazatelů či základů (absolutní vs. relativní), vydávání korelace za kauzalitu. |
| `neoveritelne` | Neověřitelné | K ústřednímu tvrzení neexistují veřejná data ani primární zdroj, které by ho potvrdily nebo vyvrátily. Konstatování o limitech dat, ne hodnocení mluvčího. |

Pořadí vyhodnocení: nejprve se testuje `nesedi` (rozpor ústředního tvrzení),
poté `zavadejici_kontext` (čísla sedí, vyznění ne), poté `sedi_s_daty`;
`neoveritelne` platí, kdykoli chybí data k ústřednímu tvrzení.

### 4.3 Tolerance pro čísla ve výrocích

Číslo ve výroku „odpovídá datům", pokud se od doložené hodnoty liší nejvýše o:

- **zaokrouhlení, s nímž mluvčí číslo uvedl** (řekne-li „zhruba 80 miliard"
  a doložená hodnota je 78,4 mld., sedí), **nebo**
- **5 % relativně** k doložené hodnotě,

podle toho, co je pro mluvčího **benevolentnější**. U výroků o směru („roste",
„klesá") se ověřuje směr posledního meziročního pohybu i delší trend — pokud
se liší, patří to do posouzení kontextu.

### 4.4 Pravidla férovosti (závazná)

1. **Celý výrok.** Cituje se celá relevantní pasáž (`vyrok_verbatim`), ne
   ustřižená věta. Kdo, v jaké funkci, kdy a kde (`kdo`, `funkce`, `kdy`,
   `kde {nazev, url}`) — vždy s URL primárního záznamu.
2. **Steel-man.** Připouští-li výrok více čtení, verdikt se opírá o to
   nejbenevolentnější rozumné. Verdikt `nesedi` padne jen tehdy, když výrok
   nesedí ani při něm.
3. **Data doby výroku.** Výrok se poměřuje daty, která byla **veřejně
   dostupná v době výroku**. Vyjdou-li později revidovaná čísla, verdikt se
   nemění zpětně v neprospěch mluvčího; revize se zmíní ve
   `verdikt_zduvodneni`. (Mluvčí nemohl znát data, která ještě neexistovala.)
4. **Ústřední vs. vedlejší tvrzení.** Verdikt se vztahuje k ústřednímu
   tvrzení výroku. Drobná nepřesnost ve vedlejším údaji nesráží výrok na
   `nesedi` — komentuje se ve zdůvodnění. Obsahuje-li výrok více ústředních
   tvrzení s různými verdikty, rozdělí se na více položek.
5. **Čísla se zdrojem.** `verdikt_zduvodneni` musí citovat konkrétní hodnoty
   s odkazem na zdroj (`data/indicators.json`, `data/claims.json`, primární
   zdroj s URL). Verdikt bez čísel je nepřípustný — s výjimkou
   `neoveritelne`, kde se místo čísel uvádí, jaká data chybí a kde jsme je
   hledali.
6. **Žádné motivy.** Verdikt popisuje vztah výroku k datům. Slova jako „lže",
   „klame", „manipuluje" do zdůvodnění nepatří.

---

## 5. Kdo a kdy stavy přepočítává

- **Rutina** (viz `PROMPT_ROUTINE.md`, blok D) přepočítává stavy závazků:
  legislativní větev každý běh (posun fáze v `data/legislativa.json`),
  indikátorovou větev den po kvartálním refreshi nebo po nové vlně dat
  v `data/indicators.json`. Změna stavu = aktualizace
  `stav`, `stav_duvod`, `stav_od` + záznam v `historie[]`.
- Discovery téže rutiny (blok C) navrhuje kandidáty na nové výroky do
  Ověřovny; verdikt (max 1 za běh, blok D) smí být přidělen až po plném
  postupu podle § 4.
- Změna stavu závazku nebo verdiktu je **redakční událost** — kandidát na
  článek či příspěvek na sítích.

---

## 6. Právo na odpověď, opravy a changelog

**Právo na odpověď.** Každý, jehož závazek či výrok Barometr hodnotí (politik,
ministerstvo, instituce), má právo na odpověď. Kontakt:
**josef@josefpavlovic.cz** (redakční kontakt projektu). Odpověď zveřejníme
u příslušné položky — odkazem nebo citací. Ukáže-li odpověď věcnou chybu
(v citaci, baseline, výpočtu nebo interpretaci), opravíme ji.

**Opravy = viditelný changelog.** Žádná tichá editace:

- Každá oprava stavu, verdiktu, citace nebo baseline se zapisuje do
  `meta.changelog[]` v `data/barometr.json` (datum, položka, co se změnilo,
  proč) a u závazků navíc do `historie[]` položky.
- Oprava vyvolaná odpovědí dotčené strany se v changelogu jako taková označí.
- Changelog je součástí veřejného datasetu — historie hodnocení je dohledatelná
  stejně jako hodnocení samo.

**Reinterpretace.** Ukáže-li se interpretace závazku jako nefér nebo věcně
vadná (např. zvolený indikátor slib ve skutečnosti neměří), lze ji změnit —
vždy přes changelog, s novou baseline fixovanou k **původnímu** datu slibu
(nikdy k datu reinterpretace).

---

## 7. Shrnutí enumů pro validátor

Kanonické hodnoty, které `ingest/validate-barometr.js` vynucuje:

```
commitments[].stav ∈ {
  "nema_meritelny_obsah",
  "ceka_na_data",
  "plni_se",
  "bez_pohybu",
  "opacny_smer",
  "splneno"
}

statements[].verdikt ∈ {
  "sedi_s_daty",
  "nesedi",
  "zavadejici_kontext",
  "neoveritelne"
}
```

Doplňující invarianty plynoucí z metodiky (vynucuje validátor):

- `citace_verbatim` / `vyrok_verbatim` nesmí být prázdné a musí mít zdroj
  s URL a datem (§ 1, § 2, § 4.4).
- Závazek se `stav ≠ nema_meritelny_obsah` musí mít alespoň jeden checkpoint:
  neprázdné `linked_indicators` (každý s `baseline_value`, `baseline_year`,
  `direction_wanted`) **nebo** neprázdné `legislativa_ids` (§ 2, § 3).
- `linked_indicators[].id` musí existovat v `data/indicators.json`;
  `legislativa_ids` musí existovat v `data/legislativa.json` (FK integrita).
- `stav_duvod` je povinný u všech stavů kromě `ceka_na_data`;
  `verdikt_zduvodneni` je povinné vždy (§ 3.6, § 4.4 bod 5).
- Každá položka `historie[]` a `meta.changelog[]` nese datum a důvod (§ 6).

---

## 8. Hlasy ze zdravotnictví

Třetí část Barometru (`data/hlasy.json`, sekce 3 na `barometr.html`). Ověřovna
hodnotí výroky politiků; Hlasy sledují veřejné **texty** lidí, kteří
zdravotnictví řídí, zastupují nebo komentují: komentáře, stanoviska, tiskové
zprávy, blogy, rozhovory.

### 8.1 Co záznam obsahuje

| Pole | Obsah |
|---|---|
| `osoba` | odkaz do `osoby[]`: jméno, funkce, instituce a **veřejný doklad funkce** (`funkce_doklad {url, citace, overeno}`) |
| `kdy`, `kde {nazev, url}` | datum a odkaz na původní text |
| `titulek` | titulek původního textu |
| `tema` | o čem text je, vlastními slovy redakce (1–2 věty) |
| `citace` | nepovinná krátká doslovná citace, nejvýš 300 znaků |
| `linked_indicators` | aspoň jeden indikátor z kontraktu, který se k tématu váže; hodnota se na stránce čte živě |
| `linked_articles` | naše články k tématu; stránka ukáže jen vydané |
| `stav` | `tema` nebo `overeno` |

Záznam ve stavu **`tema`** říká jen: tenhle člověk o tomhle píše, tady je
originál a tady jsou data, která k tomu měříme. Nehodnotí, jestli má autor pravdu.

Záznam ve stavu **`overeno`** navíc nese `tvrzeni` (jedno ověřitelné faktické
tvrzení z textu), `verdikt`, `verdikt_zduvodneni` a `zdroje`. Platí pro něj celá
§ 4: stejný výčet verdiktů, tolerance, steel-man, data doby vzniku textu, žádné
motivy. Názor, doporučení a prognóza se nehodnotí.

### 8.2 Koho sledujeme

Seznam `osoby[]` je sestavený **podle funkcí**, ne podle jmen: ministr, ředitelé
pojišťoven a státních ústavů, prezidenti komor, předsedové odborných společností,
odborů, asociací poskytovatelů a pacientských organizací, a komentátoři, kteří
o zdravotnictví soustavně publikují. Funkce, u které se držitele nepodařilo
ověřit na stránce instituce, má `jmeno: null` a záznam na ni odkázat nesmí.
Bez veřejného dokladu funkce se jméno do datasetu nedostane (GOVERNANCE § 6 bod 1).

Od 3. 12. 2026 jsou v seznamu i všichni členové Výboru pro zdravotnictví
Poslanecké sněmovny (pole `klub`, `psp_url`; doklad = stránka členů výboru).
Stránka `hlasy.html` u nich odkazuje na profil na psp.cz a na vystoupení na
plénu ve stenozáznamech. Příjmení, které je zároveň běžné slovo („Malá“,
„Síla“), nese příznak `jen_cele_jmeno`: automat ho v titulku uzná jen
s křestním jménem. Jednání výboru samotného se zatím nesleduje, viz
`05_M1_Starter/PLAN-HLASY-VYBOR.md`.

Jmenovci a tvary shodné s běžným slovem (od 7. 12. 2026):

- Stojí-li před příjmením **jiné** běžné křestní jméno, jde o jmenovce
  a titulek se osobě nepřiřadí („Jan Dušek“ není Ladislav Dušek, „Petr Kolář“
  není David Kolář). Seznam jmen je `KRESTNI_JMENA` v `ingest/fetchers/hlasy.js`.
- `nejasne_tvary` — tvary příjmení, které jsou i běžným slovem, platí jen
  s křestním jménem. U Vlastimila Válka jsou to „Válka“, „Války“, „Válku“,
  „Válkou“ (titulky o válkách mu jinak padaly na profil); „Válek“, „Válkem“,
  „Válkovi“ platí samy.
- `jmenovec_mimo_zdravotnictvi` — osoba má známého jmenovce mimo obor (herec,
  vědec, diplomat). V obecném médiu se samotné příjmení uzná jen u titulku
  o zdravotnictví; ve zdravotnickém médiu a s křestním jménem platí vždy.
  Nastaveno u Ladislava Duška, Davida Koláře a Jiřího Maška.

Pravidla platí zpětně: denní běh `hlasy.yml` při zápisu do
`data/hlasy-debaty.json` přepočítá osoby celého archivu (`pretaguj`). Chybné
přiřazení z titulku zmizí, přiřazení podle autora kanálu zůstane. Ručně bez
sítě: `npm run data:hlasy-pretagovat`.

### 8.3 Odkud bereme a odkud ne

Registr `zdroje[]` rozlišuje dva režimy:

- **`auto`** — veřejný kanál RSS/Atom, který strojové čtení dovoluje. Týdenní
  workflow `hlasy.yml` (`ingest/fetchers/hlasy.js`) z něj čte jen titulek, odkaz,
  datum a autora položek. Před každým čtením kontroluje `robots.txt`; text článků
  nestahuje. Výstupem je seznam kandidátů v průběžné issue, nic se nepublikuje.
- **`rucni`** — zdroj, který automat číst nesmí. Patří sem LinkedIn (podmínky
  služby zakazují automatický přístup bez ohledu na to, zda se text kopíruje,
  nebo parafrázuje), weby, jejichž `robots.txt` vyhrazuje obsah proti AI robotům
  (`User-agent: AI`, `GPTBot`, `CCBot` apod.), a weby, které automatický požadavek
  odmítají. Text z takového zdroje zařadí člověk: vloží odkaz a to, co se má ověřit.

Výhradu v `robots.txt` čteme široce: stačí zákaz pro kteréhokoli z běžných AI
robotů, i když nás výslovně nejmenuje. Je to konzervativní výklad; zúžit ho
(nebo si od vydavatele vyžádat souhlas) může jen vydavatel portálu.

**Výjimka vydavatele (3. 12. 2026).** U jmenovitě schválených zdrojů se výhrada
mířená na jmenované AI roboty nepoužije. Důvod: z kanálu RSS bereme jen titulek,
odkaz a datum, tedy to, k čemu je kanál určen; text článku se nestahuje a žádný
jazykový model ho nezpracovává. Výjimka se zapisuje ke zdroji jako
`robots.vyjimka {rozhodl: "vydavatel", datum, rozsah}` a validátor ji bez těchto
polí nepustí. Nevztahuje se na pravidla pro `User-agent: *` ani na pravidla přímo
pro nás: ta platí vždy. K 3. 12. 2026 ji mají Deník N, iROZHLAS a Hospodářské
noviny. Aktuálně.cz ji mít nemůže, protože jeho `robots.txt` zakazuje cestu
`/rss/` všem robotům, a zůstává ruční. Výjimku ruší žádost provozovatele zdroje.

### 8.4 Co se s cizím textem smí

Odkaz, titulek, vlastní shrnutí tématu a krátká citace. Nepřebíráme odstavce,
perexy ani celé texty. Záznam nikdy netvrdí o autorovi víc, než je v jeho textu.

### 8.5 Kdo rozhoduje

`data/hlasy.json` nese jména a hodnocení jmenovaných osob, proto je každá jeho
změna **třída C** (`scripts/pr-gate.js`): záznam připraví rutina nebo redakce,
schvaluje vydavatel. Právo na odpověď a opravy podle § 6 platí stejně.

### 8.6 Invarianty (vynucuje `ingest/validate-hlasy.js`)

- Osoba se jménem má `funkce_doklad` s https odkazem, citací a datem ověření.
- Záznam odkazuje na osobu s ověřeným držitelem funkce a má https odkaz na originál;
  jeden původní text = nejvýš jeden záznam.
- Každý záznam má aspoň jeden existující indikátor.
- `stav: tema` nenese tvrzení ani verdikt; `stav: overeno` nese tvrzení, verdikt
  z výčtu § 4.2, zdůvodnění s konkrétními čísly a zdroje.
- Zdroj v režimu `auto` je kanál RSS/Atom s `robots.dovoleno: true`; LinkedIn smí
  být jen `rucni`.

### 8.7 Zdravotnictví dnes: přehled debat (`hlasy.html`)

Stránka `hlasy.html` ukazuje titulky ze zdrojů v režimu `auto` za zvolené období (dnes a včera, týden, měsíc, dva měsíce, půl roku, celý archiv). Data jsou v `data/hlasy-debaty.json`; workflow `hlasy.yml` je jednou denně doplní a otevře PR.

Zpětné doplnění: s přepínačem `--archiv` (ve workflow vstup `archiv: ano`) projde sběrač u kanálů WordPressu (adresa končí `/feed/`) i starší stránky `?paged=2, 3, …`, dokud nejsou všechny položky stránky starší než okno (nejvýš 200 dní, nejvýš 2 500 stránek na kanál), stránka není prázdná, neopakuje jen známé položky, nevrátí chybu nebo ji nezakazuje robots.txt. Ostatní kanály stránkovat neumějí, z nich je jen to, co drží v aktuálním výpisu. Půlroční archiv je proto u odborných webů a institucí na WordPressu úplnější než u velkých médií. Tempo zůstává jeden požadavek za 3 sekundy.

1. **Co se ukládá.** Jen `kdy`, `titulek` (nejvýš 200 znaků), `url`, `zdroj`, `tema`, `vaha`, `tagy` (§ 8.12) a případně `osoby`. Jiné pole validátor odmítne. Text článků, perexy ani obrázky se nestahují a neukládají. Piktogramy témat jsou naše vlastní.
2. **Archiv roste.** Nové položky se přidávají ke starým podle `url`, nic se nemaže až do stropu 6 000 položek. Strop na jeden zdroj není: do přehledu jde každý titulek, který sběrač vybral (do 3. 12. 2026 to bylo nejvýš 8 na zdroj a běh).
3. **Téma** určuje první shoda klíčového slova v titulku (`TEMATA` ve sběrači); bez shody je téma `ostatni`.
4. **Váha** je odhad dopadu na zdravotní politiku spočítaný jen z titulku a zdroje: +3, když titulek jmenuje osobu ze seznamu funkcí; +2 za každé slovo z okruhu zákon, novela, vyhláška, Sněmovna, vláda, ministr, rozpočet, úhrady, pojistné, reforma, dohodovací řízení, stávka (nejvýš +4); +2, když zdrojem je instituce, která rozhoduje nebo vyjednává; +1 za komentář. Rutinní úřední oznámení (výběrová řízení, volná místa, pozvánky, výroční zprávy) mají váhu 0. Bez jazykového modelu. Váha řadí jen řeku titulků pod titulní stranou; o tom, co je na titulní straně nahoře, rozhodují od 14. 12. 2026 události (§ 8.16).
5. **Co váha není.** Neříká nic o pravdivosti ani kvalitě textu. Zařazení titulku není naše tvrzení o jeho obsahu ani o osobě, kterou jmenuje.
6. **Podcasty** se berou stejně: z kanálu RSS jen název dílu, datum a odkaz. Zvuk se nestahuje ani nepřepisuje.
7. **Třída změny.** Úprava `data/hlasy-debaty.json` je třída A (pravidlo `prehled-debat` v `scripts/pr-gate.js`), protože soubor nese jen titulky a odkazy a validátor nic jiného nepustí. Registr osob a zdrojů `data/hlasy.json` zůstává třída C.


### 8.8 Ze Sněmovny: vystoupení členů zdravotního výboru na plénu

Sekce „Ze Sněmovny“ na `hlasy.html` čte `data/hlasy-projevy.json`. Plní ho
`ingest/fetchers/psp-projevy.js` (workflow `hlasy-projevy.yml`, jednou týdně).

- **Zdroj.** Stenoprotokoly pléna na `www.psp.cz/eknih/<období>/stenprot/`.
  `robots.txt` Sněmovny tyto cesty strojově číst dovoluje. Zvuk (`/*.mp3$`)
  a dokumenty (`/doc/`, `orig2.sqw`) sběrač nečte.
- **Kdo.** Jen poslanci ze seznamu `osoby[]` s polem `psp_url` (členové Výboru
  pro zdravotnictví). Mluvčího určuje odkaz `detail.sqw?id=…` u jména přímo ve
  stenoprotokolu, ne shoda jména v textu.
- **Co se ukládá.** Datum, schůze, bod pořadu a číslo tisku (z pořadu schůze),
  role uvedená u jména, počet slov, doslovný úryvek do 320 znaků a odkaz na
  vystoupení. Úryvek začíná první větou po úvodních pozdravech („Děkuji za
  slovo“, „Vážené kolegyně“); vynechaný začátek značí výpustka. Úryvek se
  neupravuje ani neshrnuje.
- **Co se vynechává.** Slova předsedajícího, který schůzi řídí (označení
  „Předseda PSP“, „Místopředseda PSP“), a vstupy kratší než 40 slov.
- **Řazení.** Vystoupení jsou seskupená podle bodu pořadu. Napřed body, jejichž
  název obsahuje zdravotnický výraz (zdraví, pojištění, léky, návykové látky,
  nemocnice a podobně), potom ostatní. Zařazení bodu je pravidlo nad názvem,
  ne hodnocení obsahu vystoupení.
- **Upozornění.** Novější části stenoprotokolu nesou poznámku Sněmovny
  „Neprošlo jazykovou korekturou, neautorizováno“. Stránka to u sekce uvádí.
- **Uchování.** V souboru zůstává posledních 60 dní.
- **Třída změny.** Soubor nese jména a doslovné výroky, PR je třída C.

### 8.9 Odkazy a piktogramy na `hlasy.html`

Každý odkaz na zprávu, stenozáznam, tisk, indikátor i článek se otevírá
v nové záložce, aby přehled zůstal otevřený. Piktogramy jsou vlastní čárové
kresby (téma, druh zdroje, jmenovaná osoba, datum, váha v řazení); jejich
význam je ve vysvětlivkách na konci stránky. Barvu nenesou: červená zůstává
hrotu střelky kompasu.

### 8.10 Jednání výboru: záznamy z videoarchivu a strojový přepis

- **Seznam záznamů** (`data/vybor-zaznamy.json`) plní
  `ingest/fetchers/vybor-zaznamy.js` z veřejného seznamu `videoarchiv.psp.cz`.
  Ukládá jen název, kategorii, datum, délku a odkaz na přehrávač. Zařazuje
  schůze Výboru pro zdravotnictví a semináře, kulaté stoly, slyšení
  a konference, jejichž název obsahuje zdravotnický výraz.
- **Podmínky zdroje.** U každého záznamu je uveden zdroj „Kancelář Poslanecké
  sněmovny (VIDEO: KPS)“. Záznam neupravujeme, nezpeněžujeme a neužíváme
  v kampani; stránka na něj vede odkazem do přehrávače Sněmovny.
- **Přepis** (`ingest/vybor-prepis.js`, spouští se ručně) je strojový: nese
  upozornění, časy a hlasy označené „mluvčí 1, 2…“. Jméno k hlasu doplňuje jen
  člověk po poslechu a smí to být pouze jméno ze seznamu `osoby[]`
  (`validatePrepis`). Výrok z jednání výboru se do Hlasů nebo do „Kdo co řekl“
  dostane jen po poslechu člověkem a s časem v záznamu.
- **Co neděláme.** Jednání neshrnujeme jazykovým modelem a nepřipisujeme
  výroky podle odhadu.

### 8.11 Obrázky na `hlasy.html`: vlastní kresby a portréty

Stránka nepřebírá žádné fotografie z cizích článků (práva redakcí a agentur,
žádné požadavky na cizí servery). Obrázky jsou dvojího druhu:

- **Vlastní kresby** (`src/hlasy-kresby.js`): čárové ilustrace témat, institucí
  a situací v jednom rukopisu (plátno 120 × 90, inkoustová linka, stín šrafurou).
  Hlavní zprávy mají kresbu svého tématu, rubriky kresbu v záhlaví.
- **Portréty členů Výboru pro zdravotnictví** (`assets/hlasy/portrety/`,
  seznam `data/hlasy-portrety.json`): oficiální fotografie z webu Sněmovny
  překreslená pevným grafickým filtrem na černobílou rytinu
  (`scripts/build-hlasy-portrety.js`, ImageMagick). Filtr nic negeneruje ani
  nedomýšlí, podoba odpovídá předloze. Původní fotografie se v repozitáři
  neukládají. Užití fotografií Kanceláře Poslanecké sněmovny jako předlohy je
  rozhodnutí vydavatele z 3. 12. 2026.
- Kdo portrét nemá, má **monogram**: iniciály na kresbě své instituce.
  Portrét generovaný umělou inteligencí u jmenované osoby nepoužíváme.

Předlohy stahuje `ingest/fetchers/psp-fotky.js` (čte robots.txt, 1 požadavek
za 3 s). Web Sněmovny je z prostředí agenta nedosažitelný, sběr proto běží
z GitHub Actions (`psp-probe.yml`, vstup `fotky=ano`); po změně složení výboru
se spustí znovu a portréty se přegenerují `npm run build:hlasy-portrety`.
Portréty a jejich seznam jsou v bráně PR třída C (zobrazují konkrétní osoby).

Budovy institucí kreslíme podle skutečnosti: předlohou je volně licencovaná fotografie (u Ministerstva zdravotnictví snímek Björna Laczaye z Wikimedia Commons, CC BY 2.0), kterou týž filtr převede na kresbu. Autora, licenci a odkaz na předlohu drží `data/hlasy-portrety.json` v poli `budovy` a stránka je uvádí v legendě. Ministr zdravotnictví, který není členem výboru, má portrét ze své poslanecké fotografie (`foto_psp: true` v `data/hlasy.json`).

Sekce Ze Sněmovny ukazuje šest vystoupení jako ukázku a rejstřík bodů pořadu; všechna vystoupení k jednomu bodu jsou na podstránce `hlasy-snemovna.html?bod=<klíč>` v pořadí, jak zazněla.

### 8.12 Tagy: sledování kauz a témat v čase

Každý titulek v přehledu debat dostane při sběru jeden až šest tagů. Slouží k tomu, aby šlo jednu kauzu, nemoc, instituci nebo téma sledovat napříč týdny a zdroji; stránka `hlasy-tema.html?tag=<id>` ukáže všechno k jednomu tagu na časové ose a `?osoba=<id>` všechno, kde je jmenována jedna osoba.

1. **Slovník.** Tagy jsou jen ze slovníku `data/hlasy-tagy.json`. Každý má `id`, `nazev`, `druh` (`kauza`, `nemoc`, `tema`, `instituce`, `forma`, `rutina`) a `vzory`. Tag mimo slovník validátor odmítne.
2. **Přiřazení je mechanické.** Tagy určuje shoda vzoru s titulkem bez diakritiky (`src/hlasy-tagy.js`, funkce `tagyTextu`). Vzor se porovnává od začátku slova; `$` na konci znamená celé slovo; `+` mezi částmi znamená, že v titulku musí být všechny. Jazykový model se nepoužívá, takže stejný titulek dostane vždy stejné tagy a každé přiřazení jde dohledat ke vzoru.
3. **Bez shody** dostane titulek záložní tag podle hrubého tématu (`zalozni` ve slovníku), aby žádná položka nezůstala bez tagu.
4. **Úřední deska.** Titulek s tagem druhu `rutina` (výběrová řízení, oznámení úřadů, pozvánky) nedostane tag druhu `kauza` a jeho váha se nezvyšuje. V přehledu je schovaný za přepínačem a do titulní strany ani do sledovaných kauz se nepočítá.
5. **Sledované kauzy** na `hlasy.html` jsou tagy druhu `kauza` s nejvíce titulky ve zvoleném období; u každého je sloupkový graf po týdnech.
6. **Nový tag.** Přidá se záznam do `data/hlasy-tagy.json` a spustí `npm run data:hlasy-pretagovat`. Přetagování běží bez sítě nad celým archivem, takže nový tag hned platí i zpětně. Totéž udělá sběrač při každém denním běhu.
7. **Co tag není.** Tag říká, o čem titulek je, ne co si o tom myslíme. Zařazení pod kauzu není tvrzení o osobě ani o instituci, kterou titulek jmenuje.
8. **Záznamy a vystoupení ve Sněmovně** tagy uložené nemají; stránka je dopočítá stejnou funkcí z titulku, tématu a bodu pořadu.
9. **Šum.** Položka z obecného zdroje (ne zdravotnického), která nemá zdravotnické klíčové slovo ani jmenovanou osobu, do přehledu nejde. Krátké zkratky se porovnávají jako celá slova, aby „VZP“ nebo „sestra“ nechytaly cizí slova.

### 8.13 Spis tagu, kdo o čem mluví a odběr přes RSS

1. **Spis tagu.** Stránka `hlasy-tema.html?tag=<id>` ukazuje nad časovou osou, co k tagu máme mimo titulky: indikátory, materiály v legislativě, body pořadu Sněmovny a naše vydané články. Vybírá se strojově: stejné vzory tagu se porovnají s názvem indikátoru, materiálu nebo článku. U širokých tagů, kde by shoda názvu zaváděla (například „Platy zdravotníků“ a „Přímé platby pacientů“), jsou indikátory vybrané ručně v poli `indikatory` slovníku; validátor hlídá, že existují.
2. **Co spis není.** Zařazení indikátoru nebo článku ke kauze neříká, že data dávají někomu za pravdu. Verdikt nese jen záznam s ověřením (§ 8.1).
3. **Kdo o čem mluví** (`hlasy-tema.html?pohled=kdo-o-cem`). Tabulka členů Výboru pro zdravotnictví a osmi nejčastějších tagů. Číslo je počet vystoupení na plénu za posledních 60 dní plus počet titulků, které člena jmenují. Obecné tagy (zákony, vláda a parlament) a úřední deska se nepočítají.
4. **Nula není hodnocení.** Prázdné pole znamená jen to, že v našich datech nic není. Jednání výboru, písemné interpelace ani práci mimo plénum nesledujeme a stránka to říká přímo pod tabulkou.
5. **RSS.** Každý tag a každá osoba má kanál `/api/hlasy-feed?tag=<id>` nebo `?osoba=<id>` (serverová funkce `api/hlasy-feed.js`, logika `src/hlasy-feed.js`). Nese totéž co stránka: titulek, odkaz na původní text, datum, zdroj a u vystoupení doslovný úryvek ze stenoprotokolu. O čtenáři nic neukládá: žádný e-mail, registrace ani cookies.

### 8.14 Vystoupení a hlasování vedle sebe

1. **Co ukazujeme.** Na stránce bodu pořadu (`hlasy-snemovna.html?bod=<klíč>`) je pod vystoupeními sekce „Jak k bodu hlasovali členové výboru“: každé hlasování pléna k bodu s názvem, datem, výsledkem a volbou každého člena Výboru pro zdravotnictví (pro, proti, zdržel se, nehlasoval, omluven, nepřihlášen). Odkaz vede na hlasování na psp.cz.
2. **Co nehodnotíme.** Stránka neříká, jestli hlasování odpovídá tomu, co poslanec řekl. K jednomu bodu se hlasuje víckrát (procedurální návrhy, pozměňovací návrhy, zákon jako celek) a hlas proti pozměňovacímu návrhu není hlas proti zákonu. Validátor nedovolí v datech žádné pole navíc, tedy ani verdikt.
3. **Zdroj.** Otevřená data Sněmovny (`hl-2025ps.zip`, `poslanci.zip`), sběrač `ingest/fetchers/psp-hlasovani.js`, logika `ingest/lib/psp-hlasovani.js`, výstup `data/hlasy-hlasovani.json`. Běží v týdenním workflow `hlasy-projevy.yml`; výsledek jde do PR třídy C.
4. **Vazba na bod.** Hlasování se k bodu přiřadí podle čísla schůze a čísla bodu pořadu. Navíc musí název hlasování sdílet s názvem bodu aspoň jedno významové slovo; jinak se hlasování vynechá a vypíše do logu.
5. **Samokontrola dat.** Stavbu otevřených dat nešlo z prostředí agenta ověřit na živých datech. Sběrač proto před zápisem kontroluje, že součet jmenovitých hlasů pro a proti sedí u každého hlasování na souhrn a že jméno poslance z otevřených dat sedí na jméno v našem seznamu. Při jediné neshodě skončí chybou a soubor nepřepíše.
6. **Zpochybněná hlasování** se vynechávají; platí až opakované.
7. **První běh** zkontroluje vydavatel ručně proti psp.cz, než PR s daty zmerguje.

### 8.15 Odběr tagu e-mailem

1. **Co to je.** Na stránce tagu (`hlasy-tema.html?tag=<id>`) si čtenář může nechat posílat nové titulky a vystoupení k tagu. Úřední rutinu a osoby odebírat nejde; na ty je RSS.
2. **Co ukládáme.** E-mail, id tagu a tři data (žádost, potvrzení, den poslední rozesílky). Žádná IP adresa, žádné jméno, žádné měření otevření. Tabulka `hlasy_odber`, migrace `api/migrations/0003_hlasy_odber.sql`, databáze Neon (EU).
3. **Dvojí potvrzení.** Žádost pošle potvrzovací e-mail; bez potvrzení nic neposíláme a žádost po 7 dnech mažeme. Odpověď formuláře je stejná, ať adresa odběr má, nebo ne. Potvrzení i odhlášení se dělá tlačítkem (POST), protože poštovní servery odkazy předem otevírají. Odhlášení řádek smaže.
4. **Rozesílka.** Vercel Cron denně v 5:23 UTC volá `api/hlasy-odber-rozeslat.js`. Ta si do tabulky `hlasy_odber_videno` zapíše otisky položek, které v datech vidí poprvé, a každému odběru pošle to, co poprvé viděla po jeho poslední rozesílce. Nezáleží tedy na datu titulku, jen na tom, kdy se objevil v našich datech. Úplně první běh jen zapíše a nic nepošle. Když odeslání selže, den se neposune a zpráva jde druhý den.
5. **Obsah zprávy.** Mechanický výpis: titulek, zdroj, datum, odkaz na původní text, nejvýš 15 položek. Žádný text nepíše jazykový model a nic se nehodnotí.
6. **Odesílání.** Resend, z domény ověřené v účtu vydavatele (`HLASY_ODBER_FROM`). Bez proměnných `RESEND_API_KEY`, `HLASY_ODBER_FROM`, `HLASY_ODBER_SECRET` a `DATABASE_URL` vrací funkce 503 a formulář odkáže na RSS; rozesílka navíc vyžaduje `CRON_SECRET`.
7. **Vztah k ústavě.** GOVERNANCE § 6.3 dnes dovoluje jen e-mail pro newsletter. Odběr se smí zapnout (nastavit proměnné) až poté, co vydavatel § 6.3 rozšíří o e-mail se sledovaným tagem.

### 8.16 Události: co je na titulní straně nahoře

1. **Proč.** Váha titulku (§ 8, bod 4) počítá výskyt slov a jmen. Dne 13. 12. 2026 tak byla hlavní zprávou výstava v Chebu (příjmení lékaře shodné s názvem obrazu), druhá zpráva z Nikaraguy („vládce“ jako „vláda“), zatímco výpadek eReceptu, o kterém psalo pět zdrojů, měl u čtyř z nich váhu 0. Váha hodnotila každý titulek zvlášť a neuměla poznat, že o jedné věci píše víc redakcí.
2. **Jednotka.** Titulní strana pracuje s událostí: titulky různých zdrojů o téže věci. Dva titulky patří k sobě, když je dělí nejvýš dva dny a sdílejí aspoň tři významová slova, nebo dvě slova a tag kauzy či instituce, nebo dvě slova a stejnou jmenovanou osobu. Slova se porovnávají podle kmene (prvních pět písmen bez diakritiky). Nepočítají se slova obecná (zdraví, nemocnice, lékař, pacient, péče, ministr) a slova, která jsou v titulcích na víc než polovině dní balíku: v týdnu, kdy se denně píše o porodnicích, slovo „porodnice“ dvě zprávy nespojí. U titulků se stejnou sledovanou kauzou stačí dvě společná slova včetně běžných. Počet titulků o běžnosti nerozhoduje, jinak by se událost s velkým pokrytím sama rozpadla. Spojování je tranzitivní. Souhrn dne („A | B | C“) se nespojuje s ničím a skóre nemá.
3. **Skóre události.** +2 za každý další zdroj (nejvýš +8); +2, když jedná stát nebo pojišťovna (ministerstvo, vláda, Sněmovna, Senát, pojišťovna, SÚKL, jmenovaná osoba ze seznamu); +2 rozhodnutí nebo zákon, +2 výpadek nebo krize (obojí dohromady +3); +1 sledovaná kauza; +1 prvotní zdroj, tedy sdělení instituce, o kterém píše i někdo další; −1, jsou-li to jen komentáře.
4. **Brána.** Na titulní stranu smí událost se skóre aspoň 3 (jediný zdroj potřebuje dva signály), s aspoň jedním věcným tagem (ne jen záložní „různé“) a bez tagu úřední rutiny.
5. **Rozvržení.** Napřed události s titulkem ve zvoleném období, seřazené podle skóre, počtu zdrojů a data. Když jich není pět, doplní se z posledních sedmi dnů; starší událost ztrácí bod za každý den. Jedna kauza nebo nemoc je nahoře jen jednou, z jednoho zdroje nejvýš dvě zprávy. Telegraf ukazuje zbylé události období, každou jednou.
6. **Vysvětlení pro čtenáře.** U každé zprávy nahoře stojí důvody, ze kterých se skóre skládá (například „5 zdrojů · výpadek nebo krize · prvotní zdroj“). U hlavní zprávy je seznam „Píší o tom také“ s titulky dalších zdrojů.
7. **Kde to je.** `src/hlasy-udalosti.js` (čisté funkce `kmeny`, `seskup`, `ohodnot`, `udalosti`), rozvržení `rozvrhTitulni` v `src/hlasy.js`, testy `tests/hlasy-udalosti.test.js`. Počítá se v prohlížeči z polí, která v `data/hlasy-debaty.json` už jsou; nové pole v datech nevzniká a platí to i zpětně.
8. **Co skóre není a co neumí.** Neříká nic o pravdivosti ani kvalitě textu. Počet zdrojů měří zájem redakcí, ne dopad na pacienty. Zprávu ze zahraničí pravidla neodliší, pokud titulek obsahuje slovo jako „zákon“ a má věcný tag. Spojování se může splést oběma směry: dvě zprávy o stejné věci s odlišnými slovy zůstanou zvlášť, dvě různé zprávy se stejnými slovy se spojí. Bez jazykového modelu.
