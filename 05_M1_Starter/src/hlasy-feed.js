// RSS kanál jednoho tagu nebo jedné osoby ze „Zdravotnictví dnes“. Čistá logika:
// vybere položky a složí XML. Čte ji serverová funkce api/hlasy-feed.js.
// Kanál nese jen to, co je na stránce: titulek, odkaz na původní text, datum a zdroj;
// u vystoupení ve Sněmovně doslovný úryvek ze stenoprotokolu.

const WEB = 'https://www.skorezdravotnictvi.cz';
export const FEED_LIMIT = 50;

export const xml = s => String(s ?? '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]))
  // znaky, které XML 1.0 nedovoluje
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

const rfc822 = iso => new Date(`${String(iso).slice(0, 10)}T06:00:00Z`).toUTCString();

/**
 * Položky kanálu: titulky s tagem (nebo jmenující osobu) a vystoupení ve Sněmovně, od nejnovější.
 * `tagyProjevu` a `kratkyBod` dodává volající (žijí v src/hlasy.js), aby modul neměl závislost na stránce.
 */
export function feedPolozky({ tag = null, osoba = null }, { titulky = [], projevy = [], osobyById = new Map(), zdrojeById = new Map(), nazevTagu = id => id, tagyProjevu = () => [], kratkyBod = b => b, today, limit = FEED_LIMIT }) {
  const out = [];
  for (const p of titulky) {
    if (p.kdy > today) continue;
    if (tag ? !(p.tagy ?? []).includes(tag) : !(p.osoby ?? []).includes(osoba)) continue;
    out.push({ kdy: p.kdy, guid: p.url, titulek: p.titulek, url: p.url, zdroj: zdrojeById.get(p.zdroj)?.nazev ?? '', popis: '', kategorie: (p.tagy ?? []).map(nazevTagu) });
  }
  for (const p of projevy) {
    if (p.datum > today) continue;
    const tagy = tagyProjevu(p);
    if (tag ? !tagy.includes(tag) : p.osoba !== osoba) continue;
    const jmeno = osobyById.get(p.osoba)?.jmeno ?? 'Člen výboru';
    out.push({ kdy: p.datum, guid: p.url, titulek: `${jmeno} ve Sněmovně: ${kratkyBod(p.bod ?? 'bod pořadu neurčen', 120)}`, url: p.url, zdroj: 'Stenoprotokol Poslanecké sněmovny', popis: `„${p.uryvek}“`, kategorie: tagy.map(nazevTagu) });
  }
  return out.sort((a, b) => b.kdy.localeCompare(a.kdy) || a.guid.localeCompare(b.guid)).slice(0, limit);
}

/** RSS 2.0. */
export function rss({ nazev, popis, stranka, self, polozky, generovano }) {
  const items = polozky.map(p => `    <item>
      <title>${xml(p.titulek)}</title>
      <link>${xml(p.url)}</link>
      <guid isPermaLink="true">${xml(p.guid)}</guid>
      <pubDate>${rfc822(p.kdy)}</pubDate>
      <description>${xml([p.popis, p.zdroj ? `Zdroj: ${p.zdroj}` : ''].filter(Boolean).join(' '))}</description>${p.kategorie.map(k => `
      <category>${xml(k)}</category>`).join('')}
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(nazev)} · Zdravotnictví dnes</title>
    <link>${xml(stranka)}</link>
    <atom:link href="${xml(self)}" rel="self" type="application/rss+xml"/>
    <description>${xml(popis)}</description>
    <language>cs</language>
    <lastBuildDate>${new Date(generovano).toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

export const strankaTagu = (klic, id) => `${WEB}/hlasy-tema?${klic}=${encodeURIComponent(id)}`;
export const adresaKanalu = (klic, id) => `${WEB}/api/hlasy-feed?${klic}=${encodeURIComponent(id)}`;
