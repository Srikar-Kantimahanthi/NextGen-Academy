(() => {
  'use strict';

  const icons = {
    overview: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="11" width="7" height="10" rx="1.5"/><rect x="3" y="14" width="8" height="7" rx="1.5"/>',
    courses: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h7"/>',
    categories: '<path d="M4 4h7v7H4zM14 4h6v4h-6zM14 11h6v9h-6zM4 14h7v6H4z"/>',
    trainers: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20v-1.5a6 6 0 0 1 12 0V20zM17 5a3.5 3.5 0 0 1 0 6.8M18 14a5 5 0 0 1 3 4.5V20"/>',
    batches: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M7 14h3M7 17h6"/>',
    students: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1zM17 7h4M19 5v4M17 15h4M17 18h4"/>',
    enquiries: '<path d="M4 5h16v12H9l-5 4z"/><path d="M8 9h8M8 13h5"/>',
    placements: '<path d="M8 4h8l1 3h4v13H3V7h4z"/><path d="M8 4v3h8V4M8 12h8M8 16h5"/>',
    testimonials: '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6-5.4-2.9-5.4 2.9 1-6-4.4-4.3 6.1-.9z"/>',
    blogs: '<path d="M5 3h11l4 4v14H5z"/><path d="M15 3v5h5M8 12h9M8 16h9"/>',
    announcements: '<path d="M4 11v5h4l9 4V5l-9 4H4zM8 16l2 5M4 11h4M20 9a5 5 0 0 1 0 8"/>',
    media: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    settings: '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.4-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.4-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2z"/>',
    profile: '<circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a8 8 0 0 1 16 0v2z"/>',
    logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
    bell: '<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 22h4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    chevron: '<path d="m7 10 5 5 5-5"/>',
    collapse: '<path d="m14 5-7 7 7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>',
    edit: '<path d="m4 16.5-.8 4.3 4.3-.8L20 7.5 16.5 4zM14.8 5.8l3.4 3.4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 19v2h16v-2"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'
  };

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function icon(name, size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.overview}</svg>`;
  }

  function statusBadge(status) {
    const className = String(status || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return `<span class="status-badge status-${escapeHtml(className)}"><span></span>${escapeHtml(status || '—')}</span>`;
  }

  function avatar(label, src = '', className = '') {
    const initials = String(label || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
    return `<span class="admin-avatar ${escapeHtml(className)}">${src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy">` : escapeHtml(initials)}</span>`;
  }

  function field(field, value, options = {}) {
    const id = `field-${escapeHtml(field.name)}`;
    const required = field.required ? 'required' : '';
    const help = field.help ? `<small class="field-help">${escapeHtml(field.help)}</small>` : '';
    const current = value == null ? '' : Array.isArray(value) ? value : String(value);
    let control = '';
    if (field.type === 'textarea') {
      control = `<textarea id="${id}" name="${escapeHtml(field.name)}" rows="${field.rows || 3}" ${required} ${field.maxLength ? `maxlength="${field.maxLength}"` : ''} placeholder="${escapeHtml(field.placeholder || '')}">${escapeHtml(Array.isArray(current) ? current.join('\n') : current)}</textarea>`;
    } else if (field.type === 'checkboxes') {
      const selected = Array.isArray(current) ? current.map(String) : [];
      const choices = (field.options || []).map(item => typeof item === 'string' ? { value: item, label: item } : item);
      control = `<div class="checkbox-field-options" role="group" aria-label="${escapeHtml(field.label)}">${choices.map((choice, index) => `<label><input type="checkbox" name="${escapeHtml(field.name)}" value="${escapeHtml(choice.value)}" ${selected.includes(String(choice.value)) ? 'checked' : ''} ${field.required && index === 0 ? 'data-required-group="true" required' : ''}>${escapeHtml(choice.label)}</label>`).join('')}</div>`;
    } else if (field.type === 'image') {
      control = `<div class="image-field-control"><input id="${id}" name="${escapeHtml(field.name)}" type="url" value="${escapeHtml(current)}" maxlength="${field.maxLength || 2048}" placeholder="https://… or /assets/images/…"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-image-upload aria-label="Upload course image"><span data-image-status role="status"></span></div>`;
    } else if (field.type === 'select' || field.type === 'multiselect') {
      const multiple = field.type === 'multiselect';
      const selectedValues = multiple ? (Array.isArray(current) ? current.map(String) : []) : [String(current)];
      const choices = typeof field.options === 'function' ? field.options(options) : (field.options || []).map(item => typeof item === 'string' ? { value: item, label: item } : item);
      control = `<select id="${id}" name="${escapeHtml(field.name)}" ${multiple ? 'multiple size="4"' : ''} ${required}>${multiple ? '' : '<option value="">Select an option</option>'}${choices.map(choice => `<option value="${escapeHtml(choice.value)}" ${selectedValues.includes(String(choice.value)) ? 'selected' : ''}>${escapeHtml(choice.label)}</option>`).join('')}</select>`;
    } else {
      const type = field.type || 'text';
      const valueAttr = current instanceof Array ? current.join(', ') : current;
      control = `<input id="${id}" name="${escapeHtml(field.name)}" type="${escapeHtml(type)}" value="${escapeHtml(valueAttr)}" ${required} ${field.minLength ? `minlength="${field.minLength}"` : ''} ${field.maxLength ? `maxlength="${field.maxLength}"` : ''} ${field.min != null ? `min="${escapeHtml(field.min)}"` : ''} ${field.max != null ? `max="${escapeHtml(field.max)}"` : ''} ${field.step ? `step="${escapeHtml(field.step)}"` : ''} ${field.pattern ? `pattern="${escapeHtml(field.pattern)}"` : ''} placeholder="${escapeHtml(field.placeholder || '')}" ${field.autocomplete ? `autocomplete="${escapeHtml(field.autocomplete)}"` : ''}>`;
    }
    return `<div class="admin-field ${field.wide ? 'field-wide' : ''}"><label for="${id}">${escapeHtml(field.label)}${field.required ? ' <span aria-hidden="true">*</span>' : ''}</label>${control}${help}</div>`;
  }

  function modalFrame({ title, subtitle = '', body, footer = '', className = '' }) {
    return `<div class="modal-backdrop" data-modal-backdrop><section class="admin-modal ${escapeHtml(className)}" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1">
      <header class="modal-header"><div><h2 id="modal-title">${escapeHtml(title)}</h2>${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}</div><button class="icon-button" type="button" data-modal-close aria-label="Close dialog">${icon('close')}</button></header>
      <div class="modal-body">${body}</div>${footer ? `<footer class="modal-footer">${footer}</footer>` : ''}
    </section></div>`;
  }

  function emptyState(title, message, action = '') {
    return `<div class="empty-state"><span class="empty-icon">${icon('search', 23)}</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(message)}</p>${action}</div>`;
  }

  window.AdminUI = { escapeHtml, icon, statusBadge, avatar, field, modalFrame, emptyState };
})();
