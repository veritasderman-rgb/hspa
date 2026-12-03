// Průzkum videoarchiv.psp.cz (spouští se z psp-probe.yml, vstup „videoarchiv“).
// Nic nezapisuje: vypíše do logu, jak se načítá seznam záznamů a jak je vloženo video.
// Jeden požadavek za 3 sekundy, User-Agent ZdraveCesko-HSPA/1.0.

const UA = 'ZdraveCesko-HSPA/1.0';
const BASE = 'https://videoarchiv.psp.cz/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let first = true;

async function get(url, opts = {}) {
  if (!first) await sleep(3000);
  first = false;
  const res = await fetch(url, { headers: { 'User-Agent': UA, ...(opts.headers ?? {}) }, method: opts.method ?? 'GET', body: opts.body, redirect: 'follow' });
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = res.headers.get('content-type') ?? '';
  const text = /1250/i.test(ct) ? new TextDecoder('windows-1250').decode(buf) : buf.toString('utf8');
  console.log(`\n=== ${opts.method ?? 'GET'} ${url} → HTTP ${res.status}, ${ct}, ${buf.length} B`);
  return text;
}

const show = (label, text, max = 6000) => console.log(`--- ${label} ---\n${String(text).slice(0, max)}${text.length > max ? `\n… (+${text.length - max} znaků)` : ''}`);
const grepLines = (text, re, max = 80) => text.split(/\n/).filter(l => re.test(l)).slice(0, max).map(l => l.trim().slice(0, 400)).join('\n');

const args = process.argv.slice(2);
const arg = k => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const extra = (arg('urls') ?? '').split(',').map(s => s.trim()).filter(Boolean);
const cast = arg('cast') ?? '5748';

const tryGet = async (u, o) => { for (let i = 0; i < 3; i++) { try { return await get(u, o); } catch (e) { console.log(`chyba ${u}: ${e.cause?.code ?? e.message}`); await sleep(15000); } } return ''; };

if (args.includes('--part-only')) { show(`part.php?cast=${cast}`, await tryGet(`${BASE}part.php?cast=${encodeURIComponent(cast)}`), 20000); process.exit(0); }
// Seznam záznamů: akce_data.php vrací vždy celý seznam; filtrujeme tady.
const listTxt = await tryGet(`${BASE}akce_data.php`);
let rows = [];
try { rows = JSON.parse(listTxt).rows ?? []; } catch (e) { console.log(`akce_data.php: nejde přečíst (${e.message})`); }
const cats = {};
for (const r of rows) cats[r.catname] = (cats[r.catname] ?? 0) + 1;
show('kategorie (počty)', JSON.stringify(cats, null, 1), 4000);
const zdrav = rows.filter(r => /zdravotn/i.test(`${r.Name} ${r.Text}`));
show(`záznamy se „zdravotn“ (${zdrav.length})`, zdrav.map(r => JSON.stringify(r)).join('\n'), 40000);
const vybory = rows.filter(r => /výbor/i.test(r.catname) && r.obdobi === '10');
show(`Jednání výborů, období 10 (${vybory.length})`, vybory.map(r => `${r.Id} | ${r.ts} | ${r.catname} | ${r.Name}`).join('\n'), 20000);

const vybrane = zdrav.filter(r => r.obdobi === '10').sort((a, b) => String(b.ts).localeCompare(String(a.ts))).slice(0, 3);
for (const r of vybrane) {
  const sub = await tryGet(`${BASE}subakce_data.php?Id=${encodeURIComponent(r.Id)}`);
  show(`subakce_data.php?Id=${r.Id} (${r.Name})`, sub, 6000);
  let casti = [];
  try { const j = JSON.parse(sub); casti = Array.isArray(j) ? j : (j.rows ?? []); } catch { /* vypsáno výše */ }
  const c = casti[0]?.Id ?? casti[0]?.id ?? casti[0]?.cast;
  if (c) show(`part.php?cast=${c}`, await tryGet(`${BASE}part.php?cast=${encodeURIComponent(c)}`), 8000);
}
show(`part.php?cast=${cast}`, await tryGet(`${BASE}part.php?cast=${encodeURIComponent(cast)}`), 8000);
for (const u of extra) {
  if (!u.startsWith(BASE) && !u.startsWith('https://www.psp.cz/eknih/')) { console.log(`přeskočeno (mimo povolené cesty): ${u}`); continue; }
  show(u, await tryGet(u), 25000);
}
