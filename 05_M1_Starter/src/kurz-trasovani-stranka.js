// Samostatná stránka hry Trasování (kurz-trasovani.html): 3D město potřebuje šířku, proto hra
// neběží v lekci. Vede na ni blok „Laboratoř“ v lekci 3 modulu Jak stát hlídá nákazy
// (LABORATORE v src/kurz-lab-engine.js) a odkaz pod městem modulu Ochrana veřejného zdraví
// (data/kurz-mesto.json, pole hra). Stránka je noindex a není v navigaci ani v sitemapě.
// Kód hry i three.js se načítají jen tady; úvodní stránka kurzu je nestahuje.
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
