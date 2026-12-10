// Stránka přepisu jednoho čísla Týdenního monitoringu zdravotních hrozeb MZd
// (zprava-mzd-*.html, generuje scripts/build-zpravy-mzd.js). Obsah je statický;
// tady se jen dokreslí navigace, datum a patička.
import './analytics.js';
import { renderModuleNav, renderMastheadDate, renderFooter, injectScrollToTop } from './page-shared.js';

if (typeof window !== 'undefined') {
  renderModuleNav('ochrana-zdravi');
  renderMastheadDate();
  renderFooter();
  injectScrollToTop();
}
