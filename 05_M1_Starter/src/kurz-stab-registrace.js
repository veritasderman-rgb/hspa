// Registrace hry Krizový štáb mezi laboratoře kurzu.
//   src/kurz-lab-engine.js → LABORATORE[STAB.id] = STAB.meta (ke které lekci hra patří)
//   src/kurz-lab.js        → MODULY[STAB.id] = STAB.nacti (kód se načte až po kliknutí)
// Modul vystavuje stejné rozhraní jako ostatní laboratoře: spust(plocha, lab, { storage }).
// Data si načítá sám (data/kurz-stab.json, data/kurz-stab-brifinky.json) a hlídají je
// tests/kurz-stab.test.js; v data/kurz-laboratore.json má proto jen prázdný záznam
// { "krizovy-stab": {} } (příznak vlastniData).
// Tento soubor nesmí nic importovat staticky: čte ho i úvodní stránka laboratoří.

export const STAB = {
  id: 'krizovy-stab',
  meta: {
    modul: 'epidemiologie-nakazy',
    lekce: 5,
    nazev: 'Krizový štáb',
    popis: 'Dvanáct kol po čtrnácti dnech v roli hlavního hygienika: hlášení, pět poradců, opatření podle toho, kdo je smí nařídit, a na konci srovnání s tím, co platí doopravdy.',
    minut: 20,
    vlastniData: true,
  },
  nacti: () => import('./kurz-stab.js'),
};
