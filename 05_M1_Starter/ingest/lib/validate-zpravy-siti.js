// Validátor data/pojistovny-zpravy-siti.json (zprávy o síti podle § 52a zákona č. 48/1997 Sb.).
// Čistá funkce; volá ji ingest/validate-pojistovny.js a testy.
//
// Kontroly: 7 pojišťoven v `zpravy` (stav, datum ověření; zveřejněná má url), pojišťovny s daty jsou
// podmnožinou zveřejněných, obory mají jedinečné id a úroveň orp|okres|kraj s plným počtem území
// (206 / 77 / 14), řádek území nese pětici [pracoviště, úvazky, pojištěnci, zájem, potřeba] bez záporných
// čísel, počet území se zájmem v `cr` sedí na řádky, součet pracovišť po území sedí na ČR (±1; pracoviště, která
// zpráva nepřiřadila žádnému území, nese cr.mimo_uzemi), `souhrn` sedí na obory, náležitosti mají hodnocení pro každý požadavek
// a každou pojišťovnu a všechny kontrolní součty transformu prošly.

const KODY = ['111', '201', '205', '207', '209', '211', '213'];
const UZEMI = { orp: 206, okres: 77, kraj: 14 };
const STAVY = ['ano', 'castecne', 'ne', 'nelze'];
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** @returns {{errors: string[], warnings: string[], checks: object}} */
export function validateZpravySiti(D) {
  const errors = [];
  const warnings = [];
  const checks = { oboru: 0, radku_uzemi: 0, bunek: 0, soucty: 0, nalezitosti: 0 };
  const err = (s) => errors.push(`zpravy-siti: ${s}`);
  if (!D || typeof D !== 'object') return { errors: ['zpravy-siti: dataset není objekt'], warnings, checks };

  for (const k of KODY) {
    const z = D.zpravy?.[k];
    if (!z) { err(`chybí zpravy.${k}`); continue; }
    if (!['zverejnena', 'castecne', 'nenalezena'].includes(z.stav)) err(`zpravy.${k}.stav „${z.stav}“`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(z.overeno || '')) err(`zpravy.${k}.overeno není datum`);
    if (z.stav !== 'nenalezena' && !/^https:\/\//.test(z.url || '')) err(`zpravy.${k}: zveřejněná zpráva bez url`);
    if (z.stav === 'nenalezena' && !(Array.isArray(z.hledano) && z.hledano.length)) err(`zpravy.${k}: u nenalezené zprávy chybí, kde se hledalo`);
  }
  const zp = Array.isArray(D.zp_s_daty) ? D.zp_s_daty : [];
  for (const k of zp) if (D.zpravy?.[k]?.stav === 'nenalezena') err(`${k} má data, ale zpráva je vedená jako nenalezená`);

  const ids = new Set();
  const souhrn = Object.fromEntries(zp.map((k) => [k, { uzemi: 0, zajem: 0 }]));
  for (const o of D.obory || []) {
    checks.oboru += 1;
    if (ids.has(o.id)) err(`duplicitní obor ${o.id}`);
    ids.add(o.id);
    if (!UZEMI[o.uroven]) { err(`obor ${o.id}: úroveň „${o.uroven}“`); continue; }
    if ((o.uzemi || []).length !== UZEMI[o.uroven]) err(`obor ${o.id}: ${o.uzemi?.length} území, čeká se ${UZEMI[o.uroven]}`);
    for (const k of o.uzemi_zp || []) {
      const c = o.cr?.[k];
      if (!c) { err(`obor ${o.id}: ${k} má území, ale chybí v cr`); continue; }
      let prac = 0; let zajem = 0; let radku = 0; let maZajem = false;
      for (const r of o.uzemi) {
        const v = r[k];
        if (!v) continue;
        radku += 1; checks.bunek += 1;
        if (!Array.isArray(v) || v.length < 4) { err(`obor ${o.id} ${r.u} ${k}: řádek není pětice`); continue; }
        if (v.slice(0, 3).some((x) => x != null && (!isNum(x) || x < 0))) err(`obor ${o.id} ${r.u} ${k}: záporné nebo nečíselné hodnoty`);
        if (![0, 1, null].includes(v[3])) err(`obor ${o.id} ${r.u} ${k}: zájem musí být 0, 1 nebo null`);
        prac += v[0] || 0; if (v[3] === 1) zajem += 1; if (v[3] != null) maZajem = true;
      }
      if (c.uzemi !== radku) err(`obor ${o.id} ${k}: cr.uzemi ${c.uzemi} ≠ ${radku} řádků`);
      if (maZajem) {
        if (c.uzemi_zajem !== zajem) err(`obor ${o.id} ${k}: cr.uzemi_zajem ${c.uzemi_zajem} ≠ ${zajem}`);
        souhrn[k].uzemi += radku; souhrn[k].zajem += zajem;
      }
      if (!c.jen_zajem && isNum(c.pracoviste)) {
        checks.soucty += 1;
        if (Math.abs(prac + (c.mimo_uzemi || 0) - c.pracoviste) > 1) err(`obor ${o.id} ${k}: součet pracovišť po území ${prac} ≠ ČR ${c.pracoviste}`);
      }
    }
    for (const r of o.uzemi || []) {
      checks.radku_uzemi += 1;
      const hlasu = (o.zajem_zp || []).filter((k) => r[k]?.[3] === 1).length;
      if (r.z !== hlasu) err(`obor ${o.id} ${r.u}: shoda ${r.z} ≠ ${hlasu}`);
    }
  }
  for (const k of zp) {
    const s = D.souhrn?.[k];
    if (!s) { err(`chybí souhrn.${k}`); continue; }
    if (s.uzemi !== souhrn[k].uzemi || s.uzemi_zajem !== souhrn[k].zajem) err(`souhrn.${k} nesedí na obory (${s.uzemi_zajem}/${s.uzemi} vs ${souhrn[k].zajem}/${souhrn[k].uzemi})`);
    if (!isNum(s.pojistenci) || s.pojistenci <= 0) err(`souhrn.${k}.pojistenci`);
  }

  const N = D.nalezitosti;
  if (!N || !Array.isArray(N.pozadavky) || !N.pozadavky.length) err('chybí nalezitosti.pozadavky');
  else {
    for (const k of KODY) {
      for (const p of N.pozadavky) {
        const v = N.zp?.[k]?.[p.id];
        checks.nalezitosti += 1;
        if (!v || !STAVY.includes(v.stav) || !v.pozn) err(`nalezitosti ${k}/${p.id}: chybí stav nebo poznámka`);
        else if (v.stav === 'nelze' && zp.includes(k)) err(`nalezitosti ${k}/${p.id}: „nelze“ u pojišťovny, která zprávu má`);
      }
    }
  }
  const q = D.kvalita || {};
  if (!isNum(q.kontroly_celkem) || q.kontroly_celkem < 100) err('kvalita.kontroly_celkem chybí nebo je podezřele nízké');
  if (q.kontroly_ok !== q.kontroly_celkem) err(`kontrolní součty: ${q.kontroly_ok}/${q.kontroly_celkem} (${JSON.stringify((q.kontroly || []).slice(0, 3))})`);
  for (const x of q.nezarazeno || []) warnings.push(`zpravy-siti: nezařazeno ${x.zp} ${x.soubor}: ${x.duvod}`);
  return { errors, warnings, checks };
}
