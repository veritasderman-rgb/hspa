# Ochrana veřejného zdraví — zdroje dat a další kroky

Stav k 10. 12. 2026. Kód: `05_M1_Starter/ingest/fetchers/ochrana_zdravi.js` (stažení),
`05_M1_Starter/ingest/build_ochrana_zdravi.js` (výpočet), stránka `ochrana-zdravi.html`.
Spuštění: `npm run data:ochrana-zdravi` (~30 s, bez klíčů).

## Napojené zdroje

| Zdroj | Endpoint | Obsah | Obnova u zdroje |
|---|---|---|---|
| Geoportál MZd, koupací vody | `https://geoportal.mzcr.cz/server/rest/services/VerejneAplikace/KoupaciVody_View/MapServer` vrstva 0 (lokality), tabulka 1 (hodnocení) | 311 lokalit, historie hodnocení od 2004 | v sezóně týdně |
| Geoportál MZd, ARI a ILI | `…/VerejneAplikace/ARI_View/MapServer` a `ILI_View`, vrstva 1 kraje, 2 ČR | týdenní nemocnost na 100 tis., 5 věkových skupin, od sezóny 2001/02 | týdně |
| Geoportál MZd, hlukové mapy | `…/SHM2022/Obce_Pocty_zasazenych_osob_zarizeni/MapServer` (Ln: 10, 16, 17; Ldvn: 1, 7, 8) | osoby, byty, školská a zdravotnická zařízení v pásmech hluku po obcích | kolo SHM 2022 (další 2027) |
| ÚZIS ISIN | `https://datanzis.uzis.gov.cz/data/NR-27-ISIN/NR-27-01/Otevrena-data-NR-27-01-infekcni-nemoci.csv` | hlášené infekce po měsících, krajích, MKN-10 (3 znaky), věku, pohlaví, od 2018 | ročně (uzavřený rok) |
| NZIP KAPR | detail `https://www.nzip.cz/data/2666-kategorizace-praci-datovy-souhrn` (XLSX se dohledá) | osoby v rizikových kategoriích 2019→, faktory, odvětví | ročně |
| NZIP NRNP | detail `https://www.nzip.cz/data/2110-nemoci-povolani-datovy-souhrn` | nemoci z povolání 1994→, na 100 tis. pojištěnců, kraje, kapitoly | ročně |
| ČSÚ | `https://data.csu.gov.cz/opendata/sady/ZPR10/distribuce/csv`, `ZPR14` | vodovody, kanalizace, ČOV, střední stav obyvatel | ročně |

Geoportál MZd má i vrstvu `LetniTabory_View` (tábory s výsledkem poslední kontroly KHS,
turnusy s počtem dětí). Mimo sezónu je vrstva táborů prázdná, proto zatím není indikátorem.

## Ověření proti nezávislým číslům

- Zákazy koupání v sezóně 2026: výpočet 12 lokalit, tisková zpráva MZd „Hygienici vydali 12 zákazů koupání“.
- Klíšťová encefalitida 2021–2024: ISIN 5,69 / 6,60 / 4,74 / 6,27 na 100 tis., dosavadní karta 5,7 / 6,6 / 4,7 / 6,2.
- Neinfekční nemoci z povolání 2025: NZIP 14,51 na 100 tis., zpráva SZÚ (karta) 14,4.

## Data, která chybí (návrhy žádostí podle zák. č. 106/1999 Sb.)

Seznam s popisem je v `build_ochrana_zdravi.js` (konstanta `CHYBI`) a na stránce v sekci
„Co stát má, ale nezveřejňuje“: IS PiVo po zásobovaných oblastech (MZd), výkazy H (MZ) 2-01
po KHS (MZd), historie kontrol táborů, nálezy legionel z dozoru KHS, krajský rozpad KAPR (ÚZIS).

## Další kroky

1. Týdenní workflow pro ARI/ILI a koupací vody v sezóně (dnes jen čtvrtletní `ingest`) — změna workflow = třída C.
2. Benchmarky EU (ECDC Surveillance Atlas pro hepatitidu A, salmonelózu, kampylobakteriózu, klíšťovou encefalitidu) přes existující `ecdc_atlas.js`.
3. Okresní rozpad: ISIN otevřená data okresy nemají; hlukové mapy a koupací vody je mají.
