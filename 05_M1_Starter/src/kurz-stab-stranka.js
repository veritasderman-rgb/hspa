// Samostatná stránka hry Krizový štáb (kurz-stab.html). Dočasný vstup, dokud
// hru nevkládá blok „Laboratoř“ v lekci (src/kurz-lab.js): stránka je noindex
// a není v navigaci ani v sitemapě.

import './analytics.js';
import { renderModuleNav, renderMastheadDate, renderFooter } from './page-shared.js';
import { escapeHtml } from './kurz-engine.js';
import { STAB } from './kurz-stab-registrace.js';

async function init() {
  renderModuleNav('explainers', { popups: 'manual' });
  renderMastheadDate();
  renderFooter();
  const obsah = document.getElementById('kurStabObsah');
  document.title = `${STAB.meta.nazev} · Kurz · HSPA Monitor`;
  obsah.innerHTML = `
    <p class="kur-kicker"><a href="kurz.html">Kurz: Jak funguje české zdravotnictví</a> · <a href="kurz.html?m=${escapeHtml(STAB.meta.modul)}">Jak stát hlídá nákazy</a></p>
    <h1 class="kur-h1">${escapeHtml(STAB.meta.nazev)}</h1>
    <p class="kur-perex">${escapeHtml(STAB.meta.popis)} Laboratoř je nepovinná, zabere asi ${STAB.meta.minut} minut a na certifikát nemá vliv. Postup se ukládá jen ve vašem prohlížeči.</p>
    <section class="kur-stab-blok" data-lab="${escapeHtml(STAB.id)}" aria-label="${escapeHtml(STAB.meta.nazev)}">
      <div data-lab-plocha><p class="kur-nacitani">Načítám hru…</p></div>
    </section>`;
  try {
    const m = await STAB.nacti();
    await m.spust(obsah.querySelector('[data-lab-plocha]'), {}, { id: STAB.id });
  } catch (e) {
    console.error(e);
    obsah.querySelector('[data-lab-plocha]').innerHTML = '<p class="kur-chyba" role="alert">Hru se nepodařilo načíst. Zkuste stránku obnovit.</p>';
  }
}

init();
