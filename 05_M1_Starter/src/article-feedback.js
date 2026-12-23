// Otázka „Našli jste, co jste hledali?" pod článkem (clanek-*.html).
// Posílá jen ano/ne a adresu článku (událost nasli_jste), žádný text.
// Idempotentní; mimo stránku článku neudělá nic.

import { trackEvent } from './analytics-event.js';

export function enhanceArticleFeedback() {
  if (typeof document === 'undefined') return;
  const article = document.querySelector('article.article-page');
  if (!article || document.getElementById('articleFeedback')) return;

  const box = document.createElement('section');
  box.id = 'articleFeedback';
  box.className = 'article-feedback';
  box.setAttribute('aria-labelledby', 'articleFeedbackQ');
  box.innerHTML = `
    <span class="article-feedback-q" id="articleFeedbackQ">Našli jste, co jste hledali?</span>
    <span class="article-feedback-btns">
      <button type="button" class="article-feedback-btn" data-odpoved="ano">Ano</button>
      <button type="button" class="article-feedback-btn" data-odpoved="ne">Ne</button>
    </span>
    <span class="article-feedback-stav" role="status" aria-live="polite" tabindex="-1"></span>`;
  article.appendChild(box);

  box.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-odpoved]');
    if (!btn) return;
    const { odpoved } = btn.dataset;
    trackEvent('nasli_jste', { odpoved, stranka: location.pathname });
    const stav = box.querySelector('.article-feedback-stav');
    stav.innerHTML = odpoved === 'ano'
      ? 'Děkujeme.'
      : 'Děkujeme. Zkuste <a href="clanky.html">hledání ve všech článcích</a>.';
    box.querySelector('.article-feedback-btns').remove();
    stav.focus({ preventScroll: true });
  });
}
