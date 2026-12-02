import { esc } from '../markup.js';
import schoolLogo from '../assets/school-logo.jpg';

const storageKey = 'ieltsroom-grammar-theme';
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');
let savedTheme;
try { savedTheme = localStorage.getItem(storageKey); } catch { /* Storage is optional. */ }
document.documentElement.dataset.theme = savedTheme === 'dark' || (!savedTheme && prefersDark.matches) ? 'dark' : 'light';

export function syncThemeButton(root) {
  const button = root.querySelector('[data-theme-toggle]');
  if (!button) { return; }
  const dark = document.documentElement.dataset.theme === 'dark';
  button.textContent = dark ? 'Giao diện sáng' : 'Giao diện tối';
  button.setAttribute('aria-pressed', String(dark));
  button.onclick = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(storageKey, next); } catch { /* The current page can still switch. */ }
    syncThemeButton(root);
  };
}

// Shared top bar: the school logo goes back to ieltsroom.com, "Ngữ pháp" goes to the topic list.
export function topbar(current = '') {
  const crumb = current ? `<span class="crumb-sep" aria-hidden="true">/</span><span class="crumb-current">${esc(current)}</span>` : '';
  return `<header class="topbar">
    <div class="topbar-inner">
      <a class="brand-home" href="https://ieltsroom.com/" title="Về trang IELTS Room">
        <img class="brand-logo" src="${schoolLogo}" alt="" width="34" height="34">
        <span class="brand-school">SAINT PAUL ACADEMY</span>
      </a>
      <span class="crumb-sep" aria-hidden="true">/</span>
      <a class="brand-app" href="#/">Ngữ pháp</a>
      ${crumb}
      <button type="button" class="btn theme-toggle" data-theme-toggle>Giao diện tối</button>
    </div>
  </header>`;
}
