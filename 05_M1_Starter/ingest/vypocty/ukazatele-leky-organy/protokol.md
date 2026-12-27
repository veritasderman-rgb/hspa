# Protokol kontroly

Generuje `node ingest/vypocty/ukazatele-leky-organy/kontrola.mjs --zapis`.

| Kontrola | Výsledek | Detail |
|---|---|---|
| Druhý přepočet dá stejná čísla | v pořádku | porovnáno 91 hodnot, rozdílů 0 |
| Web ukazuje spočtené řady | v pořádku | rozdílů 0 |
| Vratky mají ve zdroji vždy záporné znaménko (odečíst je podruhé by je přičetlo) | v pořádku | 5410 řádků vratek |
| Balení bez známé denní dávky je pod 0,5 % | v pořádku | 0.09 % |
| Léky se od hodnot OECD za Česko liší nejvýš o 2 % | v pořádku | 1.8 · 0.8 · -0.1 · -1.8 · 0.4 |
| Tabulka KST: součty dárců, ledvin a všech orgánů sedí | v pořádku | 20 let, nesedí žádný; v roce 2014 má KST v celkovém součtu dárců o jednoho méně, ukazatele z toho řádku nečerpají |
| Tuberkulóza: celá procenta souhlasí s údajem WHO | v pořádku | nesedí žádný rok |
| Recepty: všech 12 měsíců předpisu i výdeje každý rok | v pořádku | 96 souborů |
| Složení skupiny A10 vychází ze stejného objemu | v pořádku | 5 let |
