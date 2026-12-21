// Registrace hry Krizový štáb mezi laboratoře kurzu.
// Při slučování s větví laboratoří (src/kurz-lab.js, src/kurz-lab-engine.js)
// stačí dvě řádky:
//   kurz-lab-engine.js → LABORATORE[STAB.id] = STAB.meta
//   kurz-lab.js        → MODULY[STAB.id] = STAB.nacti
// Modul vystavuje stejné rozhraní jako ostatní laboratoře: spust(plocha, lab, { storage }).
// Data si načítá sám (data/kurz-stab.json, data/kurz-stab-brifinky.json), v souboru
// data/kurz-laboratore.json pro něj stačí prázdný záznam { "krizovy-stab": {} }.

export const STAB = {
  id: 'krizovy-stab',
  meta: {
    nazev: 'Krizový štáb',
    popis: 'Dvanáct kol po čtrnácti dnech v roli hlavního hygienika: hlášení, pět poradců, opatření podle toho, kdo je smí nařídit, a na konci srovnání s tím, co platí doopravdy.',
    minut: 20,
    modul: 'epidemiologie-nakazy',
  },
  nacti: () => import('./kurz-stab.js'),
};
