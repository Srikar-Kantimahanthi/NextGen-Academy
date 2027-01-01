((root, factory) => {
  const courseContent = factory();
  if (typeof module === 'object' && module.exports) module.exports = courseContent;
  if (root) root.CourseContent = courseContent;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  function parseArray(value) {
    if (Array.isArray(value)) return value;
    if (typeof value !== 'string' || !value.trim()) return [];
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    }
  }

  function entriesFor(name, value) {
    if (name === 'prerequisites') {
      const source = typeof value === 'string' ? value : '';
      return source.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    }
    const entries = parseArray(value);
    if (name === 'learning_outcomes') return entries.map(item => typeof item === 'string' ? item : '').filter(Boolean);
    if (name === 'syllabus') return entries
      .filter(item => item && typeof item === 'object' && !Array.isArray(item))
      .map(item => ({ title: String(item.title || ''), lessons: String(item.lessons || '') }));
    if (name === 'faqs') return entries
      .filter(item => item && typeof item === 'object' && !Array.isArray(item))
      .map(item => ({ q: String(item.q || ''), a: String(item.a || '') }));
    return [];
  }

  function serialize(name, entries) {
    const source = Array.isArray(entries) ? entries : [];
    if (name === 'prerequisites') return source.map(item => String(item || '').trim()).filter(Boolean).join('\n');
    if (name === 'learning_outcomes') return source.map(item => String(item || '').trim()).filter(Boolean);
    if (name === 'syllabus') return source
      .map(item => ({ title: String(item?.title || '').trim(), lessons: String(item?.lessons || '').trim() }))
      .filter(item => item.title && item.lessons);
    if (name === 'faqs') return source
      .map(item => ({ q: String(item?.q || '').trim(), a: String(item?.a || '').trim() }))
      .filter(item => item.q && item.a);
    return [];
  }

  function addEntry(name, entries) {
    const source = Array.isArray(entries) ? entries : [];
    if (source.length >= 30) return source.slice();
    const entry = name === 'prerequisites' || name === 'learning_outcomes'
      ? ''
      : name === 'syllabus' ? { title: '', lessons: '' } : { q: '', a: '' };
    return [...source, entry];
  }

  function removeEntry(entries, index) {
    return Array.isArray(entries) ? entries.filter((_entry, currentIndex) => currentIndex !== index) : [];
  }

  function previewSections(record = {}) {
    return {
      prerequisites: entriesFor('prerequisites', record.prerequisites),
      learning_outcomes: entriesFor('learning_outcomes', record.learning_outcomes),
      syllabus: entriesFor('syllabus', record.syllabus),
      faqs: entriesFor('faqs', record.faqs)
    };
  }

  return { arrayValue: parseArray, entriesFor, serialize, addEntry, removeEntry, previewSections };
});
