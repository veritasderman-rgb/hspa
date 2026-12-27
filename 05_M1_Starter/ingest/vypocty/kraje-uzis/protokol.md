# Protokol: krajské ukazatele z dat ÚZIS

Zapisuje `node ingest/vypocty/kraje-uzis/kontrola.mjs --zapis`, needituj ručně.

**Výsledek: všechny kontroly prošly.**

| Kontrola | Výsledek | Podrobnost |
|---|---|---|
| Druhý přepočet dá stejná čísla | v pořádku | porovnáno 210 čísel, rozdílů 0 |
| Česko = celostátní ukazatel screening_mamograficky (2025) | v pořádku | 62.4 × 62.4 |
| Česko = celostátní ukazatel screening_kolorektalni (2025) | v pořádku | 36.1 × 36.1 |
| Česko = celostátní ukazatel prohlidka_prakticky_lekar (2025) | v pořádku | 57.5 × 57.5 |
| Česko = celostátní ukazatel zachyt_demence_65_80 (2025) | v pořádku | 20.9 × 20.9 |
| Česko = celostátní ukazatel zachyt_pas_18_mesicu (2025) | v pořádku | 80.3 × 80.3 |
| Česko = celostátní ukazatel vakcinace_mmr_deti (2023) | v pořádku | 84.6 × 84.6 |
| Česko = celostátní ukazatel cholesterol_prumer_dospeli (2025) | v pořádku | 4.92 × 4.92 |
| Česko = celostátní ukazatel dojezd_zzs (2024) | v pořádku | 95.5 × 95.45 |
| Očkování: náš podíl = podíl uvedený v tabulce ÚZIS | v pořádku | 120 hodnot, největší rozdíl 0,0000 bodu |
| Diabetes: naše míra proti míře uvedené ÚZIS | v pořádku | největší rozdíl 0,04 bodu (ÚZIS dělí jiným stavem obyvatel) |
| Sestry: naše míra proti míře uvedené ÚZIS | v pořádku | největší rozdíl 0,00 % |
| Součet krajů = Česko: úvazky sester 2023 | v pořádku | 83967 × 83967 |
| Součet krajů = Česko: léčení diabetici 2025 (rozdíl = lidé s neuvedeným krajem) | v pořádku | 903264 × 905760 |
| Součet krajů = Česko: děti v kohortě MMR 2023 | v pořádku | 91455 × 91455 |
| Cholesterol: každá obec s rozšířenou působností jednou, součet a průměr = řádek za Česko v tabulce ÚZIS | v pořádku | 206 ORP, 3439714 × 3439714 lidí, 4,9221 × 4,9221 |
| Záchranka: rok 2025 má ve Zlínském kraji chybné hlášení, proto mapa ukazuje rok 2024 | v pořádku | Zlínský kraj 2025 5,2 %, 2024 95,1 %; Česko 2025 90,23 %, bez Zlínského kraje 94,9 % |
| Odvratitelné hospitalizace proti OECD (592 za rok 2023), jiná standardní populace | v pořádku | naše 716, o 21 % víc |
| Návštěvy lékaře proti OECD (9,0 za rok 2024) | v pořádku | naše 9,2 |
