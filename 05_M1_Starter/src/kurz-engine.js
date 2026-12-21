// Kurz „Jak funguje české zdravotnictví“ (kurz.html): čisté funkce bez DOM.
// Renderer je v src/kurz.js, data v data/kurz.json, testy v tests/kurz.test.js.

/** Kolik modulů je volně bez přihlášení k newsletteru (první N podle pořadí). */
export const VOLNE_MODULY = 1;

/** Klíče v localStorage. Úložiště patří jednomu čtenáři v jednom prohlížeči. */
export const KLIC_ODEMCENO = 'hspa-kurz-odemceno';
export const KLIC_POSTUP = 'hspa-kurz-postup';
/** E-mail z brány kurzu (předvyplní formulář certifikátu). */
export const KLIC_EMAIL = 'hspa-kurz-email';
/** Jméno a e-mail pro certifikát; uloží se až po prvním odeslání. */
export const KLIC_UCASTNIK = 'hspa-kurz-ucastnik';
/** Odkazy na certifikáty z odpovědí serveru: { moduly: { id: url }, kurz: url }. */
export const KLIC_CERTIFIKATY = 'hspa-kurz-certifikaty';

// Dárkové odkazy: kurz.html?darek=<kód> odemkne všechny moduly bez e-mailu.
// Kód není tajemství (brána je jen v prohlížeči); nový dárek = nový řádek.
export const DARKOVE_KODY = ['vanoce-2026'];
export function platnyDarek(kod) {
  return typeof kod === 'string' && DARKOVE_KODY.includes(kod.trim().toLowerCase());
}

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Text odstavce → bezpečné HTML. Odkazy na zdroje „[1]“ nebo „[1, 3]“ se
 * změní na horní index s kotvou na zdroj v seznamu daného modulu.
 * Čísla, která v seznamu zdrojů nejsou, zůstanou jako prostý text, aby
 * nevznikl odkaz do prázdna.
 */
export function textSOdkazy(text, modulId, zdrojeIds) {
  const platne = new Set((zdrojeIds || []).map(Number));
  return escapeHtml(text).replace(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g, (cele, obsah) => {
    const cisla = obsah.split(/\s*,\s*/).map(c => c.trim());
    if (!cisla.every(c => /^\d+$/.test(c) && platne.has(Number(c)))) return cele;
    const odkazy = cisla.map(c =>
      `<a href="#${escapeHtml(modulId)}-zdroj-${c}" class="kur-ref" aria-label="Zdroj ${c}">${c}</a>`);
    return `<sup class="kur-refs">${odkazy.join(', ')}</sup>`;
  });
}

/** Je modul na pozici `index` (0 = první) pro čtenáře přístupný? */
export function jeOdemceno(index, odemceno) {
  return index < VOLNE_MODULY || odemceno === true;
}

/**
 * Vyhodnotí kvíz. `odpovedi` je pole indexů zvolených možností (null =
 * nezodpovězeno). Vrací počet správných, celkem a u každé otázky stav.
 */
export function vyhodnotKviz(kviz, odpovedi) {
  const detail = (kviz || []).map((q, i) => {
    const zvoleno = odpovedi?.[i];
    return { zvoleno, spravne: q.spravne, ok: zvoleno === q.spravne };
  });
  return {
    spravne: detail.filter(d => d.ok).length,
    celkem: detail.length,
    nezodpovezeno: detail.filter(d => d.zvoleno === null || d.zvoleno === undefined).length,
    detail,
  };
}

/** Bezpečně načte postup čtenáře z úložiště (může být prázdné nebo zakázané). */
export function nactiPostup(storage) {
  try {
    const raw = storage?.getItem(KLIC_POSTUP);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** Zapíše do postupu výsledek jednoho modulu a vrátí nový objekt. */
export function zapisPostup(postup, modulId, zmena) {
  const dalsi = { ...(postup || {}) };
  dalsi[modulId] = { ...(dalsi[modulId] || {}), ...zmena };
  return dalsi;
}

/** Kolik modulů má čtenář hotových (kvíz aspoň na 4 z 5). */
export function pocetHotovych(postup, moduly) {
  return (moduly || []).filter(m => jeHotovo(postup, m)).length;
}

/** Je modul hotový (kvíz aspoň na 4 z 5)? */
export function jeHotovo(postup, modul) {
  const p = postup?.[modul.id];
  return !!p && typeof p.kviz === 'number' && p.kviz >= Math.ceil((modul.kviz?.length || 5) * 0.8);
}

/* ---- Certifikát (api/kurz-postup.js) ---- */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Stejná pravidla jako server (api/_kurz.js ocistiJmeno): 2–80 znaků, písmeno, bez < > a řídicích znaků. */
export function ocistiJmeno(s) {
  if (typeof s !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f<>]/.test(s)) return null;
  const j = s.replace(/\s+/g, ' ').trim();
  return j.length >= 2 && j.length <= 80 && /\p{L}/u.test(j) ? j : null;
}

function nactiObjekt(storage, klic) {
  try {
    const raw = storage?.getItem(klic);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Uložený účastník { jmeno, email }, nebo null. */
export function nactiUcastnika(storage) {
  const v = nactiObjekt(storage, KLIC_UCASTNIK);
  const jmeno = ocistiJmeno(v?.jmeno);
  const email = String(v?.email ?? '').trim();
  return jmeno && EMAIL_RE.test(email) ? { jmeno, email } : null;
}

export function nactiCertifikaty(storage) {
  const v = nactiObjekt(storage, KLIC_CERTIFIKATY) || {};
  const moduly = v.moduly && typeof v.moduly === 'object' ? v.moduly : {};
  return { moduly, kurz: typeof v.kurz === 'string' ? v.kurz : null };
}

const jeOdkazCertifikatu = u => typeof u === 'string' && /^https:\/\/[^/]+\/api\/kurz-certifikat\?t=[A-Za-z0-9_.%-]+$/.test(u);

/** Sloučí odkazy z odpovědi serveru do uložených; cizí adresy zahodí. */
export function slucCertifikaty(ulozene, odpoved) {
  const dalsi = { moduly: { ...(ulozene?.moduly || {}) }, kurz: ulozene?.kurz || null };
  for (const [id, url] of Object.entries(odpoved?.certifikaty || {})) if (jeOdkazCertifikatu(url)) dalsi.moduly[id] = url;
  if (jeOdkazCertifikatu(odpoved?.certifikat_kurz)) dalsi.kurz = odpoved.certifikat_kurz;
  return dalsi;
}

/** Moduly hotové dřív bez uložených odpovědí (pro certifikát je nutné kvíz zopakovat). */
export function modulyBezOdpovedi(postup, moduly) {
  return (moduly || []).filter(m => jeHotovo(postup, m) && !Array.isArray(postup[m.id].odpovedi)).map(m => m.id);
}

/**
 * Tělo požadavku na /api/kurz-postup: hlavní modul a všechny ostatní hotové
 * moduly s uloženými odpověďmi (server je ověří znovu a e-mail pošle jen jednou).
 */
export function teloPostupu({ ucastnik, modulId, postup, moduly, souhlas = true, web = '' }) {
  const odpovedi = postup?.[modulId]?.odpovedi;
  const dalsi = (moduly || [])
    .filter(m => m.id !== modulId && jeHotovo(postup, m) && Array.isArray(postup[m.id].odpovedi))
    .map(m => ({ modul: m.id, odpovedi: postup[m.id].odpovedi }));
  return { email: ucastnik.email, jmeno: ucastnik.jmeno, modul: modulId, odpovedi, souhlas, web, dalsi };
}

/** Odhad délky čtení lekce v minutách (220 slov za minutu, aspoň 1). */
export function slovLekce(modul) {
  const text = (modul.lekce || []).flatMap(o => o.odstavce || []).join(' ');
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * Kontrola dat kurzu. Vrací pole chyb (prázdné = v pořádku).
 * `ref` = množiny existujících id: explainers, kauzy, indikatory, clanky.
 */
export function validujKurz(data, ref = {}) {
  const chyby = [];
  const moduly = data?.moduly;
  if (!Array.isArray(moduly) || moduly.length === 0) return ['kurz nemá žádné moduly'];
  const ids = new Set();
  moduly.forEach((m, mi) => {
    const kde = `modul ${m.id || mi + 1}`;
    if (!m.id || !/^[a-z0-9-]+$/.test(m.id)) chyby.push(`${kde}: neplatné id`);
    if (ids.has(m.id)) chyby.push(`${kde}: duplicitní id`);
    ids.add(m.id);
    if (m.cislo !== mi + 1) chyby.push(`${kde}: cislo ${m.cislo} neodpovídá pořadí ${mi + 1}`);
    for (const pole of ['nazev', 'podtitul']) if (!m[pole]) chyby.push(`${kde}: chybí ${pole}`);
    if (!Array.isArray(m.lekce) || m.lekce.length < 3) chyby.push(`${kde}: lekce má méně než 3 oddíly`);

    const zdroje = m.zdroje || [];
    if (zdroje.length < 5) chyby.push(`${kde}: méně než 5 zdrojů`);
    const zdrojIds = new Set();
    for (const z of zdroje) {
      if (!Number.isInteger(z.id)) chyby.push(`${kde}: zdroj bez číselného id`);
      if (zdrojIds.has(z.id)) chyby.push(`${kde}: duplicitní zdroj ${z.id}`);
      zdrojIds.add(z.id);
      if (!/^https?:\/\//.test(z.url || '')) chyby.push(`${kde}: zdroj ${z.id} nemá URL`);
      if (!z.titul) chyby.push(`${kde}: zdroj ${z.id} nemá titul`);
    }

    // Každý odkaz [n] v textu musí mířit na existující zdroj.
    const texty = [
      ...(m.lekce || []).flatMap(o => o.odstavce || []),
      ...(m.kviz || []).map(q => q.vysvetleni || ''),
      m.pripad?.text || '', m.pripad?.lekce || '',
      ...(m.omyly || []).map(o => o.realita || ''),
    ];
    for (const t of texty) {
      for (const [, obsah] of String(t).matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
        for (const c of obsah.split(/\s*,\s*/)) {
          if (!zdrojIds.has(Number(c))) chyby.push(`${kde}: odkaz [${c}] nemá zdroj`);
        }
      }
    }
    for (const k of m.klicova_cisla || []) {
      if (!zdrojIds.has(k.zdroj)) chyby.push(`${kde}: klíčové číslo „${k.hodnota}“ bez zdroje`);
    }
    for (const o of m.omyly || []) {
      if (o.zdroj !== undefined && !zdrojIds.has(o.zdroj)) chyby.push(`${kde}: omyl odkazuje na neexistující zdroj`);
    }

    const kviz = m.kviz || [];
    if (kviz.length !== 5) chyby.push(`${kde}: kvíz nemá 5 otázek`);
    kviz.forEach((q, qi) => {
      if (!Array.isArray(q.moznosti) || q.moznosti.length !== 4) chyby.push(`${kde}: otázka ${qi + 1} nemá 4 možnosti`);
      if (!Number.isInteger(q.spravne) || q.spravne < 0 || q.spravne >= (q.moznosti?.length || 0)) {
        chyby.push(`${kde}: otázka ${qi + 1} má neplatnou správnou odpověď`);
      }
      if (!q.vysvetleni) chyby.push(`${kde}: otázka ${qi + 1} nemá vysvětlení`);
    });

    for (const skupina of ['management', 'urady', 'novinari']) {
      if (!Array.isArray(m.v_praxi?.[skupina]) || m.v_praxi[skupina].length === 0) {
        chyby.push(`${kde}: v_praxi.${skupina} je prázdné`);
      }
    }

    const nav = m.navazujici || {};
    const over = (pole, mnozina, popis) => {
      if (!mnozina) return;
      for (const id of nav[pole] || []) if (!mnozina.has(id)) chyby.push(`${kde}: ${popis} „${id}“ neexistuje`);
    };
    over('explainers', ref.explainers, 'explainer');
    over('kauzy', ref.kauzy, 'kauza');
    over('indikatory', ref.indikatory, 'indikátor');
    over('clanky', ref.clanky, 'článek');
    if (m.pripad?.kauza_id && ref.kauzy && !ref.kauzy.has(m.pripad.kauza_id)) {
      chyby.push(`${kde}: případová kauza „${m.pripad.kauza_id}“ neexistuje`);
    }
  });
  return chyby;
}

// ---- Videa k lekcím (data/kurz-videa.json, soubory ve Vercel Blob) ----

/** Videa jedné lekce v pořadí podle id (L1-a, L1-b, …). `lekce` je pořadí od 1. */
export function videaLekce(manifest, modulId, lekce) {
  return (manifest?.videa || [])
    .filter(v => v.modul === modulId && v.lekce === lekce && /^https:\/\//.test(v.url || ''))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
}

export function delkaVidea(s) {
  const n = Math.max(0, Math.round(Number(s) || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

/** HTML jednoho videa: přehrávač bez přednačtení, popisek a textový přepis komentáře. */
export function videoHtml(v) {
  const prepis = (v.prepis || []).map(p => `<p>${escapeHtml(p)}</p>`).join('');
  return `<figure class="kur-video">
      <video controls preload="none" playsinline${v.poster ? ` poster="${escapeHtml(v.poster)}"` : ''} src="${escapeHtml(v.url)}"></video>
      <figcaption><strong>${escapeHtml(v.nazev)}</strong> · ${delkaVidea(v.delka_s)}</figcaption>
      ${prepis ? `<details class="kur-video-prepis"><summary>Přepis komentáře</summary>${prepis}</details>` : ''}
    </figure>`;
}
