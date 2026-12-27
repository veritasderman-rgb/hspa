# Odkud jsou čísla na webu

Generuje `node scripts/audit-vypocty.mjs`, needituj ručně. Pravidla: [`ingest/vypocty/README.md`](../05_M1_Starter/ingest/vypocty/README.md).

## Soubory v `data/`

| Typ | Souborů |
|---|---|
| sada | 10 |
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
| zapsaná hodnota, karta odkazuje na skript | 27 |
| **karta zmiňuje výpočet, skript neuvádí** | **31** |
| hodnota opsaná ze zdroje, výpočet karta nezmiňuje | 67 |

Třetí řádek určuje hledání slov jako „spočteno“ nebo „přepočteno“ v kartě, takže může zahrnout
i případy, kde počítal vydavatel dat. Neznamená, že je číslo špatně: znamená, že ho z repozitáře
nejde jedním příkazem zopakovat.

`amputace_dk_diabetici`, `asistovana_reprodukce_cykly_mil`, `centralizace_velmi_predcasnych_porodu`, `konopi_lecebne_vydej`, `kontrola_hypertenze`, `lpod_share_critical`, `nadmerna_umrtnost_schizofrenie`, `nahrada_kolenniho_kloubu_100k`, `nahrada_kycelniho_kloubu_100k`, `neuspokojene_zadosti_pobytove_pece_seniori`, `nevydana_baleni_leku_pct`, `nevyuzite_osetrovaci_dny_ip`, `osetrovaci_dny_na_uvazek_sestry`, `pacienti_domaci_pece_per_1000`, `pecovatelska_sluzba_klienti_per_1000_65plus`, `pedopsychiatri_per_100k_deti`, `pet_skenery_per_milion`, `doplatky_leky_na_obyvatele`, `podil_peritonealni_dialyzy`, `porodni_asistentka_navstevy_porody`, `pouzivani_antidepresiv`, `preziti_1rok_po_upv_2d_pct`, `psychiatri_per_100k`, `spotreba_antidiabetik`, `spotreba_opioidu`, `tbc_uspesnost_lecby`, `transplantace_per_milion`, `umrti_doma_nebo_hospici_pct`, `umrtnost_predavkovani_drogy`, `zemreli_darci_organu_pmp`, `zijici_darci_ledvin_pmp`

## Krajské sady (47)

**0 z 47 sad nemá vyplněný zdroj**, 0 z nich se v poznámce samo označuje
za odhad, kalibraci nebo extrapolaci.

Bez zdroje: nic

Označené jako odhad: nic
