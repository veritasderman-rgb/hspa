// Registry ČSÚ datasetů (DataStat API).
//
// Každá položka čte jednu nebo dvě sady DataStatu přímým GET požadavkem
//   https://data.csu.gov.cz/api/dotaz/v1/data/sady/{sada}
// který vrací JSON-stat 2.0 se všemi dimenzemi sady. Kódy sad jsou stabilní
// (katalog https://data.csu.gov.cz/api/katalog/v1/sady), takže nový ročník
// dat přibude ve stejné sadě bez změny adresy — na rozdíl od XLSX příloh
// publikací, jejichž URL se mění s každou edicí.
//
// Položka:
//   id           – HSPA indicator id (musí mít metodickou kartu s primary.type csu_datastat)
//   name         – lidský popis
//   sada         – kód sady DataStat (čitatel)
//   select       – { dimenze: kód } — pevná volba všech dimenzí kromě času
//   denominator  – volitelně { sada, select } — hodnota = čitatel / jmenovatel × scale
//   scale        – násobitel (100 pro procenta)
//   decimals     – zaokrouhlení výsledné hodnoty (stejné jako ve zveřejňované řadě)
//   trend_years  – kolik posledních let nést v trendu indikátoru
//   source       – { name, url } per-indikátor zdroj, který převezme transform
//
// Časová dimenze je u ročních sad `CasR`.

import { CONFIG } from '../config.js';

export const DATASTAT_SADY_URL = `${CONFIG.csu.base}/api/dotaz/v1/data/sady`;

export const CSU_DATASETS = [
  {
    id: 'platba_z_kapsy_pct',
    name: 'Podíl přímých plateb domácností na výdajích za zdravotní péči (SHA)',
    sada: 'ZDR01',
    // HF3 = Domácnosti, HC 0 = všechny druhy péče
    select: { HC: '0', HF: 'HF3', IndicatorType: '7562', Uz0: 'CZ' },
    denominator: { sada: 'ZDR01', select: { HC: '0', HF: '0', IndicatorType: '7562', Uz0: 'CZ' } },
    scale: 100,
    decimals: 1,
    trend_years: 6,
    source: {
      name: 'ČSÚ · DataStat ZDR01 — Výdaje za zdravotní péči podle zdroje financování (SHA): domácnosti HF.3 / celkem',
      url: `${CONFIG.csu.base}/datastat/info/SADA/ZDR01`,
    },
  },
  {
    id: 'vydaje_zdravotnictvi_hdp',
    name: 'Výdaje za zdravotní péči (SHA) jako podíl HDP',
    sada: 'ZDR01',
    select: { HC: '0', HF: '0', IndicatorType: '7562', Uz0: 'CZ' },
    // HDP v běžných cenách (roční národní účty)
    denominator: { sada: 'WNUC03A', select: { IndicatorType: '9988R', Uz0: 'CZ' } },
    scale: 100,
    decimals: 1,
    trend_years: 6,
    source: {
      name: 'ČSÚ · DataStat ZDR01 (výdaje za zdravotní péči, SHA) / WNUC03A (HDP, běžné ceny)',
      url: `${CONFIG.csu.base}/datastat/info/SADA/ZDR01`,
    },
  },
  {
    id: 'docasna_pracovni_neschopnost_pct',
    name: 'Průměrné procento pracovní neschopnosti (nemoc + úrazy)',
    sada: 'ZDR11',
    // 6049 = Průměrné procento pracovní neschopnosti; všechna pohlaví, sektory a příčiny
    select: { POHLK: '0', ISEKTORPN: '0', PRICPRNES: '0', IndicatorType: '6049', Uz0: 'CZ' },
    decimals: 1,
    trend_years: 6,
    source: {
      name: 'ČSÚ · DataStat ZDR11 — Pracovní neschopnost, roční ukazatele: průměrné procento pracovní neschopnosti (data ČSSZ)',
      url: `${CONFIG.csu.base}/datastat/info/SADA/ZDR11`,
    },
  },
  {
    id: 'prijem_disponibilni',
    name: 'Čistý disponibilní důchod domácností na obyvatele (regionální účty)',
    sada: 'WNUC04',
    select: { IndicatorType: '10033J01', Uz012: 'CZ' },
    decimals: 0,
    trend_years: 10,
    source: {
      name: 'ČSÚ — regionální účty, čistý disponibilní důchod domácností na obyvatele (sada WNUC04)',
      url: `${DATASTAT_SADY_URL}/WNUC04`,
    },
  },
];

export const CSU_INDICATOR_IDS = CSU_DATASETS.map(d => d.id);
