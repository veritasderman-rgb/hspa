# Odkud jsou čísla na webu

Generuje `node scripts/audit-vypocty.mjs`, needituj ručně. Pravidla: [`ingest/vypocty/README.md`](../05_M1_Starter/ingest/vypocty/README.md).

## Soubory v `data/`

| Typ | Souborů |
|---|---|
| sada | 2 |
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
| zapsaná hodnota, karta odkazuje na skript | 11 |
| **karta zmiňuje výpočet, skript neuvádí** | **47** |
| hodnota opsaná ze zdroje, výpočet karta nezmiňuje | 67 |

Třetí řádek určuje hledání slov jako „spočteno“ nebo „přepočteno“ v kartě, takže může zahrnout
i případy, kde počítal vydavatel dat. Neznamená, že je číslo špatně: znamená, že ho z repozitáře
nejde jedním příkazem zopakovat.

`amputace_dk_diabetici`, `asistovana_reprodukce_cykly_mil`, `cdz_pacienti_osetreni`, `cekaci_doba_toks_kolonoskopie`, `centralizace_velmi_predcasnych_porodu`, `demence_prevalence_lecena`, `epiziotomie_pct`, `hospitalizace_pokus_o_sebevrazdu`, `incidence_kolorektalni`, `kapavka_incidence`, `konopi_lecebne_vydej`, `kontrola_hypertenze`, `lpod_share_critical`, `medikacni_pochybeni_hlasena`, `nadmerna_umrtnost_schizofrenie`, `nahrada_kolenniho_kloubu_100k`, `nahrada_kycelniho_kloubu_100k`, `nefrologicka_pece_pred_dialyzou`, `neuspokojene_zadosti_pobytove_pece_seniori`, `nevydana_baleni_leku_pct`, `nevyuzite_osetrovaci_dny_ip`, `osetrovaci_dny_na_uvazek_sestry`, `pacienti_domaci_pece_per_1000`, `pecovatelska_sluzba_klienti_per_1000_65plus`, `pedopsychiatri_per_100k_deti`, `pet_skenery_per_milion`, `doplatky_leky_na_obyvatele`, `podil_peritonealni_dialyzy`, `poraneni_hraze_3_4_stupen`, `porodni_asistentka_navstevy_porody`, `pouzivani_antidepresiv`, `preziti_1rok_po_upv_2d_pct`, `psychiatri_per_100k`, `screening_kycli_troji_sito`, `screening_sluchu_5let`, `screening_sluchu_novorozenci`, `spotreba_antidiabetik`, `spotreba_opioidu`, `tbc_uspesnost_lecby`, `transplantace_per_milion`, `umrti_doma_nebo_hospici_pct`, `umrtnost_predavkovani_drogy`, `vakcinace_chripka_65`, `zachyt_demence_65_80`, `zachyt_pas_18_mesicu`, `zemreli_darci_organu_pmp`, `zijici_darci_ledvin_pmp`

## Krajské sady (56)

**40 z 56 sad nemá vyplněný zdroj**, 8 z nich se v poznámce samo označuje
za odhad, kalibraci nebo extrapolaci.

Bez zdroje: `nadeje_doziti_men`, `nadeje_doziti_zeny`, `lekari_per_1000`, `mortalita_kvn_kraje`, `obezita_kraje`, `kojenecka_umrtnost_kraje`, `kuractvi_denni_kraje`, `screening_mamografie_kraje`, `vakcinace_mmr_deti_kraje`, `sebevrazdy_per_100k_kraje`, `mortalita_preventabilni_kraje`, `sestry_per_1000_kraje`, `stomatologove_per_1000_kraje`, `prevalence_diabetu_kraje`, `mortalita_onkologicka_kraje`, `pyll_potencialne_ztracene_roky_kraje`, `vakcinace_chripka_65_kraje`, `hospitalizace_acsc_kraje`, `dojezd_zzs_kraje`, `screening_kolorektalni_kraje`, `hospitalizace_na_100k_kraje`, `ambulantni_kontakty_kraje`, `psychiatri_per_100k_kraje`, `alkohol_spotreba_kraje`, `incidence_kolorektalni_kraje`, `prohlidka_prakticky_lekar_kraje`, `vydaje_prevence_pct_kraje`, `pm25_expozice`, `screening_kolorektalni_ucast_2r`, `pracovnici_ltc_per_100_65plus`, `spotreba_opioidu_kraje`, `polypragmazie_65plus_kraje`, `incidence_prsu`, `mortalita_kojenecka`, `darci_organu_per_milion_kraje`, `prijem_disponibilni_kraje`, `ohrozeni_chudobou_kraje`, `cholesterol_prumer_kraje`, `zachyt_pas_18_mesicu_kraje`, `zachyt_demence_65_80_kraje`

Označené jako odhad: `stomatologove_per_1000_kraje`, `alkohol_spotreba_kraje`, `pracovnici_ltc_per_100_65plus`, `spotreba_opioidu_kraje`, `polypragmazie_65plus_kraje`, `incidence_prsu`, `mortalita_kojenecka`, `ohrozeni_chudobou_kraje`
