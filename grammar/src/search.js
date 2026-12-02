import { outline, topics } from './content.js';
import { plain } from './markup.js';

function normalise(value) {
  return plain(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function searchableText(value) {
  if (typeof value === 'string') { return value; }
  if (Array.isArray(value)) { return value.map(searchableText).join(' '); }
  if (!value || typeof value !== 'object') { return ''; }
  return Object.entries(value).filter(([key]) => key !== 'teacher' && key !== 'answer')
    .map(([, child]) => searchableText(child)).join(' ');
}

const index = topics.flatMap((topic) => {
  const pages = [{ topic, title: topic.title, id: '', data: [topic.title, topic.subtitle, topic.summary, topic.level, topic.group] }];
  for (const part of outline(topic)) {
    pages.push({ topic, title: part.part.title, id: part.id, data: [part.part.title, part.part.label, part.part.intro] });
    for (const entry of part.blocks) {
      pages.push({ topic, title: entry.block.title, id: entry.id, data: entry.block });
    }
  }
  return pages.map(({ data, ...page }) => ({ ...page, text: normalise(searchableText(data)), heading: normalise(page.title) }));
});

export function searchTopics(query, grade) {
  const phrase = normalise(query);
  const tokens = phrase ? phrase.split(' ') : [];
  if (!tokens.length) { return []; }
  return index.filter((entry) => (!grade || entry.topic.grade === grade) && tokens.every((word) => entry.text.split(' ').includes(word)))
    .map((entry) => ({ ...entry, score: (entry.heading.includes(phrase) ? 2 : 0) + (entry.text.includes(phrase) ? 1 : 0) }))
    .sort((a, b) => b.score - a.score || Number(Boolean(b.id)) - Number(Boolean(a.id)) || (a.topic.grade || 0) - (b.topic.grade || 0));
}
