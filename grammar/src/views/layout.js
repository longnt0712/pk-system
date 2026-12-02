import { esc } from '../markup.js';

// Shared top bar: the school logo goes back to ieltsroom.com, "Ngữ pháp" goes to the topic list.
export function topbar(current = '') {
  const crumb = current ? `<span class="crumb-sep" aria-hidden="true">/</span><span class="crumb-current">${esc(current)}</span>` : '';
  return `<header class="topbar">
    <div class="topbar-inner">
      <a class="brand-home" href="/" title="Về trang IELTS Room">
        <img class="brand-logo" src="/assets/images/troop.jpg" alt="" width="34" height="34" onerror="this.hidden=true">
        <span class="brand-school">SAINT PAUL ACADEMY</span>
      </a>
      <span class="crumb-sep" aria-hidden="true">/</span>
      <a class="brand-app" href="#/">Ngữ pháp</a>
      ${crumb}
    </div>
  </header>`;
}
