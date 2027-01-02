# Certifikáty, e-maily o postupu a připomínky kurzu

Kurz „Jak funguje české zdravotnictví“ (`05_M1_Starter/kurz.html`) vydává po každém složeném kvízu
průběžné osvědčení a po posledním modulu certifikát o absolvování. Počet modulů (N) není nikde napevno, bere se z `data/kurz.json`. Obojí je PDF na A4 na šířku. Kdo kurz
začal a nedokončil, dostane nejvýš tři připomínky. Databáze k tomu není potřeba: stav účastníka drží
Brevo, certifikát se vyrábí z podepsaného odkazu.

## Jak to funguje

1. Čtenář složí kvíz (aspoň 4 z 5). Pod výsledkem se ukáže blok **Certifikát**: jméno a příjmení,
   e-mail (předvyplněný z brány kurzu, klíč `hspa-kurz-email`), souhlas a past na roboty.
2. Prohlížeč pošle `POST /api/kurz-postup` s odpověďmi hlavního modulu a s odpověďmi všech dřív
   složených modulů, které si pamatuje (`dalsi`). Server kvízy vyhodnotí znovu podle `data/kurz.json`.
3. Server načte kontakt z Breva, sloučí hotové moduly (jen přidává), uloží atributy `KURZ_*`
   a kontakt přidá do seznamu „Kurz – účastníci“. Je-li některý modul nový, pošle e-mail:
   - ne všechny hotové: „Modul M hotov: máte X z N“ s odkazem na průběžné osvědčení a na další modul,
   - všechny hotové (poprvé, nebo znovu po přidání modulů): „Kurz dokončen: váš certifikát“ s odkazem na certifikát o absolvování.
   Opakovaný kvíz už hotového modulu e-mail nepošle.
4. Odpověď vrací odkazy na certifikáty jen k modulům doloženým v tomto požadavku (ne podle stavu
   v Brevu), aby API neprozradilo, jestli adresa v kurzu už je. Prohlížeč si jméno a e-mail
   uloží (`hspa-kurz-ucastnik`) a po dalším složeném kvízu posílá postup sám. Odkazy drží
   v `hspa-kurz-certifikaty` a ukazuje je na úvodní stránce kurzu.
5. `GET /api/kurz-certifikat?t=…` vyrobí PDF jen z tokenu (žádná síť, žádný zápis), odkaz tedy
   platí napořád a funguje i při výpadku Breva.
6. Vercel Cron volá denně v 7:41 UTC `GET /api/kurz-pripominky`. Běh projde seznam kurzu a připomene
   se těm, kdo mají hotový aspoň jeden modul, ne všechny, kurz nikdy nedokončili, nevypnuli připomínky, nejsou v Brevu na černé listině
   a od poslední aktivity nebo připomínky uplynulo 7 dní (1. připomínka), 14 dní (2.) a 28 dní (3.).
   Po třetí už nic. Nejvýš 200 e-mailů za běh, zbytek přijde na řadu další den.
   `?nanecisto=1` jen spočítá. Odpověď obsahuje jen počty.

Moduly složené před spuštěním certifikátů mají v prohlížeči jen počet bodů, ne odpovědi. U nich stránka
napíše „Pro certifikát kvíz zopakujte“.

## Atributy kontaktu v Brevu

Založí se samy při prvním požadavku (`POST /v3/contacts/attributes/normal/{NAME}`; když už existují,
Brevo vrátí 400 a nic se neděje).

| Atribut | Typ | Význam |
|---|---|---|
| `KURZ_JMENO` | text | jméno na certifikát (poslední zadané) |
| `KURZ_HOTOVO` | number | počet hotových modulů 0–N |
| `KURZ_MODULY` | text | id hotových modulů oddělená čárkou, v pořadí kurzu |
| `KURZ_ZAHAJEN` | date | den prvního hotového modulu |
| `KURZ_AKTIVITA` | date | den posledního nově hotového modulu |
| `KURZ_DOKONCEN` | date | den dokončení všech modulů (jinak prázdné) |
| `KURZ_PRIPOMINEK` | number | kolik připomínek už odešlo |
| `KURZ_PRIPOMINKA` | date | den poslední připomínky |
| `KURZ_STOP` | boolean | účastník si připomínky vypnul |

Seznam „Kurz – účastníci“ se najde podle názvu, nebo založí v první složce účtu. Když to nejde
(chybí právo, jiný název), nastavte `KURZ_BREVO_LIST_ID`. Do newsletterového seznamu kurz nikoho
nepřidává; newsletter dál řeší jen brána kurzu přes `/api/subscribe`.

### Segment „začal a nedokončil“

Brevo → Contacts → Segments → Create a segment, podmínky (vše „AND“):

- Lists: is member of „Kurz – účastníci“,
- Contact attributes: `KURZ_HOTOVO` greater than 0,
- Contact attributes: `KURZ_DOKONCEN` is empty (podmínka přes `KURZ_HOTOVO` by po přidání modulů zahrnula i dřívější absolventy).

Pro „začal a vypnul připomínky“ přidejte `KURZ_STOP` is true. Segment „dokončil“ = `KURZ_DOKONCEN` is not empty.

## Proměnné prostředí (Vercel)

| Proměnná | | Význam |
|---|---|---|
| `BREVO_API_KEY` | povinná | stejný klíč jako newsletter; bez něj `/api/kurz-postup` vrací 503 |
| `KURZ_SECRET` | volitelná | tajemství pro podpis odkazů (aspoň 16 znaků). Když chybí, odvodí se jako `sha256('hspa-kurz-v1:' + BREVO_API_KEY)`. **Výměna klíče Breva bez nastaveného `KURZ_SECRET` zneplatní všechny rozeslané odkazy na certifikáty a na vypnutí připomínek**, proto ho doporučujeme nastavit. |
| `KURZ_FROM_EMAIL` | volitelná | odesílatel, výchozí `josef@josefpavlovic.cz`; musí to být ověřený sender účtu Brevo |
| `KURZ_FROM_NAME` | volitelná | jméno odesílatele, výchozí „Skóre zdravotnictví · Kurz“ |
| `KURZ_BREVO_LIST_ID` | volitelná | id seznamu účastníků, když se nemá hledat podle názvu |
| `CRON_SECRET` | povinná pro připomínky | aspoň 16 znaků; denní běh vyžaduje `Authorization: Bearer …` (Vercel Cron ji posílá sám), bez ní vrací 401 a nic nepošle |
| `KURZ_PRIPOMINKY` | volitelná | `vypnuto` = denní běh nic nepošle |

## Jak připomínky vypnout úplně

- Rychle a bez nasazení: ve Vercelu nastavit `KURZ_PRIPOMINKY=vypnuto` a redeploy (proměnné se
  načítají při nasazení).
- Natrvalo: odebrat položku `/api/kurz-pripominky` z `crons` ve `vercel.json`.
- Jednotlivec: odkaz „Vypnout připomínky“ v e-mailu (stránka s tlačítkem, POST nastaví `KURZ_STOP`);
  totéž dělají poštovní programy přes `List-Unsubscribe-Post` jedním klikem.

## Certifikát

Generátor `api/_kurz-certifikat.js` (`certifikatPdf`) je čistá funkce nad `pdf-lib`. Písma Source Serif 4
(Regular, Semibold, Italic) a Inter (Regular, Semibold; zúžené na latinku přes `pyftsubset`, protože
podmnožinu plného Interu `pdf-lib` vysází s chybějícími glyfy) jsou v `api/_fonts/` s licencí OFL.
Jméno, které písmo neumí (např. čínské znaky), API odmítne; latinka s diakritikou i cyrilice projdou.
Dlouhé jméno se zmenší na jeden řádek. Číslo certifikátu = prvních 10 znaků podpisu tokenu.

Finální certifikát: dvojitý rámeček, značka HSPA Kompas, jméno, e-mail, časová osa modulů,
datum dokončení, „Josef Pavlovic, vydavatel“, pečeť N/N. Průběžné osvědčení: jednoduchý rámeček,
modul jako hlavní text, stupnice modulů se šipkou u složeného modulu, počet hotových a zbývajících,
ciferník postupu rozdělený na N dílů.

Políčka modulů jsou v jedné řadě, dokud se všechny názvy vejdou nejvýš na tři řádky, jinak ve dvou
řadách (`rozvrzeniModulu`). Ve dvou řadách průběžné osvědčení nevypisuje řádek „Zbývá: …“.

## Když do kurzu přibudou moduly

Nové moduly se přidávají **jen na konec** `data/kurz.json`. Finální certifikát vydaný dřív (aspoň pro
prvních 8 modulů, `MODULU_PRVNIHO_VYDANI`) dál platí a ukazuje rozsah, v jakém byl kurz dokončen.
Absolvent nedostává připomínky (má `KURZ_DOKONCEN`); když složí i nové moduly, přijde mu nový
certifikát s novým datem a `KURZ_DOKONCEN` se přepíše.

## Soukromí

Ukládá se jméno, e-mail, hotové moduly a data (Brevo, zpracovatel). Odkaz na certifikát obsahuje jméno
a e-mail (base64 v URL), proto stránka kurzu i `o-projektu.html` upozorňují, ať ho lidé dál neposílají,
pokud nechtějí. Logy obsahují jen otisk adresy. Adresu nikdo neověřuje (jednoduchý opt-in jako
u newsletteru): kdo zná cizí e-mail a složí kvíz, může na něj nechat poslat certifikát se svým jménem.
Smazání na požádání: v Brevu smazat kontakt (nebo vymazat atributy `KURZ_*` a odebrat ze seznamu).

## Testy

`tests/kurz-certifikat.test.js` (tokeny, kvíz, slučování, texty e-mailů, výběr připomínek, PDF,
handlery s podstrčeným `fetchFn`) a `tests/kurz.test.js` (čisté funkce prohlížeče).
