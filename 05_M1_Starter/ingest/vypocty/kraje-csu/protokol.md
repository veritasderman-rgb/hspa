# Protokol: krajské ukazatele z ČSÚ, OECD a Eurostatu

Zapisuje `node ingest/vypocty/kraje-csu/kontrola.mjs --zapis`, needituj ručně.

**Výsledek: všechny kontroly prošly.**

| Kontrola | Výsledek | Podrobnost |
|---|---|---|
| Druhý přepočet dá stejná čísla | v pořádku | porovnáno 225 čísel, rozdílů 0 |
| Standardizovaná úmrtnost sedí s Eurostatem (8 regionů soudržnosti, 2022 a 2023) | v pořádku | 48 hodnot, největší rozdíl 0,050 %; za celé Česko 0,69 % (Eurostat započítává i Čechy zemřelé v cizině) |
| Ztracené roky života do 75 let proti Eurostatu (8 regionů a Česko, 2023) | v pořádku | rozdíl 2,3 až 4,1 % |
| Naděje dožití OECD proti vlastní zkrácené tabulce z dat ČSÚ (2024) | v pořádku | největší rozdíl 0,19 roku |
| Součet krajů = Česko: zemřelí I00–I99 2024 | v pořádku | 42611 × 42611 |
| Součet krajů = Česko: zemřelí C00–C97 2024 | v pořádku | 27219 × 27219 |
| Součet krajů = Česko: zemřelí X60–X84Y870 2024 | v pořádku | 1561 × 1561 |
| Součet krajů = Česko: zemřelí celkem 2025 | v pořádku | 113337 × 113337 |
| Součet krajů = Česko: obyvatelé 31. 12. 2025 | v pořádku | 10915839 × 10915839 |
| Součet krajů = Česko: lekari_vcetne_zubnich_uvazky | v pořádku | 50024 × 50024 |
| Součet krajů = Česko: zubni_lekari_uvazky | v pořádku | 7183 × 7183 |
| Součet krajů = Česko: hospitalizace_akutni | v pořádku | 1795875 × 1795875 |
| Obyvatelé v ročence = obyvatelé v datové sadě | v pořádku | 15 území |
| Hospitalizace stejné v tabulkách 21.103 a 27.101 | v pořádku | 15 území |
| Součet věkových skupin = celkem | v pořádku | 15 území × 3 roky × 4 příčiny |
| Disponibilní důchod = celostátní ukazatel webu | v pořádku | 399747 |
