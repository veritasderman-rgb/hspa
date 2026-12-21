// Konzistence source.origin (kontrakt) ↔ verification_status (metodická karta).
//
// source.origin žije záměrně jen v data/indicators.json (viz docs/data-model.md
// §2 „source.origin — proč je jen v kontraktu, ne v kartě"). verification_status
// žije v metodické kartě indicators/{id}.json a je editorial tvrzení redakce.
//
// Očekávaný vztah: karta s verification_status: "verified" by měla mít
// odpovídající záznam v kontraktu se source.origin === "live" — „ověřili jsme
// zdroj" dává smysl jen pro hodnotu, která z něj skutečně živě přišla.
//
// Tento test NEHLÍDÁ nulovou toleranci — na datech k 2026-07 existuje pár
// indikátorů, kde karta je verified, ale poslední ingest běh spadl na seed
// (fetcher ještě nedotažený / zdroj byl dole). Ty jsou v KNOWN_SEED_VERIFIED_EXCEPTIONS
// níže. Test selže jen na NOVÝCH nekonzistencích — tj. na indikátorech mimo
// tento seznam. Jakmile se pro výjimku doplní live fetcher, odeber ji ze
// seznamu (test to sám nezjistí ani neupozorní).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMethodCards } from '../ingest/transform.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Snapshot známých výjimek ke dni 2026-07-06 — karta tvrdí verified, kontrakt
// má origin: seed. Nepřidávej sem nové indikátory jen proto, aby test prošel;
// smysl seznamu je zachytit stav v okamžiku zavedení testu, ne skrývat nové
// regrese. Nové nekonzistence (mimo tento seznam) MUSÍ test shodit.
// F5 2026-07-10: všech 7 níže je stále origin:seed s verified kartou. „Zlivnění"
// vyžaduje běh reálné ingest pipeline (fetcher + síť + cache + transform), který
// se v sandboxu spouštět NESMÍ (traps.md — degraduje živá data). Odblokuje je
// noční ingest / dávka F4, ne editace v PR. Seznam proto zůstává; test hlídá, že
// neobsahuje mrtvé (už-ne-verified) položky.
// 2026-07-12: vydaje_prevence_pct přechodně origin:seed. Karta je verified
// (OECD SHA HC6, hodnota 2,736 % / 2023 beze změny), ale refresh cyklu
// 2026-07-12 (run refresh.yml #76) živý OECD SHA fetch nedotáhl → transform
// ponechal hodnotu, ale origin spadl na seed. Klasický verified-but-flaky-live
// stav jako ostatní položky seznamu; odblokuje ho příští úspěšný live fetch.
// 2026-07-17: nesplnena_potreba_zubni_pece přechodně origin:seed. Karta je
// verified (EU-SILC, hodnota 1,0 % / 2025 beze změny), ale refresh cyklu
// 2026-07-17 živý fetch nedotáhl → transform ponechal hodnotu, origin spadl
// na seed. Stejný verified-but-flaky-live stav jako ostatní položky.
const KNOWN_SEED_VERIFIED_EXCEPTIONS = new Set([
  // Odebráno po zživení (Vlna A): absolventi_lekarstvi_per_100k (A8),
  // konzumace_ovoce_zeleniny (A5), nesplnena_potreba_zubni_pece (A4) — teď
  // origin:live, takže regrese na seed MÁ padnout, ne být tolerována.
  'cholesterol_prumer_dospeli',
  // luzka_dlouhodobe_pece_65plus: hodnota 35,3 křížově ověřena 2 zdroji (OECD
  // DF_HEALTH_LTCR_BED 2020=35,3 + Eurostat součet jednoletých věků 65+ = 35,27),
  // ale zdroj (Eurostat hlth_rs_bdsns) končí 2020 → žádný živý feed, origin:seed.
  'luzka_dlouhodobe_pece_65plus',
  'plodnost_mladistvych_15_19',
  'prezit_karcinom_plic_5let',
  'vydaje_prevence_pct',
  // ÚZIS NRH (Národní registr hospitalizovaných) — hodnoty ověřeny proti
  // publikacím ÚZIS a udržovány manuálním extraktem (ingest/mapping/
  // uzis_indicator_extracts.json); automatický fetcher zatím není (typ
  // uzis_nrh bez endpointu), takže kontrakt nese origin: seed. Odeber, jakmile
  // vznikne živý NRH fetcher.
  'hospitalizace_na_100k',
  'mortalita_inhosp_ami',
  'mortalita_inhosp_cmp',
  // KST (Koordinační středisko transplantací) — zemřelí i žijící dárci orgánů.
  // KST publikuje jen roční PDF („Dárci orgánů dle TC"), automatický fetcher
  // proto neexistuje a hodnoty se udržují ručním extraktem. Obě karty byly
  // 2026-08-20 ověřeny §4 protokolem přímo proti těmto PDF (a u zemřelých dárců
  // proti tiskovým zprávám KST), takže verified je oprávněné, ale kontrakt nese
  // origin: seed. Odeber, jakmile vznikne živý KST feed.
  'zemreli_darci_organu_pmp',
  // SÚKL DIS-13 (dodávky distribuovaných humánních LP) — hodnoty primárně
  // ověřeny 2026-07-23 (Vlna A: „ŽIVĚ+OVĚŘENO" ze SÚKL opendata DIS-13,
  // výpočet DDD/1000/den, komunitní sektor), ale automatický DIS-13 fetcher
  // zatím není zapojen → kontrakt nese origin: seed. Odeber, jakmile vznikne
  // živý SÚKL DIS-13 feed.
  'pouzivani_antidepresiv',
  'spotreba_opioidu',
  // 2026-07-28: pět OECD indikátorů přechodně origin:seed. Refresh cyklu
  // 2026-07-27 (commit b2a9282) živý OECD fetch nedotáhl → transform ponechal
  // hodnoty (karty verified beze změny), origin spadl na seed. Stejný
  // verified-but-flaky-live stav jako precedens 2026-07-17; odblokuje je
  // příští úspěšný live fetch — pak odeber.
  'jednodenni_chirurgie_katarakta',
  'luzka_jip_per_100k',
  'postele_akutni_per_1000',
  'prezit_karcinom_prsu_5let',
  'prezit_rakoviny_5let',
  // 2026-07-29: unmet_need_medical přechodně origin:seed. Karta je verified
  // (Eurostat EU-SILC, hodnota 0,3 % / 2025 beze změny), ale refresh cyklu
  // 2026-07-28 (commit 70b2282) živý Eurostat fetch nedotáhl → transform
  // ponechal hodnotu, origin spadl na seed. Stejný verified-but-flaky-live
  // stav jako precedens 2026-07-17 (nesplnena_potreba_zubni_pece); odblokuje
  // ho příští úspěšný live fetch — pak odeber.
  'unmet_need_medical',
  // 2026-08-20: dva indikátory ověřené RUČNĚ proti primárnímu PDF zdroje
  // (protokol §4 kompletní v metodické kartě), ale bez automatického fetcheru,
  // takže kontrakt nese origin: seed — stejný případ jako ÚZIS NRH extrakty výše.
  // nemoci_z_povolani_neinfekcni: SZÚ „Nemoci z povolání v ČR v roce 2025“,
  //   tab. 2.1.1 a 2.1.2 (součet kapitol I+II+III+IV+VI); hodnota 14,4 / 2025.
  // zijici_darci_ledvin_pmp: KST „Transplantační aktivita v ČR 2006–2025“
  //   (řádek ověřen kontrolním součtem celkem = kadaverózní + žijící) dělený
  //   populací z Eurostat demo_pjan; hodnota 3,6 / 2025.
  // Odeber, jakmile pro ně vznikne živý feed.
  'nemoci_z_povolani_neinfekcni',
  'zijici_darci_ledvin_pmp',
  // 2026-11-12: velké ověření všech dosud neověřených indikátorů (PLAN-VERIFIKACE-
  // INDIKATORU.md §2). Každá hodnota níže byla RUČNĚ ověřena proti primárnímu zdroji
  // protokolem §4 (nález, URL a doslovná citace jsou v kartě v data_source.verification),
  // automatický fetcher ale nemají, takže kontrakt nese origin: seed. Stejný případ
  // jako precedens 2026-08-20.
  // (a) zdroj má strojové rozhraní (Eurostat, OECD SDMX, ECDC Atlas, ÚZIS/SÚKL CSV, ČSÚ,
  //     WHO) — odeber, jakmile se indikátor napojí na fetcher:
  'amputace_dk_diabetici',
  'centralizace_velmi_predcasnych_porodu',
  'demence_prevalence_lecena',
  'deti_ambulantni_psychiatrie',
  'docasna_pracovni_neschopnost_pct',
  'epiziotomie_pct',
  'farmaceuti_per_100k',
  'fyzioterapeuti_per_100k',
  'hospitalizace_deti_psychiatrie_akutni',
  'hospitalizace_pokus_o_sebevrazdu',
  'incidence_kolorektalni',
  'kapavka_incidence',
  'klistova_encefalitida',
  'kojeni_pri_propusteni',
  'laparoskopicka_apendektomie_podil',
  'ldl_cholesterol_dospeli',
  'legioneloza_incidence',
  'lekari_vzdelani_v_zahranici',
  'medikacni_pochybeni_hlasena',
  'mortalita_chopn',
  'mortalita_pneumonie',
  'mri_vysetreni_per_1000',
  'nadmerna_umrtnost_schizofrenie',
  'nahrada_kolenniho_kloubu_100k',
  // nahrada_kycelniho_kloubu_100k: hodnota ověřena přímo z OECD SDMX DF_SURG_PROC
  // (21. 12. 2026); trend jen 2022–2024 kvůli zlomům, proto zatím bez mapping
  // pro oecd_sdmx2 (živý ingest by vrátil celou nesrovnatelnou řadu), origin:seed.
  'nahrada_kycelniho_kloubu_100k',
  'nevydana_baleni_leku_pct',
  'nevyuzite_osetrovaci_dny_ip',
  'omezeni_zdravim_prijmovy_gap',
  'pacienti_domaci_pece_per_1000',
  'pacienti_osetreni_zzs',
  'pci_koronarni_intervence_100k',
  'porodni_asistentky_per_100k',
  'predcasna_umrti_pm25',
  'prevalence_diabetu',
  'prijem_disponibilni',
  'rehospitalizace_schizofrenie_30d',
  'spotreba_hypolipidemik',
  'syfilis_incidence',
  'tbc_uspesnost_lecby',
  'zdravotni_info_online',
  // (b) zdroj je jen PDF / ročenka / tisková zpráva — živý feed nevznikne, dokud ho
  //     vydavatel dat nezveřejní strojově:
  'alkohol_adolescenti',
  'asistovana_reprodukce_cykly_mil',
  'darcovstvi_krve_plazma_per_1000',
  'ecigarety_adolescenti',
  'hazardni_hrani_adolescenti',
  'invalidni_duchody_dusevni',
  'katastroficke_vydaje_zdravi',
  'kazivost_chrupu_12let',
  'konopi_adolescenti',
  'koureni_v_tehotenstvi',
  'kyberneticke_incidenty_zdravotnictvi',
  'online_seznameni_pary',
  'pertuse_incidence',
  'pm25_expozice',
  'podfinancovani_oblastni_interna_cm',
  'podil_access_antibiotik',
  'podil_peritonealni_dialyzy',
  'predcasne_porody_pct',
  'prevalence_koureni_adolescenti',
  'preziti_1rok_po_upv_2d_pct',
  'problematicke_socialni_site_adolescenti',
  'screening_prostata',
  'sex_dysfunkce_muzi',
  'sex_dysfunkce_zeny',
  'sex_nasili_zeny',
  'sex_unmet_need_pece',
  'spotreba_antibiotik_veterina',
  'substitucni_lecba_pokryti',
  'transplantace_per_milion',
  'vakcinace_chripka_diabetes',
  'vakcinace_mmr_deti',
  'zdravotni_gramotnost_omezena',
  // 2026-11-12: tři indikátory z prezentací ředitele ÚZIS prof. L. Duška. Hodnota ověřena
  // proti veřejnému dokumentu se stejným údajem (odkaz v kartě v data_source.verification);
  // strojový zdroj neexistuje, kontrakt nese origin: seed.
  'osetrovaci_dny_na_uvazek_sestry',
  'podil_senioru_na_internich_hospitalizacich',
  'pldd_podil_65plus',
  // 2026-11-12 (dokončení): hodnoty ručně ověřené proti primárnímu zdroji, který nemá
  // napojený fetcher (nález v kartě v data_source.verification).
  'centra_dusevniho_zdravi_per_100k',
  'dojezd_zzs',
  'hospicova_pece_luzka',
  'mobilni_paliativni_tymy_per_milion',
  'pedopsychiatri_per_100k_deti',
  'poraneni_hraze_3_4_stupen',
  'screening_plicni',
  'umrtnost_predavkovani_drogy',
  'umrti_doma_nebo_hospici_pct',
  'lpod_share_critical',
  'multimorbidita_65plus',
  'nadeje_doziti_vzdelani_gap_muzi',
  // 2026-11-12: indikátory vyměněné za doložitelný příbuzný ukazatel (původní hodnotu
  // nešlo doložit); nová hodnota ručně ověřena proti primárnímu zdroji, fetcher zatím není.
  'benzodiazepiny_seniori_65plus',
  'bezpecnost_padu_nemocnice',
  'cekaci_doby_specialist',
  'dekubity_hospitalizace',
  'ehealth_adoption',
  'kontrola_hypertenze',
  'preziti_ohca_30d',
  'readmise_30d_ami',
  'spokojenost_informovani',
  'trombolyza_ischemicka_cmp',
  'vydaje_dusevni_zdravi_pct',
]);

test('verification_status: verified v kartě ⇒ source.origin: live v kontraktu (kromě známých výjimek)', () => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'indicators.json'), 'utf8'));
  const byId = new Map(data.indicators.map(i => [i.id, i]));
  const cards = loadMethodCards();

  const newInconsistencies = [];
  for (const card of cards) {
    if (card.verification_status !== 'verified') continue;
    const rec = byId.get(card.id);
    const origin = rec?.source?.origin;
    if (origin === 'live') continue;
    if (KNOWN_SEED_VERIFIED_EXCEPTIONS.has(card.id)) continue;
    newInconsistencies.push({ id: card.id, origin: origin ?? 'chybí záznam v kontraktu' });
  }

  assert.deepEqual(
    newInconsistencies,
    [],
    `Nové nekonzistence verified karta / non-live origin (doplň fetcher, nebo ` +
      `pokud jde o očekávaný přechodný stav, přidej id do KNOWN_SEED_VERIFIED_EXCEPTIONS ` +
      `v tests/verification-origin-consistency.test.js): ${JSON.stringify(newInconsistencies, null, 2)}`
  );
});

test('KNOWN_SEED_VERIFIED_EXCEPTIONS neobsahuje id bez odpovídající verified karty (žádné mrtvé výjimky)', () => {
  const cards = loadMethodCards();
  const verifiedIds = new Set(cards.filter(c => c.verification_status === 'verified').map(c => c.id));
  for (const id of KNOWN_SEED_VERIFIED_EXCEPTIONS) {
    assert.ok(
      verifiedIds.has(id),
      `${id} je v seznamu výjimek, ale karta už není verified — odeber ho ze seznamu`
    );
  }
});
