# Protokol kontroly

Generuje `node ingest/vypocty/ukazatele-opsane/kontrola.mjs --zapis`.

| Kontrola | Výsledek | Detail |
|---|---|---|
| Každé číslo výrazu stojí v citátu ze zdroje | v pořádku | 196 opisů, mimo citát 0 |
| Druhý přepočet dá stejná čísla | v pořádku | porovnáno 196 hodnot, rozdílů 0 |
| Web ukazuje opsané řady | v pořádku | rozdílů 0 |
| Citáty byly nalezeny skriptem v každém textovém zdroji | v pořádku | 48 zdrojů skriptem, 4 čtením obrázku, 5 v prohlížeči |
| Zdroje ověřené očima mají datum ověření | v pořádku | irozhlas 2026-12-26, jrc-krev 2026-11-12, hiv 2026-12-28, szu-hai 2026-11-02, nukib2020 2026-12-28, chp2025 2026-12-28, czechsex 2026-12-28, pm25 2026-11-12, esac2024 2026-12-28 |
| Neověřené ukazatele jsou vypsané a nejsou v datech | v pořádku | incidence_prsu, spokojenost_pece |
