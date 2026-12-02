import Reveal from 'reveal.js';
import Notes from 'reveal.js/plugin/notes';
import 'reveal.js/reveal.css';
import '../styles/presentation.css';
import { outline } from '../content.js';
import { renderBlock } from '../blocks.js';
import { esc, inline, paragraphs, plain } from '../markup.js';

const itemKeys = { 'verb-groups': 'groups', compare: 'rows' };
const fragments = {
  'verb-groups': '.vg', chips: '.chips li, .ex', examples: '.ex', structures: '.st, .st .ex',
  cards: '.chips li, .card, .card .ex', compare: 'tbody tr', quiz: '.qz, .qz-answer', text: '.prose > p, .text-list li'
};

function blockSlides(block) {
  const key = itemKeys[block.type] || 'items';
  const values = block[key] || [];
  const pageCount = Math.max(1, Math.ceil(values.length / 5));
  if (pageCount === 1) { return [{ block, offset: 0 }]; }
  const chunkSize = Math.ceil(values.length / pageCount);
  return Array.from({ length: pageCount }, (_, index) => {
    const offset = index * chunkSize;
    return {
      offset,
      block: { ...block, [key]: values.slice(offset, offset + chunkSize),
        lead: index === 0 ? block.lead : '',
        text: index === 0 ? block.text : '',
        chips: index === 0 ? block.chips : [], examples: index === 0 ? block.examples : [],
        note: index === pageCount - 1 ? block.note : null }
    };
  });
}

function partHeading(entry) {
  return `<div class="deck-part-heading">
    <span class="deck-part-number" data-id="part-number">${esc(entry.label.number)}</span>
    <div><p class="deck-part-label">${esc(entry.label.text)}</p>
      <h2 data-id="part-title">${inline(entry.part.title)}</h2></div>
  </div>`;
}

function slides(topic) {
  const parts = outline(topic);
  const route = parts.map((entry) => `<li class="fragment"><span>${esc(entry.label.number)}</span>${inline(entry.part.title)}</li>`).join('');
  const content = parts.map((entry) => {
    const shared = `data-auto-animate data-auto-animate-id="${esc(entry.id)}"`;
    const divider = `<section class="deck-divider tone-${entry.tone}" id="${esc(entry.id)}" ${shared} data-background-color="#0F1226">
      ${partHeading(entry)}${entry.part.intro ? `<p class="deck-intro fragment">${inline(entry.part.intro)}</p>` : ''}</section>`;
    return divider + entry.blocks.map((item) => blockSlides(item.block).map(({ block, offset }, index) => {
      const id = index ? `${item.id}~${index + 1}` : item.id;
      const modifier = block.type === 'structures' && block.items.length > 2 ? ' deck-columns'
        : ['structures', 'quiz'].includes(block.type) && block.items.length <= 2 ? ' deck-spacious' : '';
      const showTitle = plain(block.title) !== plain(entry.part.title);
      return `<section class="deck-lesson tone-${entry.tone}${modifier}" id="${esc(id)}" data-block-type="${esc(block.type)}" ${shared}>
        ${partHeading(entry)}${renderBlock(block, `${id}-content`, { presentation: true, offset, showTitle })}
        ${block.teacher ? `<aside class="notes">${paragraphs(block.teacher)}</aside>` : ''}
      </section>`;
    }).join('')).join('');
  }).join('');
  return `<section id="bia" class="deck-cover" data-background-color="#0F1226">
      <p class="deck-context">${esc(topic.level || topic.group)}</p><h1>${inline(topic.title)}</h1>
      ${topic.subtitle ? `<p>${inline(topic.subtitle)}</p>` : ''}
      ${topic.status === 'can-duyet' ? '<p class="deck-review">Bản thảo cần duyệt</p>' : ''}
    </section>
    <section id="lo-trinh" class="deck-roadmap"><h2>Lộ trình</h2><ol>${route}</ol></section>
    ${content}
    <section id="ket-thuc" class="deck-cover" data-background-color="#0F1226"><h2>Tổng kết</h2>
      <p>${inline(topic.tip || topic.summary || topic.title)}</p></section>`;
}

export function mountPresentation(root, topic, slideId, sectionId) {
  const base = `#/${encodeURIComponent(topic.id)}`;
  const printUrl = new URL(window.location.href);
  const printing = printUrl.searchParams.has('print-pdf');
  printUrl.searchParams.set('print-pdf', '1');
  printUrl.hash = `${base}/trinh-chieu`;
  const readSection = slideId && !['bia', 'lo-trinh', 'ket-thuc'].includes(slideId) ? slideId.split('~')[0] : sectionId;
  const readHash = `${base}${readSection ? `/${encodeURIComponent(readSection)}` : ''}`;
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete('print-pdf');
  cleanUrl.hash = readHash;
  const readUrl = printing ? cleanUrl.href : readHash;
  root.innerHTML = `<main class="presentation-view" aria-label="Trình chiếu ${esc(plain(topic.title))}">
    <header class="presentation-toolbar">
      <a class="btn" href="${esc(readUrl)}">← Chế độ Đọc</a>
      ${printing ? '<button type="button" class="btn" data-print>In hoặc lưu PDF</button>' : `
        <button type="button" class="btn" data-fullscreen>Toàn màn hình</button>
        <button type="button" class="btn" data-notes>Ghi chú giảng dạy</button>
        <a class="btn" href="${esc(printUrl.href)}" target="_blank" rel="noopener">In / lưu PDF</a>`}
    </header>
    <div class="reveal grammar-deck"><div class="slides">${slides(topic)}</div></div>
  </main>`;
  const page = root.querySelector('.presentation-view');
  const element = root.querySelector('.grammar-deck');
  for (const slide of element.querySelectorAll('[data-block-type]')) {
    const selector = fragments[slide.dataset.blockType];
    if (selector) { slide.querySelectorAll(selector).forEach((item) => item.classList.add('fragment')); }
    slide.querySelector('.note')?.classList.add('fragment');
  }
  document.documentElement.classList.add('is-presenting');
  const fullscreen = () => {
    if (document.fullscreenElement) { document.exitFullscreen?.().catch(() => {}); }
    else { page.requestFullscreen?.().catch(() => {}); }
  };
  const deck = new Reveal(element, {
    width: 1920, height: 1080, margin: 0.04, embedded: true, hash: false, history: false,
    transition: 'fade', progress: true, slideNumber: 'c/t', controlsTutorial: false,
    pdfSeparateFragments: false, pdfMaxPagesPerSlide: 1, plugins: [Notes], keyboard: { 70: fullscreen }
  });
  let closed = false;
  function updateUrl(event) {
    if (!printing && !closed && event.currentSlide?.id) {
      history.replaceState(null, '', `${base}/trinh-chieu/${encodeURIComponent(event.currentSlide.id)}`);
    }
  }
  deck.on('slidechanged', updateUrl);
  deck.initialize().then(() => {
    if (closed) { deck.destroy(); return; }
    const requested = slideId && element.querySelector(`#${CSS.escape(slideId)}`);
    if (requested) { deck.slide(deck.getIndices(requested).h); }
    updateUrl({ currentSlide: deck.getCurrentSlide() });
  });
  page.querySelector('[data-fullscreen]')?.addEventListener('click', fullscreen);
  page.querySelector('[data-notes]')?.addEventListener('click', () => deck.getPlugin('notes')?.open());
  page.querySelector('[data-print]')?.addEventListener('click', () => window.print());
  return () => {
    closed = true;
    deck.off('slidechanged', updateUrl);
    if (deck.isReady()) { deck.destroy(); }
    if (document.fullscreenElement === page) { document.exitFullscreen?.().catch(() => {}); }
    document.documentElement.classList.remove('is-presenting');
  };
}
