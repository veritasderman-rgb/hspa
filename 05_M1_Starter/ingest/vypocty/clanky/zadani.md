# Zadání: odvozená čísla v článcích

**Otázka.** Článek občas uvádí číslo, které ve zdroji přímo nestojí, ale vzniklo jednoduchým
výpočtem z čísel, která ve zdroji stojí: procentní změna mezi dvěma roky, násobek, podíl,
součet, součin (strop výkonu × frekvence), počet dní mezi dvěma daty. Tato sada drží každý takový
výpočet v repozitáři, aby šel zopakovat.

## Jak je sada postavená

- `vstup/<slug-článku>.json` — jeden soubor na článek (nový článek = nový soubor, dvě větve
  si tak nesáhnou na týž řádek). Každý výpočet má:
  - `id`, `typ` (`zmena_pct`, `nasobek`, `podil_pct`, `soucet`, `soucin`, `dny`), `mist` (desetinná místa),
  - vstupní hodnoty; u každé buď `indikator` + `rok` (hodnota se ověří proti trendu
    v `data/indicators.json`), nebo `zdroj` s přesným místem (zákon, bod, tabulka, strana),
  - `v_textu` — přesný řetězec, jak výsledek stojí v HTML článku.
- `vypocet.py` — spočítá všechny výpočty, ověří vstupy proti `data/indicators.json`
  a zapíše `vysledky.json`. Při nesouladu vstupu skončí chybou.
- `kontrola.mjs` — druhý, nezávisle napsaný přepočet v Node; porovná výsledky s `vysledky.json`
  a ověří, že řetězec `v_textu` v článku opravdu je. `--zapis` zapíše `protokol.md`.

## Definice typů

| Typ | Vzorec |
|---|---|
| `zmena_pct` | (b − a) / a × 100 |
| `nasobek` | b / a |
| `podil_pct` | cast / celek × 100 |
| `soucet` | součet všech `scitance` |
| `soucin` | součin všech `cinitele` |
| `dny` | počet kalendářních dní od `od` do `do` (datum `od` se nepočítá) |

Zaokrouhlení: matematicky (polovina nahoru) na `mist` desetinných míst; v textu desetinná čárka.

## Co se tu nepočítá

- Nic, co vyžaduje velká data nebo vážení — to patří do samostatné sady podle `../README.md`.
- Pořadí písmen v odstavcích zákona ani jiné „počítání“ textu; to je opis ze zdroje.

## Jak přepočítat

```
python3 ingest/vypocty/clanky/vypocet.py
node ingest/vypocty/clanky/kontrola.mjs --zapis
```
