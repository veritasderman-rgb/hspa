# Zadání: kolik nemocných s rakovinou slinivky a plic se dostane na sál

**Otázka.** Jakému podílu všech dospělých s diagnózou byl nádor při primární léčbě odstraněn?
Jak se podíl liší podle roku, stadia, věku a kraje bydliště?

| Pojem | Definice |
|---|---|
| Jmenovatel | všechny řádky otevřené sady ÚZIS (jeden řádek = jeden nádor člověka od 18 let), C25 nebo C34, včetně neznámého stadia |
| Rok | rok diagnózy |
| Čitatel, slinivka | v primární léčbě je kód 51321, 51323 nebo 51327 |
| Čitatel, plíce | kód 57247, 57249, 57251, 90870 nebo 90842, nebo první či poslední hospitalizace primární léčby v DRG bázi 04-I02 či 04-I03 (resekce plic) |
| Kraj | bydliště v době diagnózy, ne místo operace |
| Kraje mezi sebou | jen stadia I–III, 2021–2024; vedle hrubého podílu i nepřímá standardizace na věk (10 let) a stadium |
| Mezioborový tým | příznak `je_mdt`: konzilium vykázané pojišťovně čtvrt roku před diagnózou až rok po ní |
| Bez léčby | bez resekce, ozařování, chemoterapie i cílené léčby v primární léčbě |
| Bez závažné přidružené nemoci | žádný z devíti příznaků (infarkt, srdeční selhání, cévy, mozková příhoda, demence, chronická plicní nemoc, cukrovka s komplikacemi, ledviny, vážná nemoc jater) |
| Úmrtí do 90 dnů | od poslední zapsané resekce, diagnózy 2021–2023; jen resekce s kódem výkonu, protože u případů dohledaných podle DRG datum operace chybí (plíce: 2 630 z 2 919) |
| Intervaly | Wilson 95 % u podílů, Byar 95 % u standardizovaných hodnot |
| Malé skupiny | pod 10 nemocných se nezveřejňuje |

## Pasti

1. Příznak `je_pl_oper` není operace nádoru. Zahrnuje stenty, drenáže i endoskopii, vyšlo by přes 60 %.
2. Kódy výkonů jsou text, ne číslo.
3. U plic ve výčtu sady chybí kód 57269 (robotická resekce). Kdo počítá jen podle kódů, uvidí
   v roce 2024 falešný propad na 12,3 %. Proto se přidává DRG báze.
4. Kód 51329 (lokální excize slinivky) zahrnuje i výkony pro zánět, nepočítá se. S ním by rok 2024
   vyšel 18,2 %.
5. Registr veřejně (SVOD) udává o 1 až 6 % méně případů než tato sada.

## Co z dat neplyne

Že centralizace něco způsobila (operace slinivky se soustředily až 1. 9. 2026, data končí rokem 2024).
Že neoperovaný člověk operován být měl. Že konkrétní nemocnice pracuje špatně: sada nemocnice neuvádí.
