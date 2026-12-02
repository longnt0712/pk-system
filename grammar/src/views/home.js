import { BANDS, groupedTopics, outline, SCHOOL_COLLECTION } from '../content.js';
import { esc, inline, plain } from '../markup.js';
import { latestTopic, readProgress, topicProgress } from '../progress.js';
import { searchTopics } from '../search.js';
import { topbar } from './layout.js';
import studyDesk from '../assets/study-desk.webp';
import studyDeskSmall from '../assets/study-desk-small.webp';

function topicCard(topic, school, progress) {
  const filter = school ? topic.grade : topic.band;
  const units = school ? 'Unit' : 'bài học';
  const review = topic.status === 'can-duyet' ? '<span class="badge-review">Cần duyệt</span>' : '';
  const level = topic.level ? `<p class="tc-level">${esc(topic.level)}</p>` : '';
  const subtitle = topic.subtitle ? `<p class="tc-sub">${inline(topic.subtitle)}</p>` : '';
  const saved = topicProgress(topic.id, progress);
  const completed = outline(topic).filter((part) => saved.completed.has(part.id)).length;
  return `<li data-topic-filter="${esc(filter)}"><a class="topic-card" data-band="${esc(topic.band || '')}" href="#/${encodeURIComponent(topic.id)}">
    <div class="tc-top">${level}${review}</div>
    <h3 class="tc-title">${inline(topic.title)}</h3>
    ${subtitle}
    <div class="tc-foot">
      <span>${completed ? `Đã học ${completed}/${topic.parts.length} bài` : `${topic.parts.length} ${units}`}</span>
      <span class="tc-go" aria-hidden="true">→</span>
    </div>
    ${completed ? `<progress class="study-progress" value="${completed}" max="${topic.parts.length}" aria-label="Tiến độ chuyên đề"></progress>` : ''}
  </a></li>`;
}

function homeHero(school, groups, progress) {
  const topics = groups.flatMap((group) => group.topics);
  const recent = latestTopic(topics, progress);
  const parts = recent ? outline(recent.topic) : [];
  const last = parts.find((part) => part.id === recent?.saved.lastLesson);
  const next = last && recent.saved.completed.has(last.id)
    ? [...parts.slice(last.index + 1), ...parts.slice(0, last.index)].find((part) => !recent.saved.completed.has(part.id)) : null;
  const lesson = next || last;
  const href = lesson ? `#/${encodeURIComponent(recent.topic.id)}/${lesson.id}` : topics[0] ? `#/${encodeURIComponent(topics[0].id)}` : '';
  const label = lesson ? (next || !recent.saved.completed.has(lesson.id) ? 'Học tiếp' : 'Ôn lại bài') : 'Bắt đầu học';
  return `<section class="home-hero study-hero">
    <div class="study-hero-copy">
      <h1 class="home-title">${school ? 'Global Success' : 'Ngữ pháp tiếng Anh'}</h1>
      <p class="home-lead">${school ? 'Tìm bài theo khối lớp và Unit, từ lớp 1 đến lớp 12.'
        : 'Hiểu cấu trúc qua ví dụ ngắn, tự kiểm tra và học tiếp từng bài.'}</p>
      ${lesson ? `<p class="study-resume">${next ? 'Bài tiếp theo' : label === 'Học tiếp' ? 'Bài đang học' : 'Bài đã học'} · <strong>${esc(plain(recent.topic.title))}</strong>
        <span>${esc(plain(lesson.part.title))}</span></p>` : ''}
      <div class="study-hero-actions">
        ${href && (!school || lesson) ? `<a class="btn study-primary" href="${href}">${label} <span aria-hidden="true">→</span></a>` : ''}
        <button type="button" class="btn study-secondary" data-browse-catalog>${school ? 'Chọn lớp' : 'Khám phá chuyên đề'}</button>
      </div>
    </div>
    <div class="study-hero-image"><img src="${studyDesk}" srcset="${studyDeskSmall} 520w, ${studyDesk} 1000w"
      sizes="(max-width: 719px) calc(100vw - 32px), (max-width: 1240px) 50vw, 592px"
      width="1000" height="500" alt="" decoding="async"></div>
  </section>`;
}

export function renderHome(school) {
  const groups = groupedTopics(school);
  const progress = readProgress();
  const grades = [...new Set(groups.flatMap((group) => group.topics.map((topic) => topic.grade)).filter(Boolean))].sort((a, b) => a - b);
  const filterLabel = school ? 'Khối lớp' : 'Mức độ';
  const options = school ? grades.map((grade) => [grade, `Lớp ${grade}`]) : Object.entries(BANDS);
  const body = groups.length
    ? groups.map((group) => `<section class="group" data-topic-group="${esc(group.name)}">
        <h2 class="group-title">${esc(group.name)}<span class="group-count">${group.topics.length} chuyên đề</span></h2>
        <ul class="topic-grid">${group.topics.map((topic) => topicCard(topic, school, progress)).join('')}</ul>
      </section>`).join('')
    : '<p class="empty">Chưa có chuyên đề nào.</p>';
  return `${topbar()}
  <main class="home" id="main">
    ${homeHero(school, groups, progress)}
    <section class="study-catalog" aria-labelledby="catalog-heading">
      <header class="study-catalog-header">
        <h2 id="catalog-heading" tabindex="-1">Thư viện chuyên đề</h2>
        <nav class="home-collections" aria-label="Bộ tài liệu">
          <a class="btn" href="#/"${school ? '' : ' aria-current="page"'}>Ngữ pháp tổng quát</a>
          <a class="btn" href="#/${SCHOOL_COLLECTION}"${school ? ' aria-current="page"' : ''}>Global Success lớp 1–12</a>
        </nav>
      </header>
      <div class="home-filters">
        <label>Tìm chuyên đề<input type="search" data-topic-search placeholder="Ví dụ: đảo ngữ, since, would rather"></label>
        ${groups.length > 1 ? `<label>Nhóm chủ đề<select data-topic-area><option value="">Tất cả nhóm</option>${groups.map(({ name }) => `<option>${esc(name)}</option>`).join('')}</select></label>` : ''}
        <label>${filterLabel}<select data-topic-level><option value="">${school ? 'Tất cả lớp' : 'Tất cả mức độ'}</option>${options.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
      </div>
      <section data-search-results aria-label="Kết quả tìm kiếm" hidden></section>
      <div data-topic-list>${body}</div>
      <p class="empty" data-no-topics role="status" hidden>Chưa có chuyên đề phù hợp với bộ lọc.</p>
    </section>
  </main>`;
}

export function mountHome(root, school) {
  const input = root.querySelector('[data-topic-search]');
  const levelFilter = root.querySelector('[data-topic-level]');
  const areaFilter = root.querySelector('[data-topic-area]');
  const browse = root.querySelector('[data-browse-catalog]');
  const groups = root.querySelector('[data-topic-list]');
  const results = root.querySelector('[data-search-results]');
  const empty = root.querySelector('[data-no-topics]');
  function update() {
    const query = input.value.trim(), filter = levelFilter.value, area = areaFilter?.value;
    results.hidden = !query;
    groups.hidden = !!query;
    empty.hidden = true;
    if (query) {
      const matches = searchTopics(query, { school, filter }).filter(({ topic }) => !area || topic.group === area);
      const linked = matches.map(({ title, topic, id }) => `<li><a href="#/${encodeURIComponent(topic.id)}${id ? `/${encodeURIComponent(id)}` : ''}">
        <strong>${esc(plain(title))}</strong><span>${esc(plain(topic.title))}</span></a></li>`).join('');
      results.innerHTML = linked ? `<p role="status" class="result-count">${matches.length} kết quả</p><ul class="search-results">${linked}</ul>`
        : '<p class="empty" role="status">Chưa tìm thấy mục phù hợp.</p>';
      return;
    }
    let hasVisibleGroups = false;
    for (const group of groups.querySelectorAll('.group')) {
      const cards = [...group.querySelectorAll('[data-topic-filter]')];
      cards.forEach((card) => { card.hidden = !!filter && card.dataset.topicFilter !== filter; });
      const count = cards.filter((card) => !card.hidden).length;
      group.hidden = !count || (!!area && group.dataset.topicGroup !== area);
      hasVisibleGroups ||= !group.hidden;
      group.querySelector('.group-count').textContent = `${count} chuyên đề`;
    }
    empty.hidden = hasVisibleGroups;
  }
  const onBrowse = () => {
    const catalog = root.querySelector('#catalog-heading');
    catalog.focus({ preventScroll: true });
    catalog.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  browse.addEventListener('click', onBrowse);
  input.addEventListener('input', update);
  levelFilter.addEventListener('change', update);
  areaFilter?.addEventListener('change', update);
  return () => {
    browse.removeEventListener('click', onBrowse);
    input.removeEventListener('input', update);
    levelFilter.removeEventListener('change', update);
    areaFilter?.removeEventListener('change', update);
  };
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
