((root, factory) => {
  const renderer = factory();
  if (typeof module === 'object' && module.exports) module.exports = renderer;
  if (root) root.CourseDetailContent = renderer;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function render(course) {
    const outcomes = Array.isArray(course.outcomes) ? course.outcomes.filter(item => typeof item === 'string' && item.trim()) : [];
    const modules = Array.isArray(course.modules) ? course.modules.filter(item => item && item.title && item.lessons) : [];
    const prerequisites = String(course.prerequisites || '').split(/\r?\n/).map(item => item.trim()).filter(Boolean);
    const faqs = Array.isArray(course.faqs) ? course.faqs.filter(item => item && item.q && item.a) : [];
    return `${outcomes.length ? `<section class="section-subsection"><p class="eyebrow">WHAT YOU’LL LEARN</p><h2>Learning outcomes</h2><ul class="check-list">${outcomes.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section>` : ''}
      ${modules.length ? `<section class="section-subsection"><p class="eyebrow">MODULE BY MODULE</p><h2>Course curriculum</h2><ol class="module-list">${modules.map((module, index) => `<li><h3>Module ${index + 1} · ${escapeHtml(module.title)}</h3><p>${escapeHtml(module.lessons)}</p></li>`).join('')}</ol></section>` : ''}
      ${prerequisites.length ? `<section class="section-subsection"><p class="eyebrow">GETTING STARTED</p><h2>Prerequisites</h2><ul class="check-list course-prerequisite-list">${prerequisites.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section>` : ''}
      ${faqs.length ? `<section class="section-subsection"><p class="eyebrow">GOOD TO KNOW</p><h2>Frequently asked questions</h2><div class="faq-list">${faqs.map(faq => `<details><summary>${escapeHtml(faq.q)}</summary><p>${escapeHtml(faq.a)}</p></details>`).join('')}</div></section>` : ''}`;
  }

  return { render };
});
