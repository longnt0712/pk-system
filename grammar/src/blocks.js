import { esc, inline, paragraphs } from './markup.js';

// Read-mode rendering for each block type. `teacher` notes are for the speaker view only and are not shown here.

const COLUMN_TONES = ['or', 'bl', 'ink'];

function head(block) {
  const lead = block.lead ? `<p class="block-lead">${inline(block.lead)}</p>` : '';
  return `<header class="block-head"><h3 class="block-title">${inline(block.title)}</h3>${lead}</header>`;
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

  structures(block) {
    const items = (block.items || []).map((item, i) => {
      const hint = item.hint ? `<p class="st-hint">${inline(item.hint)}</p>` : '';
      return `<li class="st"><span class="st-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>`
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

  quiz(block) {
    const items = (block.items || []).map((item) => {
      const answer = Array.isArray(item.answer) ? item.answer.join(' / ') : item.answer;
      return `<li class="qz"><p class="qz-q">${inline(item.q)}</p>`
        + `<details class="qz-ans"><summary>Xem đáp án</summary><p>${inline(answer)}</p></details></li>`;
    }).join('');
    return `<ol class="quiz">${items}</ol>`;
  },

  text(block) {
    const list = Array.isArray(block.items) && block.items.length
      ? `<ul class="text-list">${block.items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>` : '';
    return `<div class="prose">${paragraphs(block.text)}${list}</div>`;
  }
};

export function renderBlock(block, id) {
  const render = renderers[block.type];
  const body = render
    ? render(block)
    : `<p class="block-unknown">Chưa hỗ trợ loại block «${esc(block.type)}». Các loại dùng được: ${Object.keys(renderers).join(', ')}.</p>`;
  return `<article class="block block--${esc(block.type || 'unknown')}" id="${esc(id)}" data-section>${head(block)}${body}${note(block.note)}</article>`;
}
