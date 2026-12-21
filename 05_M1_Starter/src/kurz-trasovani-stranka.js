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
// ?ladeni: přístup ke stavu pro kontrolu v prohlížeči a 3D i na pomalém zařízení
const ladeni = new URLSearchParams(location.search).has('ladeni');
const hra = wireTrasovani(obsah, { drz3d: ladeni });
if (ladeni) window.__trasovani = hra;
