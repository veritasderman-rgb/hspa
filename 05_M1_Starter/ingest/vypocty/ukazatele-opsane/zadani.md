# Zadání: ukazatele převzaté z publikací

**Otázka.** Stojí číslo, které web ukazuje, opravdu ve zdroji, a má zdroj novější rok?

Padesát ukazatelů nemá strojově čitelná data, jsou ve zprávách, studiích a tabulkách v PDF. Každý rok každé řady má v `vstup/opisy.json` citát ze zdroje a výraz složený jen z čísel toho citátu. Skript `vstup.py` zdroj stáhne a citát v něm najde, `vypocet.py` z výrazu spočítá hodnotu.

## Co ověření změnilo

- **Kybernetické incidenty 2020:** 16 místo 17 (graf 14 zprávy NÚKIB), doplněný rok 2019.
- **Konopí u šestnáctiletých:** řada na desetiny, rok 2011 je 42,3 %, ne 43 %.
- **HIV:** celá řada 2015–2025 z výroční zprávy SZÚ, rok 2022 je 2,7, ne 2,8.
- **Kouření patnáctiletých:** řada 2014–2022 je zpátky, ověřená v datech HBSC.
- **Kouření v těhotenství:** doplněné roky 2016–2018.
- **Dárcovství krve:** roky 2017 a 2019 bez opory ve zdroji odstraněny.

## Pasti

1. **Způsob ověření** je u každého zdroje: skript (`text`), číslo jen v obrázku (`obrazek`), web otevřený v prohlížeči (`ctenar`).
2. **Antibiotika 2024.** ECDC uvádí 16,5 DDD, u Česka ale upozorňuje na změnu sběru dat. V datech rok je, web drží rok 2023.
3. **Nejde ověřit teď:** `incidence_prsu` (web JRC má odstávku) a `spokojenost_pece` (OECD odmítá stroje). Jsou v poli `cekaji`.
4. **Pořadí popisků v PDF** neodpovídá pořadí roků. U grafů je přiřazení přečtené z obrázku a je to v poznámce.

## Jak přidat nebo opravit opis

```
# upravit vstup/opisy.json (citát, výraz, zdroj)
python3 ingest/vypocty/ukazatele-opsane/vstup.py [složka se zdroji]
python3 ingest/vypocty/ukazatele-opsane/vypocet.py
python3 ingest/vypocty/ukazatele-opsane/zapis.py
node ingest/vypocty/ukazatele-opsane/kontrola.mjs --zapis
```
