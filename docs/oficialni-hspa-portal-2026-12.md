# Oficiální portál HSPA (nzip.cz/hspa, hspa.uzis.cz): průchod 8. 12. 2026

Zadání vydavatele 8. 12. 2026: projít oficiální český portál HSPA, aby srovnání na
`o-projektu.html` a texty série o Health at a Glance: Europe 2026 měly oporu v tom, co
portál skutečně obsahuje. Prošlo se v prohlížeči (rozcestník hspa.uzis.cz a stránky všech
ukazatelů, data grafů z atributu `data-chart-config-value`).

## Co portál je

- **Vstup:** <https://www.nzip.cz/hspa>, garant obsahu MZ ČR, garant vývoje ÚZIS ČR,
  banner „v rozvoji“. Grafy a rozcestník běží na <https://hspa.uzis.cz>, export
  <https://hspa.uzis.cz/export/csv>.
- **Rozsah:** 64 ukazatelů ze 122 v rámci OECD 2023. Na nzip.cz jsou čtyři skupiny
  označené „v přípravě“: klinická efektivita, zaměření na člověka, kontinuita péče,
  dlouhodobá péče.
- **Kdy vznikl:** podle sloupce „Vytvořeno“ v rozcestníku byly ukazatele založené mezi
  15. 6. 2026 (43 ukazatelů) a 18. 9. 2026; poslední úprava 18. 9. 2026 (61) a
  8. 12. 2026 (3).
- **Co ukazatel má:** graf časové řady, definici, metodiku, zdroj a správce dat, odkaz
  na datový zdroj. Výklad, hodnocení (dobrý/špatný) ani cílové hodnoty nemá. Sloupec
  „Def. benchmark“ v rozcestníku je u všech 64 ukazatelů prázdný.
- **Mezinárodní srovnání:** 25 z 64 ukazatelů má v grafu srovnávací řadu označenou OECD
  (hlavně ukazatele z EU-SILC, EHIS, úmrtnosti a výdajů).
- **Kraje:** 25 z 64 ukazatelů má výběr podle krajů.
- **Čerstvost:** většina řad končí rokem 2024 nebo 2025; ukazatele životního stylu
  (EHIS, EHES) rokem 2019. U deseti ukazatelů se graf plní až po výběru (kraj, věk,
  pohlaví), poslední rok jsme u nich nezjišťovali.
- **Zpráva HSPA a Rada HSPA:** na portálu ani na webu MZ nejsou.

## Seznam ukazatelů

O = v grafu srovnávací řada OECD; K = výběr podle krajů; rok = poslední rok české řady
ve výchozím zobrazení (? = graf se plní až po výběru).

| Kód | Ukazatel (zkrácený název z rozcestníku) | Zdroj | Rok | O | K |
|---|---|---|---|---|---|
| A.1.1.1 | Naděje dožití při narození | ČSÚ | ? | | |
| A.1.1.2 | Délka života ve zdraví při narození | EU-SILC | 2023 | O | |
| A.1.1.3 | Naděje dožití v 65 letech | ČSÚ | ? | | |
| A.1.1.4 | Délka života ve zdraví v 65 letech | EU-SILC | 2023 | O | |
| A.1.1.5 | Hlavní příčiny úmrtnosti | ČSÚ; LPZ | 2024 | | K |
| A.1.1.7 | Úmrtnost na nemoci krevního oběhu | ČSÚ; LPZ | 2024 | | K |
| A.1.1.8 | Úmrtnost na rakovinu | ČSÚ; LPZ | 2024 | | K |
| A.1.2.1 | Úmrtí odvratitelná prevencí | ČSÚ; LPZ | 2024 | O | |
| A.1.2.2 | Úmrtí odvratitelná lékařskou péčí | ČSÚ; LPZ | 2024 | O | |
| A.1.2.3 | Potenciálně ztracené roky života | ČSÚ; LPZ | 2024 | O | |
| A.1.3.1 | Omezení ze zdravotních důvodů | EU-SILC | 2025 | O | |
| A.1.3.2 | Subjektivní vnímání vlastního zdravotního stavu | EU-SILC | 2025 | O | |
| A.1.4.1 | Mnohočetná chronická onemocnění (50+) | SHARE | ? | O | |
| A.1.4.2 | Vývoj příčin hospitalizace na 100 000 obyvatel | NRHZS; ČSÚ | 2025 | O | K |
| A.1.4.3 | Prevalence vybraných chronických onemocnění | EHIS | 2019 | O | |
| A.1.4.4 | Prevalence diabetu u dospělé populace | NDR; ČSÚ | 2025 | O | K |
| A.1.4.5 | Osoby se zdravotním postižením | ČSÚ | 2024 | | |
| A.1.4.6 | Podíl ohrožených depresí (15+) | EHIS | 2019 | O | |
| A.1.4.7 | Omezení v každodenních aktivitách (50+) | SHARE | ? | O | |
| A.1.4.8 | Podíl populace dle komorbiditního indexu | NRHZS | 2025 | | K |
| A.1.4.9 | Pracovní neschopnost | administrativní data | 2025 | | K |
| A.2.1.2 | Kouření | EHIS | 2019 | O | |
| A.2.1.3 | Konzumace alkoholu | EHIS | 2019 | O | |
| A.2.1.4 | Odhad kardiovaskulárního rizika | EHES | 2019 | | |
| A.2.2.1 | Metabolický syndrom | EHES | 2019 | | |
| A.2.2.2 | Index tělesné hmotnosti (BMI) | EHIS | 2019 | O | |
| A.2.2.3 | Pití slazených nápojů | EHIS | 2019 | O | |
| A.2.3.1 | Fyzická aktivita související s prací | EHIS | 2019 | O | |
| A.2.3.2 | Fyzické aktivity mimo práci | EHIS | 2019 | O | |
| B.2.3.2 | Podíl císařských řezů | NRRZ | 2024 | O | K |
| B.2.3.5 | Pokrytí paliativní péčí u onkologických pacientů | NRHZS; LPZ | 2024 | | K |
| B.2.3.6 | Užívání nepředepsaných léků | EHIS | 2019 | O | |
| B.3.1.3 | Veřejné výdaje na zdravotní péči | zdravotnické účty | 2024 | O | |
| B.3.1.4 | Výdaje na zdravotnictví jako podíl na HDP | zdravotnické účty | 2024 | O | |
| C.1.1.1 | Odvratitelné hospitalizace | NRHZS | 2024 | | K |
| C.1.4.1 | Pokrytí preventivní prohlídkou (praktický lékař) | ÚZIS; ČSÚ | 2025 | | K |
| C.1.4.2 | Zubní preventivní prohlídky | NRHZS | 2024 | | K |
| C.1.4.3 | Kolorektální screening | ÚZIS; ČSÚ | ? | | K |
| C.1.4.4 | Cervikální screening | ÚZIS; ČSÚ | ? | | K |
| C.1.4.5 | Očkování proti chřipce (65+) | NRHZS; ISIN | ? | | K |
| C.1.4.6 | Povinné očkování dětí | NRHZS; ISIN | 2023 | | K |
| C.1.4.7 | Očkování proti HPV | NRHZS; ISIN | ? | | K |
| C.1.4.8 | Podíl karcinomů zachycených v raném stadiu | NOR | 2024 | | K |
| C.2.1.1 | Výdaje zdravotních pojišťoven na 1 obyvatele | zdravotnické účty | 2024 | | |
| C.3.1.1 | Neuspokojená potřeba zdravotní péče | EU-SILC | 2025 | O | |
| C.3.1.2 | Neuspokojená potřeba zubní péče | EU-SILC | 2025 | O | |
| D.1.1.1 | Počty lékařů | NRHZS; NRZP | 2024 | | |
| D.1.1.2 | Počty cizinců (migrace zdravotníků) | ČLK | 2024 | | K |
| D.1.1.3 | Lékaři na 1 000 obyvatel | NRHZS; NRZP | 2024 | | |
| D.1.1.4 | Zubaři na 1 000 obyvatel | NRHZS; NRZP | 2024 | | |
| D.1.1.5 | Sestry na 1 000 obyvatel | NRHZS; NRZP | 2024 | | |
| D.1.2.1 | Absolventi všeobecného lékařství | matrika studentů | 2023 | | |
| D.1.2.2 | Absolventi ošetřovatelství | matrika studentů | 2023 | | |
| D.1.2.3 | Sestry nad 50 let | NRHZS; NRZP | 2024 | | |
| D.1.2.4 | Lékaři nad 50 let | NRHZS; NRZP | ? | | |
| D.2.1.1 | Podíl populace vyhledávající informace o zdraví online | VŠIT (ČSÚ) | ? | | |
| D.2.2.1 | Počet CT, MR a PET vyšetření | NRHZS; ČSÚ | 2025 | | K |
| D.3.1.1 | Výdaje na zdravotní péči v Česku | zdravotnické účty | 2024 | | |
| D.3.1.2 | Výdaje na zdravotní péči na obyvatele | zdravotnické účty | 2024 | | |
| D.4.1.1 | Dlouhodobá lůžka | NRHZS | 2024 | | K |
| D.4.1.5 | Lůžka na 100 000 obyvatel | NRHZS; ČSÚ | 2024 | | K |
| D.4.1.6 | Obložnost akutních lůžek | NRHZS | 2024 | | K |
| D.4.1.7 | Obložnost JIP | NRHZS | 2024 | | K |
| D.4.1.8 | Lůžka JIP na 100 000 obyvatel | NRHZS; ČSÚ | 2024 | | K |

## Co z toho plyne pro HSPA Monitor

- Oficiální portál je datová vrstva: ukazatele, definice, správci, export. Hodnocení,
  výklad a napojení na strategie na něm nejsou. To je prostor, který HSPA Monitor
  pokrývá, a důvod, proč dává smysl dál chtít zprávu HSPA a Radu HSPA.
- Kde se hodnota HSPA Monitoru liší od oficiální (jiný zdroj, jiná definice, např.
  lékaři na 1 000 obyvatel: oficiálně z NRHZS a NRZP, u nás OECD Health Statistics),
  platí oficiální definice; rozdíly stojí za samostatnou kontrolu a mapování kódů
  oficiálních ukazatelů na `data/indicators.json` (návrh na další práci).
