// Text helpers shared by every view.
// Marking rules used in all topic files:
//   [[...]]  orange: first focus (e.g. to V)
//   {{...}}  blue:   second focus (e.g. bare V)
//   __...__  bold underline (e.g. V-ing)
//   ___ (3+ underscores) is a blank to fill in.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

export function inline(value) {
  return esc(value)
    .replace(/_{3,}/g, '<span class="blank"><span class="sr-only">chỗ trống</span></span>')
    .replace(/\[\[(.+?)\]\]/g, '<mark class="hl hl-or">$1</mark>')
    .replace(/\{\{(.+?)\}\}/g, '<mark class="hl hl-bl">$1</mark>')
    .replace(/__(.+?)__/g, '<u class="hl-u">$1</u>');
}

// Text without marks, for the table of contents, page titles and search.
export function plain(value) {
  return String(value ?? '').replace(/\[\[|\]\]|\{\{|\}\}/g, '').replace(/__(.+?)__/g, '$1');
}

export function slugify(value) {
  return plain(value)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Paragraphs separated by a blank line.
export function paragraphs(value, className = '') {
  const cls = className ? ` class="${className}"` : '';
  return String(value ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p${cls}>${inline(p)}</p>`).join('');
}
