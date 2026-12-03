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

const index = await get(BASE);
show('index.php (celé)', index, 20000);
const scripts = [...index.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map(m => new URL(m[1], BASE).href);
console.log('SKRIPTY:', scripts);
for (const s of scripts.filter(u => u.startsWith(BASE)).slice(0, 8)) {
  const js = await get(s);
  show(`řádky s endpointy v ${s}`, grepLines(js, /\.php|ajax|fetch\(|\.json|m3u8|\.mp4|XMLHttp|url\s*:/i), 8000);
}

const play = await get(`${BASE}playa.php?cast=${encodeURIComponent(cast)}`);
show(`playa.php?cast=${cast} (celé)`, play, 20000);

const podm = await get(`${BASE}podminky.php`);
show('podminky.php (text)', podm.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), 6000);

for (const u of extra) {
  if (!u.startsWith(BASE) && !u.startsWith('https://www.psp.cz/eknih/')) { console.log(`přeskočeno (mimo povolené cesty): ${u}`); continue; }
  try { show(u, await get(u), 20000); } catch (e) { console.log(`chyba ${u}: ${e.message}`); }
}
