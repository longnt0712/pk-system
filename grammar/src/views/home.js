import { BANDS, groupedTopics, SCHOOL_COLLECTION } from '../content.js';
import { esc, inline, plain } from '../markup.js';
import { searchTopics } from '../search.js';
import { topbar } from './layout.js';

function topicCard(topic, school) {
  const filter = school ? topic.grade : topic.band;
  const units = school ? 'Unit' : 'bài học';
  const review = topic.status === 'can-duyet' ? '<span class="badge-review">Cần duyệt</span>' : '';
  const level = topic.level ? `<p class="tc-level">${esc(topic.level)}</p>` : '';
  const subtitle = topic.subtitle ? `<p class="tc-sub">${inline(topic.subtitle)}</p>` : '';
  return `<li data-topic-filter="${esc(filter)}"><a class="topic-card" href="#/${encodeURIComponent(topic.id)}">
    <div class="tc-top">${level}${review}</div>
    <h3 class="tc-title">${inline(topic.title)}</h3>
    ${subtitle}
    <ul class="tc-parts" aria-label="Số bài"><li class="tone-bl">${topic.parts.length} ${units}</li></ul>
    <span class="tc-go" aria-hidden="true">Vào học →</span>
  </a></li>`;
}

export function renderHome(school) {
  const groups = groupedTopics(school);
  const grades = [...new Set(groups.flatMap((group) => group.topics.map((topic) => topic.grade)).filter(Boolean))].sort((a, b) => a - b);
  const filterLabel = school ? 'Khối lớp' : 'Mức độ';
  const options = school ? grades.map((grade) => [grade, `Lớp ${grade}`]) : Object.entries(BANDS);
  const body = groups.length
    ? groups.map((group) => `<section class="group">
        <h2 class="group-title">${esc(group.name)}<span class="group-count">${group.topics.length} chuyên đề</span></h2>
        <ul class="topic-grid">${group.topics.map((topic) => topicCard(topic, school)).join('')}</ul>
      </section>`).join('')
    : '<p class="empty">Chưa có chuyên đề nào. Thêm một file .yaml vào thư mục content/ để bắt đầu.</p>';
  return `${topbar()}
  <main class="home" id="main">
    <section class="home-hero">
      <p class="eyebrow">IELTS Room · Ngữ pháp</p>
      <h1 class="home-title">Ngữ pháp tiếng Anh</h1>
      <p class="home-lead">${school ? 'Học theo từng Unit từ lớp 1 đến lớp 12.' : 'Học từ cấu trúc câu cơ bản đến các mẫu nâng cao, với ví dụ có bản dịch và bài tự kiểm tra.'}</p>
    </section>
    <nav class="home-collections" aria-label="Bộ tài liệu">
      <a class="btn" href="#/"${school ? '' : ' aria-current="page"'}>Ngữ pháp tổng quát</a>
      <a class="btn" href="#/${SCHOOL_COLLECTION}"${school ? ' aria-current="page"' : ''}>Global Success lớp 1–12</a>
    </nav>
    <div class="home-filters">
      <label>Tìm chuyên đề<input type="search" data-topic-search placeholder="Ví dụ: since, too, would rather"></label>
      <label>${filterLabel}<select data-topic-level><option value="">${school ? 'Tất cả lớp' : 'Tất cả mức độ'}</option>${options.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
    </div>
    <section data-search-results aria-label="Kết quả tìm kiếm" hidden></section>
    <div data-topic-list>${body}</div>
  </main>`;
}

export function mountHome(root, school) {
  const input = root.querySelector('[data-topic-search]');
  const levelFilter = root.querySelector('[data-topic-level]');
  const groups = root.querySelector('[data-topic-list]');
  const results = root.querySelector('[data-search-results]');
  function update() {
    const query = input.value.trim(), filter = levelFilter.value;
    results.hidden = !query;
    groups.hidden = !!query;
    if (query) {
      const matches = searchTopics(query, { school, filter });
      const linked = matches.map(({ title, topic, id }) => `<li><a href="#/${encodeURIComponent(topic.id)}${id ? `/${encodeURIComponent(id)}` : ''}">
        <strong>${esc(plain(title))}</strong><span>${esc(plain(topic.title))}</span></a></li>`).join('');
      results.innerHTML = linked ? `<p role="status" class="result-count">${matches.length} kết quả</p><ul class="search-results">${linked}</ul>`
        : '<p class="empty" role="status">Chưa tìm thấy mục phù hợp.</p>';
      return;
    }
    for (const group of groups.querySelectorAll('.group')) {
      const cards = [...group.querySelectorAll('[data-topic-filter]')];
      cards.forEach((card) => { card.hidden = !!filter && card.dataset.topicFilter !== filter; });
      const count = cards.filter((card) => !card.hidden).length;
      group.hidden = !count;
      group.querySelector('.group-count').textContent = `${count} chuyên đề`;
    }
  }
  input.addEventListener('input', update);
  levelFilter.addEventListener('change', update);
  return () => { input.removeEventListener('input', update); levelFilter.removeEventListener('change', update); };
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
