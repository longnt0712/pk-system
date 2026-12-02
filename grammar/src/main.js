import './styles/tokens.css';
import './styles/base.css';
import './styles/read.css';
import { findTopic } from './content.js';
import { plain } from './markup.js';
import { renderHome, renderNotFound } from './views/home.js';
import { mountTopic, renderTopic } from './views/topic.js';

// Addresses: #/ = topic list, #/<topic-id> = a topic, #/<topic-id>/<section> = a section of it.
const app = document.getElementById('app');
const SITE = 'Ngữ pháp · IELTS Room';
let cleanup = null;

function route() {
  const [id = '', section = ''] = location.hash.replace(/^#\/?/, '').split('/').map((s) => decodeURIComponent(s));
  return { id, section };
}

function render() {
  if (cleanup) { cleanup(); cleanup = null; }
  const { id, section } = route();
  if (!id) {
    app.innerHTML = renderHome();
    document.title = `Ngữ pháp tiếng Anh · IELTS Room`;
    window.scrollTo(0, 0);
    return;
  }
  const topic = findTopic(id);
  if (!topic) {
    app.innerHTML = renderNotFound(id);
    document.title = `Không tìm thấy · ${SITE}`;
    window.scrollTo(0, 0);
    return;
  }
  app.innerHTML = renderTopic(topic);
  document.title = `${plain(topic.title)} · ${SITE}`;
  cleanup = mountTopic(app, topic, section);
}

window.addEventListener('hashchange', render);
render();
