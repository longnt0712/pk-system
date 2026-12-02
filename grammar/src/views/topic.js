import { ALL_LESSONS, groupedTopics, isSchoolTopic, outline, SCHOOL_COLLECTION } from '../content.js';
import { renderBlock } from '../blocks.js';
import { esc, inline, plain } from '../markup.js';
import { rememberLesson, topicProgress } from '../progress.js';
import { topbar } from './layout.js';

const href = (topic, section = '') => `#/${encodeURIComponent(topic.id)}${section ? `/${section}` : ''}`;
const libraryHref = (topic) => isSchoolTopic(topic) ? `#/${SCHOOL_COLLECTION}` : '#/';

function selectLesson(parts, sectionId, saved) {
  const requested = parts.find((part) => part.id === sectionId || part.blocks.some((entry) => entry.id === sectionId));
  return requested || parts.find((part) => part.id === saved.lastLesson) || parts[0];
}

function reviewLabel(topic) {
  return topic.status === 'can-duyet' ? '<span class="badge-review">Cần duyệt</span>' : '';
}

function toc(topic, parts, active, saved, showAll) {
  const done = parts.filter((part) => saved.completed.has(part.id)).length;
  const items = parts.map((part) => `<li class="toc-part tone-${part.tone}">
    <a class="toc-part-link" href="${href(topic, part.id)}" data-target="${part.id}"${part === active && !showAll ? ' aria-current="page"' : ''}>
      <span class="toc-num">${esc(part.label.number)}</span><span>${inline(part.part.title)}</span>
      <span class="toc-check" data-lesson-check="${part.id}"${saved.completed.has(part.id) ? '' : ' hidden'} aria-label="Đã học">✓</span>
    </a>
  </li>`).join('');
  return `<nav class="toc" aria-label="Mục lục chuyên đề">
    <button class="toc-toggle" type="button" aria-expanded="false" aria-controls="toc-body">
      <span>Mục lục</span><span class="toc-toggle-current">${showAll ? 'Tất cả bài' : esc(plain(active.part.title))}</span>
      <span class="toc-chevron" aria-hidden="true">⌄</span>
    </button>
    <div class="toc-body" id="toc-body">
      <div class="toc-overview">
        <p class="toc-title">Mục lục</p>
        <p class="toc-progress-label"><span data-progress-text>Đã học ${done}/${parts.length} bài</span></p>
        <progress class="study-progress" value="${done}" max="${parts.length}" data-topic-progress aria-label="Tiến độ chuyên đề"></progress>
      </div>
      <ol class="toc-parts">${items}</ol>
      <div class="toc-tools">
        ${showAll ? `<a href="${href(topic, active.id)}">Học từng bài</a>` : `<a href="${href(topic, ALL_LESSONS)}">Xem cả chuyên đề</a>`}
        <a href="${href(topic, 'trinh-chieu')}">Chiếu cả chuyên đề</a>
      </div>
    </div>
  </nav>`;
}

function readingBlocks(part) {
  return part.blocks.map(({ block, id }) => {
    if (block.type === 'quiz') { return renderBlock({ ...block, title: 'Tự kiểm tra' }, id); }
    if (block.title === part.part.title) { return renderBlock({ ...block, title: 'Công thức và ví dụ' }, id); }
    return renderBlock(block, id);
  }).join('');
}

function lessonFooter(topic, current, parts, completed) {
  const previous = parts[current.index - 1];
  const next = parts[current.index + 1];
  const following = !next && !isSchoolTopic(topic)
    ? groupedTopics(false).flatMap((group) => group.topics).filter((entry) => entry.band === topic.band) : [];
  const followingTopic = following[following.indexOf(topic) + 1];
  const nextHref = next ? href(topic, next.id) : followingTopic ? href(followingTopic) : libraryHref(topic);
  const nextTitle = next ? inline(next.part.title) : followingTopic ? inline(followingTopic.title) : 'Về thư viện chuyên đề';
  return `<footer class="lesson-footer">
    ${previous ? `<a class="btn lesson-previous" href="${href(topic, previous.id)}">← Bài trước</a>` : ''}
    <button type="button" class="btn lesson-complete" data-complete-lesson aria-pressed="${completed}">${completed ? '✓ Đã học' : 'Đánh dấu đã học'}</button>
    <a class="lesson-next" href="${nextHref}">
      <span>${next ? 'Bài tiếp theo' : followingTopic ? 'Chuyên đề tiếp theo' : 'Tiếp tục học'}</span>
      <strong>${nextTitle}</strong><span class="lesson-next-arrow" aria-hidden="true">→</span>
    </a>
  </footer>`;
}

function readingLesson(topic, current, parts, saved, showAll) {
  const intro = current.part.intro ? `<p class="part-intro">${inline(current.part.intro)}</p>` : '';
  const exercises = current.blocks.filter(({ block }) => block.type === 'quiz');
  const questionCount = exercises.reduce((count, { block }) => count + block.items.length, 0);
  const heading = showAll ? 'h2' : 'h1';
  return `<section class="part tone-${current.tone}" data-lesson-id="${current.id}" aria-labelledby="${current.id}-title">
    <header class="reader-head" id="${current.id}">
      <div class="reader-meta">
        <p>${showAll ? '' : `${inline(topic.title)} <span aria-hidden="true">·</span> `}${esc(current.part.label || `Bài ${current.index + 1}`)}</p>
        ${showAll ? '' : reviewLabel(topic)}
      </div>
      <${heading} class="reader-title" id="${current.id}-title"${showAll ? '' : ' tabindex="-1"'}>${inline(current.part.title)}</${heading}>
      ${intro}
      <div class="reader-actions">
        <a class="btn study-secondary part-present" href="${href(topic, `trinh-chieu/${current.id}`)}">Chiếu mục này</a>
        ${exercises.length ? `<a class="btn study-secondary" href="${href(topic, exercises[0].id)}" data-jump="${exercises[0].id}">Làm ${questionCount} câu luyện tập</a>` : ''}
      </div>
    </header>
    ${readingBlocks(current)}
    ${showAll ? '' : lessonFooter(topic, current, parts, saved.completed.has(current.id))}
  </section>`;
}

export function renderTopic(topic, sectionId) {
  const parts = outline(topic);
  const saved = topicProgress(topic.id);
  const current = selectLesson(parts, sectionId, saved);
  const showAll = sectionId === ALL_LESSONS;
  const sources = (topic.sources || []).map(({ title, url }) =>
    `<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a></li>`).join('');
  return `${topbar(plain(topic.title))}
  <div class="topic-layout" ${showAll ? 'data-all-lessons' : `data-current-lesson="${current.id}"`}>
    ${toc(topic, parts, current, saved, showAll)}
    <main class="topic-main" id="main">
      ${showAll ? `<header class="hero">
        <h1 class="hero-title" tabindex="-1">${inline(topic.title)}</h1>
        ${reviewLabel(topic)}
        ${topic.subtitle ? `<p class="hero-sub">${inline(topic.subtitle)}</p>` : ''}
        ${topic.summary ? `<p class="hero-summary">${inline(topic.summary)}</p>` : ''}
      </header>` : ''}
      ${(showAll ? parts : [current]).map((entry) => readingLesson(topic, entry, parts, saved, showAll)).join('')}
      ${topic.tip ? `<aside class="tip"><span class="tip-label">Mẹo</span><span>${inline(topic.tip)}</span></aside>` : ''}
      ${sources ? `<details class="topic-sources"><summary>Nguồn đối chiếu</summary><ul>${sources}</ul></details>` : ''}
      <nav class="topic-end" aria-label="Về thư viện">
        <a class="btn study-secondary" href="${libraryHref(topic)}">← Thư viện chuyên đề</a>
        ${showAll ? '' : `<a class="topic-full-link" href="${href(topic, ALL_LESSONS)}">Xem cả chuyên đề</a>`}
      </nav>
    </main>
  </div>`;
}

function normalise(value) {
  return plain(value).normalize('NFC').trim().replace(/\s+/g, ' ').replace(/[’‘]/g, "'").toLowerCase();
}

export function mountTopic(root, topic, sectionId) {
  const nav = root.querySelector('.toc');
  const toggle = nav.querySelector('.toc-toggle');
  const layout = root.querySelector('.topic-layout');
  const lessonId = layout.dataset.currentLesson;
  const showAll = layout.hasAttribute('data-all-lessons');
  const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (lessonId) { rememberLesson(topic.id, lessonId); }

  const setOpen = (open) => {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  const jump = (id, smooth) => {
    const element = id && root.querySelector(`#${CSS.escape(id)}`);
    if (!element) { return false; }
    element.scrollIntoView({ block: 'start', behavior: smooth && motion ? 'smooth' : 'auto' });
    return true;
  };
  const updateCompletion = (id, isComplete) => {
    const done = rememberLesson(topic.id, id, isComplete);
    const checks = Array.from(nav.querySelectorAll('[data-lesson-check]'));
    for (const check of checks) { check.hidden = !done.has(check.dataset.lessonCheck); }
    const count = checks.filter((check) => !check.hidden).length;
    nav.querySelector('[data-topic-progress]').value = count;
    nav.querySelector('[data-progress-text]').textContent = `Đã học ${count}/${checks.length} bài`;
    const button = root.querySelector('[data-complete-lesson]');
    if (button) {
      button.setAttribute('aria-pressed', String(done.has(lessonId)));
      button.textContent = done.has(lessonId) ? '✓ Đã học' : 'Đánh dấu đã học';
    }
  };
  const onClick = (event) => {
    if (event.target.closest('.toc-toggle')) {
      setOpen(!nav.classList.contains('is-open'));
      return;
    }
    const completed = event.target.closest('[data-complete-lesson]');
    if (completed) {
      updateCompletion(lessonId, completed.getAttribute('aria-pressed') !== 'true');
      return;
    }
    const link = event.target.closest('a[data-target], a[data-jump]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
    setOpen(false);
    if (!showAll && link.dataset.target) { return; }
    if (jump(link.dataset.jump || link.dataset.target, true)) {
      event.preventDefault();
      if (!showAll) { history.replaceState(null, '', link.href); }
    }
  };
  const onKey = (event) => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
  };
  const onAnswer = (event) => {
    const form = event.target.closest('[data-quiz]');
    if (!form) { return; }
    event.preventDefault();
    const input = form.elements.answer;
    const feedback = form.querySelector('.qz-feedback');
    const value = normalise(input.value);
    const result = !value ? 'empty' : JSON.parse(form.dataset.answers).some((answer) => normalise(answer) === value) ? 'correct' : 'incorrect';
    form.dataset.result = result;
    feedback.dataset.result = result;
    const part = form.closest('[data-lesson-id]');
    const forms = Array.from(part.querySelectorAll('[data-quiz]'));
    const allCorrect = forms.every((entry) => entry.dataset.result === 'correct');
    feedback.textContent = allCorrect ? 'Chính xác! Bạn đã hoàn thành bài luyện tập.'
      : { empty: 'Nhập đáp án trước khi kiểm tra.', correct: 'Chính xác!', incorrect: 'Chưa đúng. Em thử lại nhé.' }[result];
    if (allCorrect) { updateCompletion(part.dataset.lessonId, true); }
    if (result !== 'correct') { input.focus(); }
  };

  root.addEventListener('click', onClick);
  root.addEventListener('submit', onAnswer);
  document.addEventListener('keydown', onKey);

  const initialScroll = requestAnimationFrame(() => {
    if (showAll || sectionId === lessonId || !jump(sectionId, false)) { window.scrollTo(0, 0); }
  });
  return () => {
    cancelAnimationFrame(initialScroll);
    document.removeEventListener('keydown', onKey);
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onAnswer);
  };
}
