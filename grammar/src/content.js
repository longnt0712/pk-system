import { plain, slugify } from './markup.js';

// Every topic file in content/. Files starting with "_" (e.g. _mau.yaml, the template) are not published.
const files = import.meta.glob(['../content/*.{yaml,yml}', '!../content/_*.{yaml,yml}'], { eager: true, import: 'default' });

// Groups on the home page, in this order. A group appears only when it has a topic; unknown groups go last.
export const GROUP_ORDER = [
  'Cấu trúc câu & câu hỏi',
  'Từ loại & cụm danh từ',
  'Tính từ, trạng từ & so sánh',
  'Giới từ & cụm động từ',
  'Thì',
  'Động từ khuyết thiếu',
  'Động từ nguyên mẫu & V-ing',
  'Câu bị động',
  'Câu điều kiện',
  'Mệnh đề & liên từ',
  'Mệnh đề quan hệ',
  'Câu tường thuật',
  'Nhấn mạnh & liên kết văn bản',
  'Cấu tạo từ & văn phong',
  'Global Success'
];

export const SCHOOL_COLLECTION = 'global-success';
export const ALL_LESSONS = 'tat-ca';
export const BANDS = { 'nen-tang': 'Nền tảng', 'trung-cap': 'Trung cấp', 'nang-cao': 'Nâng cao' };
const TONES = { cam: 'or', xanh: 'bl', toi: 'ink' };

export const topics = Object.entries(files)
  .map(([path, data]) => ({ ...data, file: path.split('/').pop() }))
  .filter((topic) => topic && topic.id)
  .sort((a, b) => plain(a.title).localeCompare(plain(b.title), 'vi', { numeric: true }));

export function findTopic(id) {
  return topics.find((topic) => topic.id === id) || null;
}

export function isSchoolTopic(topic) {
  return topic.group === 'Global Success';
}

export function groupedTopics(school) {
  const groups = new Map();
  for (const topic of topics.filter((entry) => isSchoolTopic(entry) === school)) {
    const name = topic.group || 'Khác';
    if (!groups.has(name)) { groups.set(name, []); }
    groups.get(name).push(topic);
  }
  const rank = (name) => {
    const i = GROUP_ORDER.indexOf(name);
    return i === -1 ? GROUP_ORDER.length : i;
  };
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'vi'))
    .map(([name, list]) => ({ name, topics: list.sort((a, b) => (a.order || 0) - (b.order || 0)) }));
}

export function partTone(part) {
  return TONES[part && part.color] || 'or';
}

// "Chuyên đề 05" -> { text: "Chuyên đề", number: "05" }; "Tổng ôn 05–06" -> { text: "Tổng ôn", number: "05–06" }.
export function splitLabel(label, index) {
  const value = String(label || '').trim();
  const match = value.match(/^(.*?)\s*(\d+(?:\s*[–-]\s*\d+)?)$/);
  if (match) { return { text: match[1], number: match[2].replace(/\s+/g, '') }; }
  return { text: value, number: String(index + 1).padStart(2, '0') };
}

// Stable, readable anchors for every part and block of a topic (used by the contents list and links).
export function outline(topic) {
  const used = new Set(['bia', 'lo-trinh', 'ket-thuc', 'trinh-chieu', ALL_LESSONS]);
  const unique = (base) => {
    const root = base || 'muc';
    let id = root;
    for (let n = 2; used.has(id); n += 1) { id = `${root}-${n}`; }
    used.add(id);
    return id;
  };
  return (topic.parts || []).map((part, i) => ({
    part,
    index: i,
    id: unique(slugify(part.label || part.title)),
    tone: partTone(part),
    label: splitLabel(part.label, i),
    blocks: (part.blocks || []).map((block, j) => ({
      block,
      index: j,
      id: unique(slugify(block.title || `${part.title} ${j + 1}`))
    }))
  }));
}
