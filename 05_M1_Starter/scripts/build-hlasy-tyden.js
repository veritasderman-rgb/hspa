// Týden v číslech pro Zdravotnictví dnes: hlasy-tyden.html + data/hlasy-tyden.json.
//
// PROČ: páteční video z novin (skill animovane-prispevky) smí říct jen číslo,
// které stojí doslova ve statickém HTML — hlasy.html se ale skládá až v prohlížeči.
// Tenhle skript spočítá týden z dat sběrače, zapíše ho do data/hlasy-tyden.json
// a celou řadu týdnů vypíše jako prostý text. Starší týdny na stránce zůstávají,
// aby citace ve starších scénářích dál seděly (tests/reels-engine.test.js).
//
// Počítá jen to, co je v datech: titulky, zdroje, úřední desku, tagy druhu
// kauza a nemoc, vystoupení členů výboru na plénu. Nic nehodnotí a týdny mezi
// sebou neporovnává: sběrač přibírá zdroje, takže by rozdíl mezi týdny říkal víc
// o sběrači než o debatě.
//
// Použití: node scripts/build-hlasy-tyden.js [--do YYYY-MM-DD]   (výchozí dnešek, UTC)
// Není součástí build:generated: výsledek závisí na dni spuštění.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sestavSlovnik, jeRutina, pocetTagu } from '../src/hlasy-tagy.js';
import { vObdobi, denPred, klicBodu, kratkyBod, skupinyProjevu } from '../src/hlasy.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_JSON = path.join(ROOT, 'data', 'hlasy-tyden.json');
const OUT_HTML = path.join(ROOT, 'hlasy-tyden.html');
export const DNI = 7;
export const TAGU = 5;
export const BODU = 3;

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cislo = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const tvar = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
const den = iso => `${Number(iso.slice(8, 10))}. ${Number(iso.slice(5, 7))}.`;
export const obdobi = t => `od ${den(t.od)} do ${den(t.do)} ${t.do.slice(0, 4)}`;

/** Souhrn jednoho týdne (sedm dní končících dnem `today`). */
export function tyden({ polozky, projevy, tagy }, today) {
  const slovnik = sestavSlovnik(tagy);
  const od = denPred(today, DNI - 1);
  const tit = vObdobi(polozky, DNI, today);
  const deska = tit.filter(p => jeRutina(p.tagy, slovnik));
  const druh = new Map((tagy.tagy ?? []).map(t => [t.id, t]));
  const temata = pocetTagu(tit.filter(p => !jeRutina(p.tagy, slovnik)))
    .map(({ id, n }) => ({ id, nazev: druh.get(id)?.nazev, druh: druh.get(id)?.druh, titulku: n }))
    .filter(t => t.druh === 'kauza' || t.druh === 'nemoc')
    .sort((a, b) => b.titulku - a.titulku || a.nazev.localeCompare(b.nazev, 'cs'))
    .slice(0, TAGU)
    .map(({ id, nazev, titulku }) => ({ id, nazev, titulku }));
  const pr = (projevy ?? []).filter(p => p.datum <= today && p.datum >= od);
  const body = skupinyProjevu(pr)
    .sort((a, b) => b.projevy.length - a.projevy.length || b.slov - a.slov)
    .slice(0, BODU)
    .map(g => ({ klic: g.klic, bod: kratkyBod(g.bod ?? 'Bez bodu pořadu', 140), vystoupeni: g.projevy.length, slov: g.slov }));
  return {
    od, do: today,
    titulku: tit.length,
    zdroju: new Set(tit.map(p => p.zdroj)).size,
    deska: deska.length,
    temata,
    plenum: { vystoupeni: pr.length, clenu: new Set(pr.map(p => p.osoba)).size, slov: pr.reduce((s, p) => s + (p.slov ?? 0), 0), body },
  };
}

/** Věty týdne. Scénář videa je cituje doslova, proto se skládají jen tady. */
export function vety(t) {
  const v = [`Za sedm dní ${obdobi(t)} zachytil sběrač ${cislo(t.titulku)} ${tvar(t.titulku, 'titulek', 'titulky', 'titulků')} z ${t.zdroju} ${tvar(t.zdroju, 'zdroje', 'zdrojů', 'zdrojů')}.`];
  if (t.deska) v.push(`Úřední deska (věstníky, registrace a oznámení úřadů) z toho dala ${t.deska} ${tvar(t.deska, 'titulek', 'titulky', 'titulků')}.`);
  const p = t.plenum;
  if (p.vystoupeni) {
    v.push(`Na plénu Sněmovny ${tvar(p.clenu, 'vystoupil', 'vystoupili', 'vystoupilo')} ${p.clenu} ${tvar(p.clenu, 'člen', 'členové', 'členů')} Výboru pro zdravotnictví, celkem ${p.vystoupeni}krát.`);
    v.push(`Dohromady řekli ${cislo(p.slov)} slov.`);
  } else v.push('Na plénu Sněmovny v tom týdnu žádný člen Výboru pro zdravotnictví nevystoupil, nebo záznam ještě nemáme.');
  return v;
}

function renderTyden(t, prvni) {
  const [uvod, ...dalsi] = vety(t);
  const temata = t.temata.length
    ? `<h3 class="nv-mezititulek">O čem se psalo nejvíc</h3>
    <ol class="nv-tyden-seznam">${t.temata.map(x => `
      <li><a href="hlasy-tema.html?tag=${encodeURIComponent(x.id)}">${esc(x.nazev)}</a>: ${x.titulku} ${tvar(x.titulku, 'titulek', 'titulky', 'titulků')}</li>`).join('')}
    </ol>` : '';
  const body = t.plenum.body.length
    ? `<h3 class="nv-mezititulek">Body pořadu, ke kterým výbor mluvil nejvíc</h3>
    <ol class="nv-tyden-seznam">${t.plenum.body.map(b => `
      <li><a href="hlasy-snemovna.html?bod=${encodeURIComponent(b.klic)}">${esc(b.bod)}</a>: ${b.vystoupeni} vystoupení, ${cislo(b.slov)} slov</li>`).join('')}
    </ol>` : '';
  return `
  <section class="nv-sekce nv-tyden" id="tyden-${t.do}" aria-labelledby="tyden-${t.do}-h">
    <h2 class="nv-rubrika" id="tyden-${t.do}-h">Týden ${den(t.od)} – ${den(t.do)} ${t.do.slice(0, 4)}${prvni ? ' · poslední' : ''}</h2>
    <p class="nv-tyden-uvod">${esc(uvod)}</p>
    ${dalsi.slice(0, t.deska ? 1 : 0).map(s => `<p>${esc(s)}</p>`).join('')}
    ${temata}
    <h3 class="nv-mezititulek">Ze Sněmovny</h3>
    ${dalsi.slice(t.deska ? 1 : 0).map(s => `<p>${esc(s)}</p>`).join('\n    ')}
    ${body}
  </section>`;
}

export function renderStranka(tydny) {
  return `<!DOCTYPE html>
<html lang="cs">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Týden v číslech · Zdravotnictví dnes · HSPA Monitor</title>
<meta name="description" content="Kolik titulků o zdravotnictví za týden vyšlo, o kterých kauzách se psalo nejvíc a kolikrát členové Výboru pro zdravotnictví vystoupili na plénu. Počty z přehledu Zdravotnictví dnes, týden po týdnu.">
<link rel="stylesheet" href="src/styles.min.css">
<link rel="alternate" type="application/rss+xml" title="HSPA Monitor — články" href="/feed.xml">
<link rel="canonical" href="https://www.skorezdravotnictvi.cz/hlasy-tyden">
<meta property="og:url" content="https://www.skorezdravotnictvi.cz/hlasy-tyden">
</head>
<body>
<a class="skip-link" href="#main">Přeskočit na hlavní obsah</a>

<header class="topbar">
  <div class="brand">
    <a href="index.html" class="brand-link"><p class="brand-title"><abbr class="hspa-abbr" title="Health System Performance Assessment — hodnocení výkonnosti zdravotního systému (WHO 2000, OECD 2023)">HSPA</abbr> <em>monitor</em>
      <small>skorezdravotnictvi.cz · Týden v číslech</small>
    </p></a>
  </div>
  <nav class="module-nav" id="moduleNav" aria-label="Moduly dashboardu"></nav>
</header>

<main id="main" class="nv">
  <header class="nv-hlava">
    <div class="nv-usi">
      <span><a href="hlasy.html">Zdravotnictví dnes</a> · <a href="hlasy-tema.html">Tagy a kauzy</a></span>
      <span>Počty z přehledu, týden po týdnu</span>
    </div>
    <h1 class="nv-titul nv-titul-m">Týden v číslech</h1>
    <p class="nv-podtitul">Kolik se toho o zdravotnictví napsalo a řeklo</p>
  </header>
${tydny.map((t, i) => renderTyden(t, i === 0)).join('\n')}

  <section class="nv-sekce" aria-label="Jak čísla vznikají">
    <p class="nv-perex">Čísla počítá skript ze stejných dat jako <a href="hlasy.html">Zdravotnictví dnes</a>: titulky z veřejných RSS zdrojů a vystoupení členů Výboru pro zdravotnictví ze stenoprotokolů Sněmovny. Tagy přiděluje slovník klíčových slov, bez jazykového modelu, takže u jednotlivého titulku může tag chybět nebo přebývat. Týdny mezi sebou neporovnáváme: sběrač postupně přibírá zdroje a rozdíl by vypovídal o něm, ne o debatě. Počet titulků neříká, jak je téma důležité. Metodika: <a href="o-projektu.html">O projektu</a>.</p>
  </section>

  <section class="tool-siblings" id="toolSiblings" aria-label="Související nástroje"></section>
</main>

<footer class="bottom" id="siteFooter"></footer>

<script type="module">
  import { renderModuleNav, renderRelatedTools } from './src/page-shared.js';
  renderModuleNav('hlasy');
  renderRelatedTools('hlasy');
</script>

</body>
</html>
`;
}

function main() {
  const i = process.argv.indexOf('--do');
  const today = i > -1 ? process.argv[i + 1] : new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today ?? '')) { console.error('Použití: --do YYYY-MM-DD'); process.exit(1); }
  const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
  const t = tyden({ polozky: read('hlasy-debaty.json').polozky, projevy: read('hlasy-projevy.json').projevy, tagy: read('hlasy-tagy.json') }, today);
  const data = fs.existsSync(OUT_JSON) ? JSON.parse(fs.readFileSync(OUT_JSON, 'utf8')) : { version: 1, popis: 'Týdenní počty z přehledu Zdravotnictví dnes (scripts/build-hlasy-tyden.js). Zdroj vět stránky hlasy-tyden.html, ze které cituje páteční video.', tydny: [] };
  data.tydny = [t, ...data.tydny.filter(x => x.do !== t.do)].sort((a, b) => b.do.localeCompare(a.do));
  fs.writeFileSync(OUT_JSON, `${JSON.stringify(data, null, 2)}\n`);
  fs.writeFileSync(OUT_HTML, renderStranka(data.tydny));
  console.log(`Týden ${t.od} – ${t.do}: ${t.titulku} titulků, ${t.zdroju} zdrojů, deska ${t.deska}, plénum ${t.plenum.vystoupeni}× / ${t.plenum.clenu} členů / ${t.plenum.slov} slov`);
  for (const s of vety(t)) console.log('  ', s);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
