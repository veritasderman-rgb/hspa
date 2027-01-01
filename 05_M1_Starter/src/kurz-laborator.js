// Samostatná stránka laboratoří kurzu (kurz-laborator.html?lab=<id>).
// Laboratoře jsou zapojené v lekcích; tahle stránka je druhý vstup (odkaz ze závěru hry,
// sdílení): noindex, není v navigaci ani v sitemapě. Bez parametru ukáže rozcestník.

import './analytics.js';
import { renderModuleNav, renderMastheadDate, renderFooter } from './page-shared.js';
import { escapeHtml } from './kurz-engine.js';
import { LABORATORE } from './kurz-lab-engine.js';
import { labHtml, wireLab } from './kurz-lab.js';

function init() {
  renderModuleNav('explainers', { popups: 'manual' });
  renderMastheadDate();
  renderFooter();
  const obsah = document.getElementById('kurLabObsah');
  const id = new URLSearchParams(location.search).get('lab');
  if (id && LABORATORE[id]) {
    document.title = `${LABORATORE[id].nazev} · Kurz · Skóre zdravotnictví`;
    obsah.innerHTML = `
      <p class="kur-kicker"><a href="kurz.html">Kurz: Jak funguje české zdravotnictví</a> · <a href="kurz-laborator.html">Laboratoře</a></p>
      <h1 class="kur-h1">${escapeHtml(LABORATORE[id].nazev)}</h1>
      ${labHtml(id)}`;
    // Název už nese nadpis stránky, v bloku zůstává jen pro čtečky.
    obsah.querySelector('.kur-lab').classList.add('kur-lab--sama');
    // Hra na vlastní stránce (LABORATORE[id].stranka) tu má jen blok s odkazem.
    if (!LABORATORE[id].stranka) wireLab(obsah, id, { hned: true });
    return;
  }
  obsah.innerHTML = `
    <p class="kur-kicker"><a href="kurz.html">Kurz: Jak funguje české zdravotnictví</a></p>
    <h1 class="kur-h1">Laboratoře kurzu</h1>
    <p class="kur-perex">Místa, kde si věci z modulu o nákazách vyzkoušíte vlastní rukou. Jsou nepovinné, postup se ukládá jen ve vašem prohlížeči a na certifikát nemají vliv.</p>
    <ul class="kur-lab-rozcestnik">
      ${Object.entries(LABORATORE).map(([k, l]) => `<li><a href="${l.stranka ? escapeHtml(l.stranka) : `kurz-laborator.html?lab=${escapeHtml(k)}`}"><strong>${escapeHtml(l.nazev)}</strong><span>${escapeHtml(l.popis)} Asi ${l.minut} minut.</span></a></li>`).join('')}
    </ul>`;
}

init();
