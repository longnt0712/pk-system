import { esc, inline, paragraphs } from './markup.js';

// Shared block markup. Teacher notes are attached separately to slides.

const COLUMN_TONES = ['or', 'bl', 'ink'];

function head(block, showTitle) {
  const lead = block.lead ? `<p class="block-lead">${inline(block.lead)}</p>` : '';
  const title = showTitle ? `<h3 class="block-title">${inline(block.title)}</h3>` : '';
  return title || lead ? `<header class="block-head">${title}${lead}</header>` : '';
}

export function note(value) {
  if (!value) { return ''; }
  const label = typeof value === 'string' ? 'Lưu ý' : (value.label || 'Lưu ý');
  const text = typeof value === 'string' ? value : value.text;
  return `<aside class="note"><p class="note-label">${esc(label)}</p><div class="note-text">${paragraphs(text)}</div></aside>`;
}

function example(item) {
  if (!item || !item.en) { return ''; }
  const vi = item.vi ? `<p class="ex-vi">${inline(item.vi)}</p>` : '';
  return `<div class="ex"><p class="ex-en">${inline(item.en)}</p>${vi}</div>`;
}

function examples(list) {
  if (!Array.isArray(list) || !list.length) { return ''; }
  return `<div class="ex-list">${list.map(example).join('')}</div>`;
}

function formula(value) {
  return value ? `<p class="formula">${inline(value)}</p>` : '';
}

function chips(list) {
  if (!Array.isArray(list) || !list.length) { return ''; }
  return `<ul class="chips">${list.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`;
}

const renderers = {
  'verb-groups'(block) {
    const groups = (block.groups || []).map((group) => {
      const verbs = (group.verbs || []).map((verb) => {
        const v = typeof verb === 'string' ? { en: verb } : verb;
        return `<li><span class="vg-en">${inline(v.en)}</span><span class="vg-vi">${inline(v.vi || '')}</span></li>`;
      }).join('');
      return `<section class="vg"><h4 class="vg-label">${inline(group.label)}</h4><ul class="vg-list">${verbs}</ul></section>`;
    }).join('');
    return `<div class="vg-grid">${groups}</div>`;
  },

  examples(block) {
    return examples(block.items);
  },

  chips(block) {
    return chips(block.items) + examples(block.examples);
  },

  structures(block, { offset }) {
    const items = (block.items || []).map((item, i) => {
      const hint = item.hint ? `<p class="st-hint">${inline(item.hint)}</p>` : '';
      return `<li class="st"><span class="st-num" aria-hidden="true">${String(offset + i + 1).padStart(2, '0')}</span>`
        + `<div class="st-body">${formula(item.formula)}${hint}${example(item)}</div></li>`;
    }).join('');
    return `<ol class="st-list">${items}</ol>`;
  },

  cards(block) {
    const cards = (block.items || []).map((item) => {
      const label = item.label ? `<p class="card-label">${inline(item.label)}</p>` : '';
      return `<li class="card">${label}${formula(item.formula)}${example(item)}</li>`;
    }).join('');
    return chips(block.chips) + `<ul class="card-grid">${cards}</ul>`;
  },

  compare(block) {
    const columns = block.columns || [];
    const tone = (i) => `tone-${COLUMN_TONES[i % COLUMN_TONES.length]}`;
    const headRow = columns.map((c, i) => `<th scope="col" class="${tone(i)}">${inline(c)}</th>`).join('');
    const rows = (block.rows || []).map((row) => `<tr>${row.map((cell, i) =>
      `<td class="${tone(i)}"><span class="cmp-col">${inline(columns[i] || '')}</span>${inline(cell)}</td>`).join('')}</tr>`).join('');
    return `<table class="cmp" style="--cols:${Math.max(columns.length, 1)}"><thead><tr>${headRow}</tr></thead><tbody>${rows}</tbody></table>`;
  },

  quiz(block, { id, presentation, offset }) {
    const items = (block.items || []).map((item, index) => {
      const answers = Array.isArray(item.answer) ? item.answer : [item.answer];
      const answer = inline(answers.join(' / '));
      const question = `<p class="qz-q">${inline(item.q)}</p>`;
      if (presentation) { return `<li class="qz">${question}<p class="qz-answer">${answer}</p></li>`; }
      const inputId = `${id}-dap-an-${index + 1}`;
      return `<li class="qz">${question}
        <form class="qz-form" data-quiz data-answers="${esc(JSON.stringify(answers))}">
          <label class="sr-only" for="${esc(inputId)}">Đáp án câu ${index + 1}</label>
          <input id="${esc(inputId)}" name="answer" placeholder="Nhập đáp án" autocomplete="off" spellcheck="false" autocapitalize="off" aria-describedby="${esc(`${inputId}-ket-qua`)}">
          <button class="btn" type="submit">Kiểm tra</button>
          <p class="qz-feedback" id="${esc(`${inputId}-ket-qua`)}" role="status"></p>
        </form>
        <details class="qz-ans"><summary>Xem đáp án</summary><p>${answer}</p></details></li>`;
    }).join('');
    return `<ol class="quiz" style="--question-offset:${offset}">${items}</ol>`;
  },

  text(block) {
    const list = Array.isArray(block.items) && block.items.length
      ? `<ul class="text-list">${block.items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>` : '';
    return `<div class="prose">${paragraphs(block.text)}${list}</div>`;
  }
};

export function renderBlock(block, id, { presentation = false, offset = 0, showTitle = true } = {}) {
  const render = renderers[block.type];
  const body = render
    ? render(block, { id, presentation, offset })
    : `<p class="block-unknown">Chưa hỗ trợ loại block «${esc(block.type)}». Các loại dùng được: ${Object.keys(renderers).join(', ')}.</p>`;
  return `<article class="block block--${esc(block.type || 'unknown')}" id="${esc(id)}" data-section>${head(block, showTitle)}${body}${note(block.note)}</article>`;
}
