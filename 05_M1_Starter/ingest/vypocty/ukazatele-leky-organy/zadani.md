# Zadání: léky, recepty, tuberkulóza a transplantace

**Otázka.** Sedí čísla, která web uvádí u osmi celostátních ukazatelů, když je spočítá skript z veřejných souborů SÚKL, WHO, KST a Eurostatu? Stejný skript počítá i složení spotřeby antidiabetik a léků na cholesterol, ze kterého čerpají dva články.

## Co kontrola našla

Spotřeba antidiabetik, antidepresiv a opioidů vycházela na webu asi o 0,8 % vyšší. Starý postup počítal „dodávky minus vratky“, jenže SÚKL uvádí vratky už se záporným znaménkem. Odečtením se tak vratky přičetly. Důkaz: starý postup dá u antidiabetik za rok 2025 přesně původních 450 519 004 denních dávek, správný 447 013 875. Po opravě se řada od hodnot OECD za Česko liší nejvýš o 1,8 % (dřív o 2,6 %).

## Pasti

1. **Vratky** (pohyb V) mají záporné znaménko. Jen se sčítá.
2. **Chybějící počet denních dávek.** U části přípravků ho starší soubory nemají, hlavně tramadol s dexketoprofenem (N02AJ14) v letech 2021–2023. Jen tam, kde chybí, se doplňuje z jiného hlášení stejného kódu SÚKL. Uvedený údaj má vždy přednost, protože se může v čase změnit (kód 249869 má 111,1 i 55,6 dávky na balení). Bez údaje zůstává pět kódů, jejich balení tvoří 0,09 % a do součtu nevstupují.
3. **Obyvatelé.** U léků průměr roku, u transplantací stav k 1. lednu.
4. **Recepty.** Výdej má desetinná místa, zahodit se nesmějí. Hodnota je rozdíl předpisu a výdeje v témže roce, ne podíl nevyzvednutých receptů z daného roku.
5. **Transplantace.** Počítají se orgány, ne pacienti. V roce 2014 má KST v celkovém součtu dárců 327 místo 328, ukazatele z toho řádku nečerpají.

## Známá mezera

Počty léčených diabetiků za roky 2021 a 2022 jsou opsané z metodické karty (`vstup/leceni-diabetici.csv`), roky 2023–2025 pocházejí ze sady `kraje-uzis`.

## Jak přepočítat

```
python3 ingest/vypocty/ukazatele-leky-organy/vstup.py     # stáhne asi 700 MB, jen při nových datech
python3 ingest/vypocty/ukazatele-leky-organy/vypocet.py
python3 ingest/vypocty/ukazatele-leky-organy/zapis.py
node ingest/vypocty/ukazatele-leky-organy/kontrola.mjs --zapis
```
