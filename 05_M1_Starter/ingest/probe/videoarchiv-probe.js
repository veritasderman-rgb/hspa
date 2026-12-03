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

for (const js of ['js/va-index.js', 'js/va-player.js', 'js/va-player-ui.js']) show(js, await tryGet(BASE + js), 30000);
for (const q of ['', '?limit=40&offset=0&sort=ts&order=desc', '?search=zdravotnictv%C3%AD&limit=60&offset=0', '?cat=3&obdobi=10&limit=40']) show(`akce_data.php${q}`, await tryGet(`${BASE}akce_data.php${q}`), 12000);
show(`playa.php?cast=${cast}`, await tryGet(`${BASE}playa.php?cast=${encodeURIComponent(cast)}`), 25000);
const podm = await tryGet(`${BASE}podminky.php`);
show('podminky.php (text)', podm.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), 6000);
for (const u of extra) {
  if (!u.startsWith(BASE) && !u.startsWith('https://www.psp.cz/eknih/')) { console.log(`přeskočeno (mimo povolené cesty): ${u}`); continue; }
  show(u, await tryGet(u), 25000);
}
