import { isSchoolTopic, outline, SCHOOL_COLLECTION } from '../content.js';
import { renderBlock } from '../blocks.js';
import { esc, inline, plain } from '../markup.js';
import { topbar } from './layout.js';

function hero(topic) {
  const eyebrow = [topic.group, topic.level].filter(Boolean).map(esc).join(' · ');
  const review = topic.status === 'can-duyet'
    ? '<p class="badge-review">Nội dung cần duyệt: giáo viên chưa kiểm tra xong.</p>' : '';
  return `<section class="hero">
    ${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ''}
    <h1 class="hero-title">${inline(topic.title)}</h1>
    ${topic.subtitle ? `<p class="hero-sub">${inline(topic.subtitle)}</p>` : ''}
    ${review}
    ${topic.summary ? `<p class="hero-summary">${inline(topic.summary)}</p>` : ''}
    ${topic.tip ? `<p class="tip"><span class="tip-label">Mẹo</span>${inline(topic.tip)}</p>` : ''}
    <a class="btn btn-accent hero-present" href="#/${encodeURIComponent(topic.id)}/trinh-chieu">Trình chiếu</a>
  </section>`;
}

function toc(topic, parts) {
  const items = parts.map((p) => {
    const blocks = p.blocks.map((b) =>
      `<li><a href="#/${encodeURIComponent(topic.id)}/${b.id}" data-target="${b.id}" data-label="${esc(plain(b.block.title))}">${esc(plain(b.block.title))}</a></li>`).join('');
    return `<li class="toc-part tone-${p.tone}">
      <a class="toc-part-link" href="#/${encodeURIComponent(topic.id)}/${p.id}" data-target="${p.id}" data-label="${esc(plain(p.part.title))}">
        <span class="toc-num">${esc(p.label.number)}</span><span>${esc(plain(p.part.title))}</span>
      </a>
      ${blocks ? `<ol class="toc-blocks">${blocks}</ol>` : ''}
    </li>`;
  }).join('');
  return `<nav class="toc" aria-label="Mục lục chuyên đề">
    <button class="toc-toggle" type="button" aria-expanded="false" aria-controls="toc-body">
      <span class="toc-toggle-label">Mục lục</span><span class="toc-toggle-current" data-toc-current></span>
      <svg class="toc-chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <div class="toc-body" id="toc-body">
      <p class="toc-title">Mục lục</p>
      <ol class="toc-parts">${items}</ol>
    </div>
  </nav>`;
}

function part(p, topic) {
  const intro = p.part.intro ? `<p class="part-intro">${inline(p.part.intro)}</p>` : '';
  return `<section class="part tone-${p.tone}" aria-labelledby="${p.id}-title">
    <header class="part-head" id="${p.id}" data-section>
      <p class="part-num" aria-hidden="true">${esc(p.label.number)}</p>
      <div class="part-text">
        <p class="part-label">${esc(p.part.label || '')}</p>
        <h2 class="part-title" id="${p.id}-title">${inline(p.part.title)}</h2>
        ${intro}
        <a class="part-present" href="#/${encodeURIComponent(topic.id)}/trinh-chieu/${encodeURIComponent(p.id)}">Chiếu mục này</a>
      </div>
    </header>
    ${p.blocks.map((b) => renderBlock(b.block, b.id)).join('')}
  </section>`;
}

export function renderTopic(topic) {
  const parts = outline(topic);
  const sources = (topic.sources || []).map(({ title, url }) =>
    `<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a></li>`).join('');
  return `${topbar(plain(topic.title))}
  <div class="topic-layout">
    ${toc(topic, parts)}
    <main class="topic-main" id="main">
      ${hero(topic)}
      ${parts.map((entry) => part(entry, topic)).join('')}
      ${sources ? `<section class="block topic-sources"><h2>Nguồn đối chiếu</h2><ul>${sources}</ul></section>` : ''}
      <footer class="topic-end"><a class="btn" href="#/${isSchoolTopic(topic) ? SCHOOL_COLLECTION : ''}">← Các chuyên đề khác</a></footer>
    </main>
  </div>`;
}

// Contents list behaviour: jump to a section, highlight where the reader is, fold away on phones.
export function mountTopic(root, topic, sectionId) {
  const nav = root.querySelector('.toc');
  const toggle = root.querySelector('.toc-toggle');
  const current = root.querySelector('[data-toc-current]');
  const links = [...root.querySelectorAll('.toc a[data-target]')];
  const sections = [...root.querySelectorAll('[data-section]')];
  const partEls = [...root.querySelectorAll('.part')];
  const tocParts = [...root.querySelectorAll('.toc-part')];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const offset = () => {
    const bar = root.querySelector('.topbar');
    const tocBar = toggle && getComputedStyle(toggle).display !== 'none' ? toggle.offsetHeight : 0;
    return (bar ? bar.offsetHeight : 0) + tocBar + 16;
  };
  const setOpen = (open) => {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  const jump = (id, smooth) => {
    const el = id && root.querySelector(`#${CSS.escape(id)}`);
    if (!el) { return false; }
    const top = el.getBoundingClientRect().top + window.scrollY - offset() + 8;
    window.scrollTo({ top: Math.max(top, 0), behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
    return true;
  };

  let frame = 0;
  const spy = () => {
    frame = 0;
    const line = offset();
    let active = sections[0];
    for (const section of sections) {
      if (section.getBoundingClientRect().top - line <= 0) { active = section; } else { break; }
    }
    const id = active && active.id;
    let label = '';
    for (const link of links) {
      const on = link.dataset.target === id;
      link.classList.toggle('is-active', on);
      if (on) { label = link.dataset.label || ''; }
    }
    const partOf = active && active.closest('.part');
    tocParts.forEach((li, i) => li.classList.toggle('is-current', !!partOf && partEls[i] === partOf));
    if (current) { current.textContent = label; }
  };
  const onScroll = () => { if (!frame) { frame = requestAnimationFrame(spy); } };

  const onClick = (event) => {
    const link = event.target.closest('a[data-target]');
    if (!link || !nav.contains(link)) { return; }
    event.preventDefault();
    setOpen(false);
    if (jump(link.dataset.target, true)) {
      history.replaceState(null, '', `#/${encodeURIComponent(topic.id)}/${link.dataset.target}`);
    }
  };
  const onToggle = () => setOpen(!nav.classList.contains('is-open'));
  const onKey = (event) => { if (event.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); } };
  const normalise = (value) => plain(value).normalize('NFC').trim().replace(/\s+/g, ' ').replace(/[’‘]/g, "'").toLowerCase();
  const onAnswer = (event) => {
    const form = event.target.closest('[data-quiz]');
    if (!form) { return; }
    event.preventDefault();
    const input = form.elements.answer;
    const feedback = form.querySelector('.qz-feedback');
    const value = normalise(input.value);
    const result = !value ? 'empty' : JSON.parse(form.dataset.answers).some((answer) => normalise(answer) === value) ? 'correct' : 'incorrect';
    feedback.dataset.result = result;
    feedback.textContent = { empty: 'Nhập đáp án trước khi kiểm tra.', correct: 'Chính xác!', incorrect: 'Chưa đúng. Em thử lại nhé.' }[result];
    if (result !== 'correct') { input.focus(); }
  };

  nav.addEventListener('click', onClick);
  root.addEventListener('submit', onAnswer);
  toggle.addEventListener('click', onToggle);
  document.addEventListener('keydown', onKey);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  // Open at the requested section (a shared link), otherwise at the top.
  requestAnimationFrame(() => {
    if (!jump(sectionId, false)) { window.scrollTo(0, 0); }
    spy();
  });
  // Web fonts change heights after they load; land on the section again.
  if (sectionId && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (root.contains(nav)) { jump(sectionId, false); } });
  }

  return () => {
    if (frame) { cancelAnimationFrame(frame); }
    document.removeEventListener('keydown', onKey);
    root.removeEventListener('submit', onAnswer);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
  };
}
