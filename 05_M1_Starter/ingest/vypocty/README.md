# Výpočty: zadání, vstup, skript, výstup, kontrola

Každé číslo, které na webu vzniklo výpočtem, spočítal skript uložený v repozitáři. Jazykový
model skript napíše a výsledek vysvětlí, ale **nikdy nesčítá, nedělí ani neodhaduje čísla sám**.
Do kontextu se mu velká data nevejdou celá a chybu by nikdo nepoznal ani nezopakoval.

## Jak vypadá jedna sada

`ingest/vypocty/<id>/`

| Soubor | Co obsahuje |
|---|---|
| `zadani.md` | otázka, přesná definice čitatele a jmenovatele, co se nepočítá a proč, známé pasti |
| `vstup.json` | adresa zdroje, datum stažení, otisk SHA-256, počet řádků a sloupců, licence |
| `vypocet.py` | hlavní výpočet v Pythonu, jen standardní knihovna; při jiném otisku vstupu se zastaví |
| `kontrola.*` | druhý přepočet napsaný znovu, v jiném jazyce (Node nebo SQL); porovná každé číslo |
| `protokol.py` → `protokol.md` | kola kontroly a jejich výsledek |
| výstup | `data/<id>.json` pro web a `data/<id>.csv` ke stažení |

Vstup do repozitáře nedáváme, když je velký nebo nemá jasnou licenci. Stačí adresa a otisk:
kdokoli si soubor stáhne a pozná, jestli je to týž.

## Drobná odvozená čísla v článcích

Procentní změna, násobek, podíl nebo počet dní z čísel, která ve zdroji stojí, nepotřebují vlastní
sadu. Stačí soubor `clanky/vstup/<slug-článku>.json` (vzor a typy v `clanky/zadani.md`), pak
`python3 ingest/vypocty/clanky/vypocet.py` a `node ingest/vypocty/clanky/kontrola.mjs --zapis`.
Kontrola ověří i to, že výsledek v článku opravdu stojí. V auditní poznámce článku uveďte cestu.

## Proč Python a ne R

Python umí číst velké soubory po řádcích, běží bez instalace na GitHubu i na běžném počítači
a přečte ho nejvíc lidí. R by dalo stejná čísla; smysl má u složitějších statistických modelů.
Víc než volba jazyka chrání druhý, zvlášť napsaný přepočet. Starší transformace v Node
(`ingest/transform_*.js`) zůstávají: i to jsou skripty, přepis by jen přidal chyby.

## Registr

`registr.json` říká u každého souboru v `data/`, odkud jsou jeho čísla. Nový soubor bez záznamu
neprojde testem `tests/vypocty.test.js`. Přehled a seznam dluhů: `docs/audit-vypocty.md`
(generuje `node scripts/audit-vypocty.mjs`).

| Typ | Význam |
|---|---|
| `sada` | úplná sada podle tohoto dokumentu |
| `skript` | čísla vyrobil skript, chybí samostatné zadání nebo druhý přepočet |
| `opis` | čísla opsaná ze zdroje, u každého odkaz nebo citace; nic se nepočítá |
| `redakcni` | texty, nastavení, hry; žádná statistika |
| `generovane` | sestaveno z jiných souborů repozitáře |
