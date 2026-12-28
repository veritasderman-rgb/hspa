# Protokol: citace v datech pojišťoven

Generuje `python3 ingest/vypocty/citace/over.py --zapis`, naposledy 2026-12-28.

| Soubor | Citací | Ověřeno | Shrnutí vlastními slovy | Nenalezeno | Nedostupné nebo sken |
|---|---|---|---|---|---|
| pojistovny-smluvni-programy.json | 28 | 26 | 2 | 0 | 0 |
| pojistovny-dostupnost.json | 7 | 5 | 0 | 2 | 0 |
| pojistovny-instituce.json | 65 | 37 | 27 | 0 | 1 |
| pojistovny-fond-pravidla.json | 57 | 57 | 0 | 0 | 0 |

## K ruční kontrole

- pojistovny-dostupnost `pojistovny[111].lhuty_307`: nenalezeno Maximální dojezdovou dobu 35 minut nesplňuje: 0,03 % území, 0,00 % obyvatelstva (https://media.vzpstatic.cz/media/Default/dostupnost-zdravotni-pece/da-1-01.png)
- pojistovny-dostupnost `pojistovny[205].sit_nedostatkove`: nenalezeno Oblasti se sníženou dostupností zdravotní péče v odbornosti klinická stomatologie v roce 2026 (https://cpzp.cz/informace-k-registracim-pojistencu-cpzp-u-poskytovatelu-zdravotnich-sluzeb-v-odbornostech-primarni-pece)
- pojistovny-instituce `pojistovny[213].provozni_limit_pct.zdroj`: sken bez textu  (https://www.rbp213.cz/systemfiles/file/RBP-Vyrocni-zprava-2024.pdf)
