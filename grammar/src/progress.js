const storageKey = 'ieltsroom-grammar-progress';
let inMemory = {};

export function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return saved && typeof saved === 'object' ? saved : inMemory;
  } catch {
    return inMemory;
  }
}

export function topicProgress(topicId, progress = readProgress()) {
  const entry = Object.hasOwn(progress, topicId) ? progress[topicId] : null;
  return {
    lastLesson: entry?.lastLesson || '',
    visitedAt: entry?.visitedAt || 0,
    completed: new Set(Array.isArray(entry?.completed) ? entry.completed : [])
  };
}

export function rememberLesson(topicId, lessonId, isComplete) {
  const progress = readProgress();
  const entry = topicProgress(topicId, progress);
  if (isComplete === true) { entry.completed.add(lessonId); }
  if (isComplete === false) { entry.completed.delete(lessonId); }
  progress[topicId] = { lastLesson: lessonId, visitedAt: Date.now(), completed: [...entry.completed] };
  inMemory = progress;
  try { localStorage.setItem(storageKey, JSON.stringify(progress)); } catch { /* Keep progress for this tab. */ }
  return entry.completed;
}

export function latestTopic(topics, progress = readProgress()) {
  return topics.reduce((latest, topic) => {
    const saved = topicProgress(topic.id, progress);
    if (!saved.lastLesson || saved.visitedAt <= (latest?.saved.visitedAt || 0)) { return latest; }
    return { topic, saved };
  }, null);
}
