import { groupedTopics, partTone } from '../content.js';
import { esc, inline, plain } from '../markup.js';
import { searchTopics } from '../search.js';
import { topbar } from './layout.js';

function topicCard(topic) {
  const parts = topic.grade
    ? `<li class="tone-bl">${topic.parts.length} Unit</li>`
    : (topic.parts || []).map((part) => `<li class="tone-${partTone(part)}">${esc(part.label || part.title)}</li>`).join('');
  const review = topic.status === 'can-duyet' ? '<span class="badge-review">Cần duyệt</span>' : '';
  const level = topic.level ? `<p class="tc-level">${esc(topic.level)}</p>` : '';
  const subtitle = topic.subtitle ? `<p class="tc-sub">${inline(topic.subtitle)}</p>` : '';
  return `<li data-topic-grade="${topic.grade || ''}"><a class="topic-card" href="#/${encodeURIComponent(topic.id)}">
    <div class="tc-top">${level}${review}</div>
    <h3 class="tc-title">${inline(topic.title)}</h3>
    ${subtitle}
    ${parts ? `<ul class="tc-parts" aria-label="Các phần">${parts}</ul>` : ''}
    <span class="tc-go" aria-hidden="true">Vào học →</span>
  </a></li>`;
}

export function renderHome() {
  const groups = groupedTopics();
  const grades = [...new Set(groups.flatMap((group) => group.topics.map((topic) => topic.grade)).filter(Boolean))].sort((a, b) => a - b);
  const body = groups.length
    ? groups.map((group) => `<section class="group">
        <h2 class="group-title">${esc(group.name)}<span class="group-count">${group.topics.length} chuyên đề</span></h2>
        <ul class="topic-grid">${group.topics.map(topicCard).join('')}</ul>
      </section>`).join('')
    : '<p class="empty">Chưa có chuyên đề nào. Thêm một file .yaml vào thư mục content/ để bắt đầu.</p>';
  return `${topbar()}
  <main class="home" id="main">
    <section class="home-hero">
      <p class="eyebrow">IELTS Room · Ngữ pháp</p>
      <h1 class="home-title">Ngữ pháp tiếng Anh</h1>
      <p class="home-lead">Ôn lý thuyết theo từng chuyên đề: công thức, ví dụ có dịch, bảng đối chiếu và bài tự kiểm tra.</p>
    </section>
    <div class="home-filters">
      <label>Tìm chuyên đề<input type="search" data-topic-search placeholder="Ví dụ: since, too, would rather"></label>
      ${grades.length ? `<label>Khối lớp<select data-grade-filter><option value="">Tất cả lớp</option>${grades.map((grade) => `<option value="${grade}">Lớp ${grade}</option>`).join('')}</select></label>` : ''}
    </div>
    <section data-search-results aria-label="Kết quả tìm kiếm" hidden></section>
    <div data-topic-list>${body}</div>
  </main>`;
}

export function mountHome(root) {
  const input = root.querySelector('[data-topic-search]');
  const gradeFilter = root.querySelector('[data-grade-filter]');
  const groups = root.querySelector('[data-topic-list]');
  const results = root.querySelector('[data-search-results]');
  function update() {
    const query = input.value.trim(), grade = Number(gradeFilter?.value) || 0;
    results.hidden = !query;
    groups.hidden = !!query;
    if (query) {
      const matches = searchTopics(query, grade);
      const linked = matches.map(({ title, topic, id }) => `<li><a href="#/${encodeURIComponent(topic.id)}${id ? `/${encodeURIComponent(id)}` : ''}">
        <strong>${esc(plain(title))}</strong><span>${esc(plain(topic.title))}</span></a></li>`).join('');
      results.innerHTML = linked ? `<p role="status" class="result-count">${matches.length} kết quả</p><ul class="search-results">${linked}</ul>`
        : '<p class="empty" role="status">Chưa tìm thấy mục phù hợp.</p>';
      return;
    }
    for (const group of groups.querySelectorAll('.group')) {
      const cards = [...group.querySelectorAll('[data-topic-grade]')];
      cards.forEach((card) => { card.hidden = !!grade && Number(card.dataset.topicGrade) !== grade; });
      const count = cards.filter((card) => !card.hidden).length;
      group.hidden = !count;
      group.querySelector('.group-count').textContent = `${count} chuyên đề`;
    }
  }
  input.addEventListener('input', update);
  gradeFilter?.addEventListener('change', update);
  return () => { input.removeEventListener('input', update); gradeFilter?.removeEventListener('change', update); };
}

export function renderNotFound(id) {
  return `${topbar()}
  <main class="home" id="main">
    <section class="home-hero">
      <p class="eyebrow">Không tìm thấy</p>
      <h1 class="home-title">Chưa có chuyên đề này</h1>
      <p class="home-lead">Đường dẫn «${esc(id)}» không khớp với chuyên đề nào.</p>
      <p><a class="btn" href="#/">← Xem danh sách chuyên đề</a></p>
    </section>
  </main>`;
}
