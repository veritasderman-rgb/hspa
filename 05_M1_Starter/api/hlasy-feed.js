// Vercel serverless function — RSS kanál jednoho tagu nebo jedné osoby
// ze „Zdravotnictví dnes“: /api/hlasy-feed?tag=<id> nebo ?osoba=<id>.
//
// Proč existuje: web je statický a 96 tagů × denní běh sběrače by znamenalo
// stovky commitovaných XML. Funkce čte commitovaná data (vercel.json → includeFiles)
// a kanál skládá na požádání. Nic neukládá a o čtenáři nic neví: žádný e-mail,
// žádná registrace, žádné cookies.

import { readFileSync } from 'node:fs';
import { nastavSlovnik, tagyProjevu, kratkyBod } from '../src/hlasy.js';
import { feedPolozky, rss, strankaTagu, adresaKanalu } from '../src/hlasy-feed.js';

let cache = null;
const cti = jmeno => JSON.parse(readFileSync(new URL(`../data/${jmeno}`, import.meta.url), 'utf8'));

function data() {
  if (cache) return cache;
  const tagy = cti('hlasy-tagy.json');
  nastavSlovnik(tagy);
  const hlasy = cti('hlasy.json');
  cache = {
    tagyById: new Map(tagy.tagy.map(t => [t.id, t])),
    osobyById: new Map(hlasy.osoby.map(o => [o.id, o])),
    zdrojeById: new Map(hlasy.zdroje.map(z => [z.id, z])),
    debaty: cti('hlasy-debaty.json'),
    projevy: cti('hlasy-projevy.json'),
  };
  return cache;
}

export default function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).send('Method Not Allowed');
  }
  const d = data();
  const tagId = String(req.query?.tag ?? '');
  const osobaId = String(req.query?.osoba ?? '');
  const tag = d.tagyById.get(tagId);
  const osoba = d.osobyById.get(osobaId);
  if ((!tag || tag.druh === 'rutina') && !osoba?.jmeno) {
    return res.status(404).send('Takový tag ani osoba v přehledu není. Rejstřík: https://www.skorezdravotnictvi.cz/hlasy-tema');
  }
  const klic = tag ? 'tag' : 'osoba';
  const id = tag ? tag.id : osoba.id;
  const nazev = tag ? tag.nazev : osoba.jmeno;
  const polozky = feedPolozky(tag ? { tag: id } : { osoba: id }, {
    titulky: d.debaty.polozky, projevy: d.projevy.projevy ?? [], osobyById: d.osobyById, zdrojeById: d.zdrojeById,
    nazevTagu: t => d.tagyById.get(t)?.nazev ?? t, tagyProjevu, kratkyBod, today: new Date().toISOString().slice(0, 10),
  });
  res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(rss({
    nazev,
    popis: `Titulky a vystoupení ve Sněmovně k ${tag ? 'tagu' : 'jménu'} „${nazev}“ z přehledu Zdravotnictví dnes. Titulky patří původním zdrojům, odkaz vede na jejich text.`,
    stranka: strankaTagu(klic, id), self: adresaKanalu(klic, id), polozky, generovano: d.debaty.generated_at,
  }));
}
