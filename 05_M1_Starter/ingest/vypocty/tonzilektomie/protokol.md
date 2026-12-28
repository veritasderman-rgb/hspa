# Protokol kontroly

Generuje `node ingest/vypocty/tonzilektomie/kontrola.mjs --zapis`.

| Kontrola | Výsledek | Detail |
|---|---|---|
| Druhý přepočet průměru OECD a EU 2024 dá stejná čísla | v pořádku | OECD 117.8 (33 zemí) × 117.8; EU 119.9 (26 zemí) × 119.9 |
| Pořadí Česka se shoduje | v pořádku | OECD 27., EU 23. |
| Změny české řady se shodují | v pořádku | {"2015_2024":-2.5,"2019_2024":13.7,"2021_2024":114.3} |
| Česká řada odpovídá vstupu OECD | v pořádku | 15 let, rozdílů 0 |
| Eurostat 2010–2020 má pro Česko stejné hodnoty jako OECD (sazba ±0,06, počet ±0,1 %) | v pořádku | shoda ve všech letech; 2020 Eurostat 3 846, OECD 3 848 výkonů |
| Počet a sazba 2024 odpovídají počtu obyvatel Česka (10,8 až 11,0 milionu) | v pořádku | 10902121 obyvatel |
| Česko 2024: formy péče dávají dohromady 100 %, jednodenní 0 % | v pořádku | 100 % |
| Web ukazuje spočtené hodnoty (indicators.json: hodnota, trend 2015–2024, benchmark) | v pořádku | 61.3, OECD 117.8, EU 119.9 |

Všechny tvrdé kontroly prošly.
