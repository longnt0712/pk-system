import './styles/tokens.css';
import './styles/base.css';
import './styles/read.css';
import './styles/study.css';
import { findTopic, SCHOOL_COLLECTION } from './content.js';
import { plain } from './markup.js';
import { mountHome, renderHome, renderNotFound } from './views/home.js';
import { mountTopic, renderTopic } from './views/topic.js';
import { syncThemeButton } from './views/layout.js';

// Reading: #/topic/section. Presentation: #/topic/trinh-chieu/slide.
const app = document.getElementById('app');
const SITE = 'Ngữ pháp · IELTS Room';
let cleanup = null;
let navigation = 0;
let previousSection = '';
let previousTopic = '';

function route() {
  try {
    const [id = '', section = '', slide = ''] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    return { id, section, slide };
  } catch { return { id: location.hash }; }
}

async function render() {
  const request = ++navigation;
  const focusReading = app.contains(document.activeElement);
  if (cleanup) { cleanup(); cleanup = null; }
  const { id, section, slide } = route();
  if (!id || id === SCHOOL_COLLECTION) {
    const school = id === SCHOOL_COLLECTION;
    app.innerHTML = renderHome(school);
    cleanup = mountHome(app, school);
    syncThemeButton(app);
    document.title = `Ngữ pháp tiếng Anh · IELTS Room`;
    window.scrollTo(0, 0);
    return;
  }
  const topic = findTopic(id);
  if (!topic) {
    app.innerHTML = renderNotFound(id);
    syncThemeButton(app);
    document.title = `Không tìm thấy · ${SITE}`;
    window.scrollTo(0, 0);
    return;
  }
  if (section === 'trinh-chieu') {
    try {
      const { mountPresentation } = await import('./views/presentation.js');
      if (request !== navigation) { return; }
      cleanup = mountPresentation(app, topic, slide, previousTopic === id ? previousSection : '');
      document.title = `Trình chiếu ${plain(topic.title)} · ${SITE}`;
    } catch (error) {
      if (request !== navigation) { return; }
      app.innerHTML = '<main class="home"><p class="empty" role="alert">Chưa mở được chế độ trình chiếu.</p><a class="btn" href="#/">Về danh sách chuyên đề</a></main>';
      console.error(error);
    }
    return;
  }
  previousTopic = id;
  previousSection = section;
  app.innerHTML = renderTopic(topic, section);
  syncThemeButton(app);
  const heading = app.querySelector('.topic-main h1');
  if (focusReading) { heading.focus({ preventScroll: true }); }
  document.title = `${heading.textContent} · ${SITE}`;
  cleanup = mountTopic(app, topic, section);
}

window.addEventListener('hashchange', render);
render();
