# Odkud jsou čísla na webu

Generuje `node scripts/audit-vypocty.mjs`, needituj ručně. Pravidla: [`ingest/vypocty/README.md`](../05_M1_Starter/ingest/vypocty/README.md).

## Soubory v `data/`

| Typ | Souborů |
|---|---|
| sada | 14 |
| skript | 50 |
| opis | 34 |
| redakcni | 39 |
| generovane | 10 |

Jen typ `sada` má zadání, otisk vstupu i druhý přepočet. U typu `skript` čísla počítá program,
ale zadání je rozeseté v kódu a dokumentaci.

## Indikátory (273)

| Původ hodnoty | Počet |
|---|---|
| živá data, počítá skript | 148 |
| zapsaná hodnota, karta odkazuje na skript | 54 |
| **karta zmiňuje výpočet, skript neuvádí** | **4** |
| hodnota opsaná ze zdroje, výpočet karta nezmiňuje | 67 |

Třetí řádek určuje hledání slov jako „spočteno“ nebo „přepočteno“ v kartě, takže může zahrnout
i případy, kde počítal vydavatel dat. Neznamená, že je číslo špatně: znamená, že ho z repozitáře
nejde jedním příkazem zopakovat.

`kontrola_hypertenze`, `osetrovaci_dny_na_uvazek_sestry`, `doplatky_leky_na_obyvatele`, `preziti_1rok_po_upv_2d_pct`

## Krajské sady (47)

**0 z 47 sad nemá vyplněný zdroj**, 0 z nich se v poznámce samo označuje
za odhad, kalibraci nebo extrapolaci.

Bez zdroje: nic

Označené jako odhad: nic
