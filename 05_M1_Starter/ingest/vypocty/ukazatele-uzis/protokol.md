# Protokol: celostátní ukazatele z dat ÚZIS

Zapisuje `node ingest/vypocty/ukazatele-uzis/kontrola.mjs --zapis`, needituj ručně.

**Výsledek: všechny kontroly prošly.**

| Kontrola | Výsledek | Podrobnost |
|---|---|---|
| Druhý přepočet dá stejná čísla | v pořádku | porovnáno 170 hodnot, rozdílů 0 |
| Web ukazuje přesně spočtená čísla (hodnota i celá řada) | v pořádku | rozdílů 0 |
| Medikační pochybení: poměr za každou kategorii zařízení sedí s poměrem, který uvádí ÚZIS | v pořádku | 55 řádků, největší rozdíl 0,005 |
| Porody 2024: rodiček je o trochu méně než živě narozených dětí podle ČSÚ | v pořádku | 82606 × 84311 |
| Žádný okres nemá víc vyšetřených než dětí (sluch, kyčle) | v pořádku | v pořádku |
