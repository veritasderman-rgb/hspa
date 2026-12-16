// Pokrytí českého rámce HSPA indikátory dashboardu — čisté funkce (bez DOM),
// aby šly otestovat. Používá src/hspa-prehled.js.

/**
 * Cíl českého rámce HSPA (OECD/MZ ČR 2023) — 12 domén × počet indikátorů
 * Zdroj: Příloha D PDF (OECD 2023). Celkem 122 (některé domény mají sub-rozpad
 * — zde používáme top-level domain counts; součet ~118, zaokrouhleno na 122
 * dle deklarovaného totalu rámce).
 */
export const OECD_DOMAIN_TARGETS = [
  { name: 'Zdravotní stav', target: 19, ourDomains: ['Zdravotní stav', 'Mortalita', 'Délka a kvalita života', 'Zátěž nemocí', 'Přenosná onemocnění'] },
  { name: 'Zdravotní rizika', target: 12, ourDomains: ['Zdravotní rizika', 'Sociální determinanty zdraví'] },
  { name: 'Dostupnost péče', target: 10, ourDomains: ['Dostupnost', 'Dostupnost péče', 'Dostupnost akutní péče'] },
  { name: 'Kvalita', target: 19, ourDomains: ['Kvalita péče', 'Bezpečnost péče', 'Nemocniční péče', 'Porodní péče', 'Porodní a poporodní péče', 'Diagnostická péče', 'Antimikrobiální rezistence', 'Zkušenost pacienta', 'Vysoce specializovaná péče', 'Péče o chronicky nemocné'] },
  { name: 'Integrované poskytování péče', target: 18, ourDomains: ['Koordinace péče', 'Preventivní péče', 'Ambulantní péče', 'Paliativní péče'] },
  { name: 'Nákladově efektivní poskytování péče', target: 6, ourDomains: [] },
  { name: 'Spravedlivé poskytování péče', target: 2, ourDomains: [] },
  { name: 'Finanční stabilita', target: 5, ourDomains: ['Finanční stabilita'] },
  { name: 'Financování', target: 8, ourDomains: ['Financování', 'Financování zdravotnictví'] },
  { name: 'Pracovní síla', target: 11, ourDomains: ['Pracovní síla'] },
  { name: 'eHealth a technologie', target: 6, ourDomains: ['Digitalizace zdravotnictví', 'Zdravotnická technika', 'Nemocniční infrastruktura', 'Materiální zdroje'] },
  { name: 'Odolnost', target: 6, ourDomains: ['Duševní zdraví'] },
];
export const OECD_FRAMEWORK_TOTAL = 122;


/**
 * Pokrytí rámce. Každá doména se počítá nejvýš do výše svého cíle
 * (covered = min(have, target)), celkové pokrytí je součet takto
 * omezených hodnot; přebytek nad cílem domény se ukazuje zvlášť jako
 * „nad rámec“ — jinak by přebytek v jedné doméně zakryl mezeru v jiné.
 *
 * @param {Array<{framework?: string, domain?: string}>} indicators
 * @returns {{rows: Array, covered: number, missing: number, surplus: number,
 *            frameworkCount: number, monitoringCount: number, unmapped: string[]}}
 */
export function computeGapCoverage(indicators, targets = OECD_DOMAIN_TARGETS, total = OECD_FRAMEWORK_TOTAL) {
  const frameworkInds = indicators.filter(i => i.framework === 'hspa');
  const byDomain = {};
  for (const ind of frameworkInds) {
    const d = ind.domain || 'other';
    byDomain[d] = (byDomain[d] || 0) + 1;
  }
  const mapped = new Set(targets.flatMap(t => t.ourDomains));
  const unmapped = Object.keys(byDomain).filter(d => !mapped.has(d));

  const rows = targets.map(t => {
    const have = t.ourDomains.reduce((sum, od) => sum + (byDomain[od] || 0), 0);
    const covered = Math.min(have, t.target);
    return {
      name: t.name,
      target: t.target,
      have,
      covered,
      surplus: have - covered,
      pct: t.target > 0 ? Math.round((covered / t.target) * 100) : 0,
    };
  });
  const covered = rows.reduce((s, r) => s + r.covered, 0);
  const surplus = rows.reduce((s, r) => s + r.surplus, 0);
  return {
    rows,
    covered,
    missing: Math.max(0, total - covered),
    surplus,
    frameworkCount: frameworkInds.length,
    monitoringCount: indicators.length - frameworkInds.length,
    unmapped,
  };
}
