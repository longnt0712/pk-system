import { isSchoolTopic, outline, topics } from './content.js';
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

function indexTopic(topic) {
  const pages = [{ topic, title: topic.title, id: '', data: [topic.title, topic.subtitle, topic.summary, topic.level, topic.group, topic.keywords] }];
  for (const part of outline(topic)) {
    const partData = [part.part.title, part.part.label, part.part.intro];
    pages.push({ topic, title: part.part.title, id: part.id, data: partData });
    for (const entry of part.blocks) {
      if (entry.block.title === part.part.title) { partData.push(entry.block); }
      else { pages.push({ topic, title: entry.block.title, id: entry.id, data: entry.block }); }
    }
  }
  return pages.map(({ data, ...page }) => {
    const text = normalise(searchableText(data));
    return { ...page, text, words: new Set(text.split(' ')), heading: normalise(page.title) };
  });
}

let index;

export function searchTopics(query, { school, filter }) {
  const phrase = normalise(query);
  const tokens = phrase ? phrase.split(' ') : [];
  if (!tokens.length) { return []; }
  index ||= topics.flatMap(indexTopic);
  return index.filter(({ topic, words }) => isSchoolTopic(topic) === school
      && (!filter || String(school ? topic.grade : topic.band) === filter)
      && tokens.every((word) => words.has(word)))
    .map((entry) => ({ ...entry, score: (entry.heading.includes(phrase) ? 2 : 0) + (entry.text.includes(phrase) ? 1 : 0) }))
    .sort((a, b) => b.score - a.score || Number(Boolean(b.id)) - Number(Boolean(a.id)) || (a.topic.grade || 0) - (b.topic.grade || 0));
}
