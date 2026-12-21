// Samostatná stránka hry Trasování (kurz-trasovani.html). Dočasný vstup, dokud hra není
// zapojená v lekci: stránka je noindex a není v navigaci ani v sitemapě.
import './analytics.js';
import { renderModuleNav, renderMastheadDate, renderFooter } from './page-shared.js';
import { trasovaniHtml, wireTrasovani } from './kurz-trasovani.js';

renderModuleNav('explainers', { popups: 'manual' });
renderMastheadDate();
renderFooter();
const obsah = document.getElementById('ktrObsah');
obsah.innerHTML = trasovaniHtml();
const hra = wireTrasovani(obsah);
// pro kontrolu v prohlížeči a testy výkonu
if (new URLSearchParams(location.search).has('ladeni')) window.__trasovani = hra;
