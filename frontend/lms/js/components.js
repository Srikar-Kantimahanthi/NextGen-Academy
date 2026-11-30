(() => {
  'use strict';
  const paths = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    courses: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h7"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M7 14h3M7 17h6"/>',
    assignments: '<path d="M8 4h8l1 3h4v14H3V7h4z"/><path d="M8 4v3h8V4M8 12h8M8 16h5"/>',
    materials: '<path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M8 12h8M8 16h8"/>',
    live: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',
    announcements: '<path d="M4 11v5h4l9 4V5l-9 4H4zM8 16l2 5M4 11h4M20 9a5 5 0 0 1 0 8"/>',
    certificates: '<path d="M12 3 19 6v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    profile: '<circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a8 8 0 0 1 16 0v2z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.7 1.2c-.8 1.2-2.3 1.4-2.3 3M12 17h.01"/>',
    logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
    bell: '<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 22h4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    chevron: '<path d="m7 10 5 5 5-5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    play: '<path d="m9 6 10 6-10 6z"/>',
    pause: '<path d="M8 5h3v14H8zM15 5h3v14h-3z"/>',
    volume: '<path d="M4 10v4h4l5 4V6l-5 4zM17 9a5 5 0 0 1 0 6"/>',
    expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M3 16v3a2 2 0 0 0 2 2h3"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 19v2h16v-2"/>',
    file: '<path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    star: '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6-5.4-2.9-5.4 2.9 1-6-4.4-4.3 6.1-.9z"/>',
    grid: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
    list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    send: '<path d="m22 2-7 20-4-9-9-4zM22 2 11 13"/>'
  };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  function icon(name, size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.file}</svg>`;
  }
  function avatar(name, image = '', className = '') {
    const initials = String(name || 'S').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
    return `<span class="student-avatar ${escape(className)}">${image ? `<img src="${escape(image)}" alt="">` : escape(initials)}</span>`;
  }
  function progress(value, label = 'Course progress') {
    const amount = Math.max(0, Math.min(100, Number(value) || 0));
    return `<div class="progress-track" role="progressbar" aria-label="${escape(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${amount}"><span style="width:${amount}%"></span></div>`;
  }
  function badge(value) {
    const slug = String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return `<span class="status-badge status-${escape(slug)}">${escape(value || '—')}</span>`;
  }
  function button(label, action, style = 'secondary', iconName = '') {
    return `<button type="button" class="lms-button button-${escape(style)}" data-action="${escape(action)}">${iconName ? icon(iconName, 15) : ''}${escape(label)}</button>`;
  }
  function modal({ title, subtitle = '', content, footer = '', className = '' }) {
    return `<div class="modal-backdrop" data-modal-backdrop><section class="lms-modal ${escape(className)}" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1"><header class="modal-header"><div><h2 id="modal-title">${escape(title)}</h2>${subtitle ? `<p>${escape(subtitle)}</p>` : ''}</div><button type="button" class="icon-button" data-modal-close aria-label="Close dialog">${icon('close')}</button></header><div class="modal-content">${content}</div>${footer ? `<footer class="modal-footer">${footer}</footer>` : ''}</section></div>`;
  }
  window.LMSUI = { escape, icon, avatar, progress, badge, button, modal };
})();
