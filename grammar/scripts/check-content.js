import { readdirSync, readFileSync } from 'node:fs';
import { load } from 'js-yaml';

const content = new URL('../content/', import.meta.url);
const files = readdirSync(content).filter((file) => /\.ya?ml$/i.test(file)).sort();
const ids = new Map();
const errors = [];
const nonempty = (value) => typeof value === 'string' && value.trim() !== '';
const record = (value) => value && Object.prototype.toString.call(value) === '[object Object]';
const report = (path, message) => errors.push(`${path}: ${message}`);

function strings(value, fields, path, optional = false) {
  for (const name of fields) {
    if (value[name] === undefined && optional) { continue; }
    if (value[name] === undefined) { report(path, `thiếu trường \`${name}\``); }
    else if (!nonempty(value[name])) { report(path, `\`${name}\` phải là văn bản có nội dung`); }
  }
}

function list(value, name, path, validate, optional = false) {
  if (value[name] === undefined) {
    if (!optional) { report(path, `thiếu trường \`${name}\``); }
    return;
  }
  if (!Array.isArray(value[name]) || (!optional && !value[name].length)) {
    report(path, `\`${name}\` phải là danh sách${optional ? '' : ' có ít nhất một mục'}`);
    return;
  }
  value[name].forEach((item, index) => validate(item, `${path}, ${name} ${index + 1}`));
}

function text(value, path) {
  if (!nonempty(value)) { report(path, 'phải là văn bản có nội dung'); }
}

function example(value, path) {
  if (!record(value)) { report(path, 'phải là một mục có trường `en`'); return; }
  strings(value, ['en'], path);
  strings(value, ['vi'], path, true);
}

const blocks = {
  'verb-groups'(block, path) {
    list(block, 'groups', path, (group, location) => {
      if (!record(group)) { report(location, 'phải là một nhóm động từ'); return; }
      strings(group, ['label'], location);
      list(group, 'verbs', location, (verb, item) => {
        if (record(verb)) { example(verb, item); } else { text(verb, item); }
      });
    });
  },
  chips(block, path) {
    list(block, 'items', path, text);
    list(block, 'examples', path, example, true);
  },
  examples(block, path) { list(block, 'items', path, example); },
  structures(block, path) {
    list(block, 'items', path, (item, location) => {
      if (!record(item)) { report(location, 'phải là một mục có trường `formula`'); return; }
      strings(item, ['formula'], location);
      strings(item, ['hint', 'en', 'vi'], location, true);
    });
  },
  cards(block, path) {
    list(block, 'chips', path, text, true);
    list(block, 'items', path, (item, location) => {
      if (!record(item)) { report(location, 'phải là một thẻ nội dung'); return; }
      if (!['label', 'formula', 'en'].some((field) => nonempty(item[field]))) { report(location, 'cần có `label`, `formula` hoặc `en`'); }
      strings(item, ['label', 'formula', 'en', 'vi'], location, true);
    });
  },
  compare(block, path) {
    list(block, 'columns', path, text);
    list(block, 'rows', path, (row, location) => {
      if (!Array.isArray(row) || !Array.isArray(block.columns) || row.length !== block.columns.length) {
        report(location, 'số ô phải khớp với số cột'); return;
      }
      row.forEach((cell, index) => text(cell, `${location}, cột ${index + 1}`));
    });
  },
  quiz(block, path) {
    list(block, 'items', path, (item, location) => {
      if (!record(item)) { report(location, 'phải là một câu hỏi có đáp án'); return; }
      strings(item, ['q'], location);
      if (Array.isArray(item.answer)) { list(item, 'answer', location, text); }
      else { strings(item, ['answer'], location); }
    });
  },
  text(block, path) {
    strings(block, ['text'], path, true);
    list(block, 'items', path, text, true);
    if (!nonempty(block.text) && !block.items?.length) { report(path, 'cần có `text` hoặc `items`'); }
  }
};

function validateBlock(block, path) {
  if (!record(block)) { report(path, 'phải là một block nội dung'); return; }
  strings(block, ['title', 'type'], path);
  strings(block, ['lead', 'teacher'], path, true);
  if (block.note !== undefined) {
    if (record(block.note)) {
      strings(block.note, ['text'], `${path}, note`);
      strings(block.note, ['label'], `${path}, note`, true);
    } else { text(block.note, `${path}, note`); }
  }
  if (Object.hasOwn(blocks, block.type)) { blocks[block.type](block, path); }
  else if (nonempty(block.type)) { report(path, `loại block \`${block.type}\` chưa được hỗ trợ`); }
}

for (const file of files) {
  let topic;
  try { topic = load(readFileSync(new URL(encodeURIComponent(file), content), 'utf8'), { filename: file }); }
  catch (error) { report(file, `YAML không hợp lệ. ${error.mark ? `Kiểm tra dòng ${error.mark.line + 1}.` : error.message}`); continue; }
  if (!record(topic)) { report(file, 'nội dung phải là một chuyên đề'); continue; }
  strings(topic, ['id', 'title', 'group', 'status'], file);
  strings(topic, ['subtitle', 'level', 'summary', 'tip', 'keywords'], file, true);
  if (nonempty(topic.id)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic.id)) { report(file, '`id` chỉ dùng chữ thường không dấu, số và dấu gạch ngang'); }
    if (topic.id === 'global-success') { report(file, '`global-success` là đường dẫn của bộ Global Success'); }
    if (ids.has(topic.id)) { report(file, `\`id\` trùng với ${ids.get(topic.id)}`); }
    ids.set(topic.id, file);
  }
  if (!['da-duyet', 'can-duyet'].includes(topic.status)) { report(file, '`status` cần là `da-duyet` hoặc `can-duyet`'); }
  if (topic.band !== undefined && !['nen-tang', 'trung-cap', 'nang-cao'].includes(topic.band)) {
    report(file, '`band` cần là `nen-tang`, `trung-cap` hoặc `nang-cao`');
  }
  if (topic.order !== undefined && (!Number.isInteger(topic.order) || topic.order < 1)) {
    report(file, '`order` phải là số nguyên dương');
  }
  if (topic.grade !== undefined && (!Number.isInteger(topic.grade) || topic.grade < 1 || topic.grade > 12)) { report(file, '`grade` phải là số nguyên từ 1 đến 12'); }
  list(topic, 'sources', file, (source, location) => {
    if (!record(source)) { report(location, 'cần có tiêu đề và đường dẫn nguồn'); return; }
    strings(source, ['title', 'url'], location);
    if (nonempty(source.url) && !/^(https:\/\/)[^\s]+$/.test(source.url)) { report(location, '`url` phải là đường dẫn https'); }
  }, true);
  list(topic, 'parts', file, (part, location) => {
    const path = location.replace(/, parts (\d+)$/, ', phần $1');
    if (!record(part)) { report(path, 'phải là một phần của chuyên đề'); return; }
    strings(part, ['title'], path);
    strings(part, ['label', 'intro'], path, true);
    if (part.color !== undefined && !['cam', 'xanh', 'toi'].includes(part.color)) { report(path, '`color` cần là `cam`, `xanh` hoặc `toi`'); }
    list(part, 'blocks', path, (block, item) => validateBlock(block, item.replace(/, blocks (\d+)$/, ', block $1')));
  });
}

if (!files.some((file) => !file.startsWith('_'))) { report('content/', 'chưa có file chuyên đề'); }
if (errors.length) {
  for (const error of errors) { console.error(error); }
  process.exitCode = 1;
} else {
  console.log(`Đã kiểm tra ${files.length} tệp YAML. Tất cả hợp lệ.`);
}
