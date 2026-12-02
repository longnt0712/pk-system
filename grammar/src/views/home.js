import { groupedTopics, partTone } from '../content.js';
import { esc, inline } from '../markup.js';
import { topbar } from './layout.js';

function topicCard(topic) {
  const parts = (topic.parts || []).map((part) =>
    `<li class="tone-${partTone(part)}">${esc(part.label || part.title)}</li>`).join('');
  const review = topic.status === 'can-duyet' ? '<span class="badge-review">Cần duyệt</span>' : '';
  const level = topic.level ? `<p class="tc-level">${esc(topic.level)}</p>` : '';
  const subtitle = topic.subtitle ? `<p class="tc-sub">${inline(topic.subtitle)}</p>` : '';
  return `<li><a class="topic-card" href="#/${encodeURIComponent(topic.id)}">
    <div class="tc-top">${level}${review}</div>
    <h3 class="tc-title">${inline(topic.title)}</h3>
    ${subtitle}
    ${parts ? `<ul class="tc-parts" aria-label="Các phần">${parts}</ul>` : ''}
    <span class="tc-go" aria-hidden="true">Vào học →</span>
  </a></li>`;
}

export function renderHome() {
  const groups = groupedTopics();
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
    ${body}
  </main>`;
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
