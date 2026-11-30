(() => {
  'use strict';

  const UI = window.AdminUI;
  const { escapeHtml: esc, icon, statusBadge, field, modalFrame, emptyState } = UI;
  const root = document.getElementById('admin-app');
  const cache = { pages: [], categories: [] };
  const configurations = {
    pages: {
      label: 'Website pages', singular: 'page', description: 'Manage page titles, descriptions, metadata and publication visibility.',
      fields: [
        { name: 'title', label: 'Page title', required: true, minLength: 2, maxLength: 160 },
        { name: 'slug', label: 'URL slug', required: true, pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', maxLength: 100, help: 'Use lowercase letters, numbers and hyphens.' },
        { name: 'description', label: 'Page description', type: 'textarea', maxLength: 5000, wide: true },
        { name: 'meta_title', label: 'Search title', maxLength: 160 },
        { name: 'meta_description', label: 'Search description', type: 'textarea', maxLength: 320, wide: true },
        { name: 'status', label: 'Publication status', type: 'select', required: true, options: ['draft', 'published'] },
        { name: 'is_visible', label: 'Public visibility', type: 'select', required: true, options: [{ value: 'true', label: 'Visible' }, { value: 'false', label: 'Hidden' }] },
        { name: 'sort_order', label: 'Display order', type: 'number', min: 0, max: 100000, required: true }
      ],
      columns: [['title', 'Page'], ['slug', 'Slug'], ['status', 'Status'], ['is_visible', 'Visibility'], ['sort_order', 'Order']]
    },
    sections: {
      label: 'Website sections', singular: 'section', description: 'Add plain-text sections and optional images or links to a published page.',
      fields: [
        { name: 'page_id', label: 'Page', type: 'select', required: true, options: () => cache.pages.map(page => ({ value: page.id, label: `${page.title} (${page.slug})` })) },
        { name: 'heading', label: 'Section heading', required: true, minLength: 2, maxLength: 160 },
        { name: 'body', label: 'Section content', type: 'textarea', required: true, minLength: 2, maxLength: 10000, rows: 5, wide: true, help: 'Plain text only. Separate paragraphs with a blank line.' },
        { name: 'image_url', label: 'Image URL or site path', maxLength: 2048, help: 'HTTPS URL or /assets/images/ path. Uploads are not enabled.' },
        { name: 'link_text', label: 'Link text', maxLength: 80 },
        { name: 'link_url', label: 'Link URL or site path', maxLength: 2048, help: 'HTTPS URL or a single-slash site path.' },
        { name: 'status', label: 'Publication status', type: 'select', required: true, options: ['draft', 'published'] },
        { name: 'is_visible', label: 'Public visibility', type: 'select', required: true, options: [{ value: 'true', label: 'Visible' }, { value: 'false', label: 'Hidden' }] },
        { name: 'sort_order', label: 'Display order', type: 'number', min: 0, max: 100000, required: true }
      ],
      columns: [['heading', 'Section'], ['page_title', 'Page'], ['status', 'Status'], ['is_visible', 'Visibility'], ['sort_order', 'Order']]
    },
    banners: {
      label: 'Homepage banners', singular: 'banner', description: 'Manage homepage hero banners, image references, links and publication status.',
      fields: [
        { name: 'title', label: 'Banner heading', required: true, minLength: 2, maxLength: 160 },
        { name: 'subtitle', label: 'Banner description', type: 'textarea', required: true, minLength: 2, maxLength: 500, wide: true },
        { name: 'image_url', label: 'Image URL or site path', maxLength: 2048, help: 'HTTPS URL or /assets/images/ path. Uploads are not enabled.' },
        { name: 'link_text', label: 'Button text', maxLength: 80 },
        { name: 'link_url', label: 'Button URL or site path', maxLength: 2048, help: 'HTTPS URL or a single-slash site path.' },
        { name: 'status', label: 'Publication status', type: 'select', required: true, options: ['draft', 'published'] },
        { name: 'is_visible', label: 'Public visibility', type: 'select', required: true, options: [{ value: 'true', label: 'Visible' }, { value: 'false', label: 'Hidden' }] },
        { name: 'sort_order', label: 'Display order', type: 'number', min: 0, max: 100000, required: true }
      ],
      columns: [['title', 'Banner'], ['status', 'Status'], ['is_visible', 'Visibility'], ['sort_order', 'Order']]
    },
    categories: {
      label: 'Course categories', singular: 'category', description: 'Organize the public course catalogue and control category visibility.',
      fields: [
        { name: 'name', label: 'Category name', required: true, minLength: 2, maxLength: 80 },
        { name: 'slug', label: 'URL slug', required: true, pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', maxLength: 100 },
        { name: 'description', label: 'Description', type: 'textarea', maxLength: 1000, wide: true },
        { name: 'status', label: 'Publication status', type: 'select', required: true, options: ['draft', 'published'] },
        { name: 'is_visible', label: 'Public visibility', type: 'select', required: true, options: [{ value: 'true', label: 'Visible' }, { value: 'false', label: 'Hidden' }] },
        { name: 'sort_order', label: 'Display order', type: 'number', min: 0, max: 100000, required: true }
      ],
      columns: [['name', 'Category'], ['description', 'Description'], ['course_count', 'Courses'], ['status', 'Status'], ['is_visible', 'Visibility']]
    },
    courses: {
      label: 'Courses', singular: 'course', description: 'Manage course details, curriculum, pricing, images and public publication.',
      fields: [
        { name: 'category_id', label: 'Category', type: 'select', required: true, options: () => cache.categories.map(category => ({ value: category.id, label: category.name })) },
        { name: 'title', label: 'Course title', required: true, minLength: 3, maxLength: 160 },
        { name: 'slug', label: 'URL slug', required: true, pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', maxLength: 100 },
        { name: 'level', label: 'Course level', required: true, maxLength: 60 },
        { name: 'duration', label: 'Duration', required: true, maxLength: 60 },
        { name: 'mode', label: 'Training modes', type: 'multiselect', required: true, options: ['Online', 'Classroom', 'Corporate'] },
        { name: 'fee', label: 'Price / fee', required: true, maxLength: 40, help: 'Enter a price such as 1200, a currency amount, 0, or Free.' },
        { name: 'discounted_fee', label: 'Discounted price', maxLength: 40 },
        { name: 'short_description', label: 'Short description', type: 'textarea', required: true, minLength: 10, maxLength: 500, wide: true },
        { name: 'description', label: 'Course description', type: 'textarea', required: true, minLength: 10, maxLength: 10000, rows: 4, wide: true },
        { name: 'image_url', label: 'Image URL or site path', maxLength: 2048, help: 'HTTPS URL or /assets/images/ path. Uploads are not enabled.' },
        { name: 'trainer_name', label: 'Instructor / trainer', maxLength: 100, help: 'Enter the instructor display name associated with this course.' },
        { name: 'prerequisites', label: 'Prerequisites', type: 'textarea', maxLength: 2000, wide: true },
        { name: 'learning_outcomes', label: 'Learning outcomes', type: 'textarea', rows: 3, wide: true, help: 'One outcome per line.' },
        { name: 'syllabus', label: 'Syllabus modules', type: 'textarea', rows: 4, wide: true, help: 'One module per line: module title | lessons.' },
        { name: 'faqs', label: 'Frequently asked questions', type: 'textarea', rows: 4, wide: true, help: 'One question and answer per line: question | answer.' },
        { name: 'is_featured', label: 'Featured course', type: 'select', required: true, options: [{ value: 'true', label: 'Featured' }, { value: 'false', label: 'Not featured' }] },
        { name: 'status', label: 'Publication status', type: 'select', required: true, options: ['draft', 'published'] },
        { name: 'is_visible', label: 'Public visibility', type: 'select', required: true, options: [{ value: 'true', label: 'Visible' }, { value: 'false', label: 'Hidden' }] },
        { name: 'sort_order', label: 'Display order', type: 'number', min: 0, max: 100000, required: true }
      ],
      columns: [['image_url', 'Image'], ['title', 'Course'], ['category', 'Category'], ['trainer_name', 'Instructor'], ['fee', 'Price'], ['discounted_fee', 'Discount'], ['price_type', 'Price type'], ['duration', 'Duration'], ['enrollment_count', 'Enrollments'], ['average_progress', 'Avg progress %'], ['status', 'Status'], ['is_visible', 'Visibility']]
    }
  };

  function handles(route) {
    return Object.hasOwn(configurations, route);
  }

  function render(route) {
    const config = configurations[route];
    const courseFilters=route==='courses'?'<label class="filter-select"><span class="sr-only">Filter course publication status</span><select data-course-status><option value="">All publication statuses</option><option value="published">Published</option><option value="draft">Draft</option></select></label><label class="filter-select"><span class="sr-only">Filter course category</span><select data-course-category><option value="">All categories</option></select></label><label class="filter-select"><span class="sr-only">Filter course visibility</span><select data-course-visibility><option value="">All visibility</option><option value="visible">Visible</option><option value="hidden">Hidden</option></select></label>':'';
    return `<section class="resource-intro"><div><p class="eyebrow">PUBLISHED WEBSITE CONTENT</p><h2>${esc(config.label)} <span class="record-total" data-cms-count>—</span></h2><p>${esc(config.description)}</p></div><div class="page-actions"><button class="admin-button button-accent" type="button" data-cms-create>${icon('plus', 16)} Add ${esc(config.singular)}</button></div></section>
      <section class="panel data-panel"><div class="data-toolbar"><label class="table-search">${icon('search')}<input type="search" data-cms-search placeholder="Search ${esc(config.label.toLowerCase())}…" aria-label="Search ${esc(config.label.toLowerCase())}"></label>${courseFilters}</div><div class="table-wrap" data-cms-table><p class="cms-loading" role="status">Loading saved content…</p></div></section>
      <p class="demo-disclaimer">Changes are saved to MySQL. Only published and visible content is returned by public content APIs.</p>`;
  }

  async function request(url, options = {}) {
    const method = options.method || 'GET';
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    if (method !== 'GET') {
      const csrfResponse = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
      const csrf = await csrfResponse.json();
      if (!csrfResponse.ok || !csrf.csrfToken) throw new Error(csrf.message || 'Could not verify this request.');
      headers['X-CSRF-Token'] = csrf.csrfToken;
      headers['Content-Type'] = 'application/json';
    }
    const response = await fetch(url, {
      ...options,
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store'
    });
    const result = response.status === 204 ? {} : await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.message || 'The CMS request could not be completed.');
      error.fieldErrors = result.fieldErrors || {};
      throw error;
    }
    return result;
  }

  function notify(message, type = 'success') {
    const target = root.querySelector('#admin-toast-root');
    if (!target) return;
    target.innerHTML = `<div class="admin-toast toast-${esc(type)}" role="status"><span>${icon(type === 'error' ? 'close' : 'check', 17)}</span><p>${esc(message)}</p><button type="button" aria-label="Dismiss notification">${icon('close', 14)}</button></div>`;
    target.querySelector('button').addEventListener('click', () => target.replaceChildren());
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => target.replaceChildren(), 3600);
  }

  function bind(route) {
    const content = root.querySelector('#admin-content');
    content.querySelector('[data-cms-create]').addEventListener('click', () => openForm(route));
    content.querySelector('[data-cms-search]').addEventListener('input', () => renderTable(route));
    for(const selector of ['[data-course-status]','[data-course-category]','[data-course-visibility]'])content.querySelector(selector)?.addEventListener('change',()=>renderTable(route));
    load(route);
  }

  async function load(route) {
    const table = root.querySelector('[data-cms-table]');
    if (!table) return;
    table.innerHTML = '<p class="cms-loading" role="status">Loading saved content…</p>';
    try {
      const needed = ['pages', 'categories'].filter(resource => resource !== route);
      const results = await Promise.all([
        request(`/api/cms/admin/${route}`),
        ...needed.map(resource => request(`/api/cms/admin/${resource}`))
      ]);
      if (root.querySelector('#admin-content [data-cms-table]') !== table) return;
      cache[route] = results[0].items;
      needed.forEach((resource, index) => { cache[resource] = results[index + 1].items; });
      if (route === 'pages') cache.pages = results[0].items;
      if (route === 'categories') cache.categories = results[0].items;
      root.querySelector('[data-cms-count]').textContent = String(cache[route].length);
      renderTable(route);
    } catch (error) {
      table.innerHTML = `<div class="cms-error" role="alert">${esc(error.message)} <button class="admin-button button-light" type="button" data-cms-retry>Retry</button></div>`;
      table.querySelector('[data-cms-retry]').addEventListener('click', () => load(route));
    }
  }

  function renderTable(route) {
    const config = configurations[route];
    const table = root.querySelector('[data-cms-table]');
    if (!table || !cache[route]) return;
    const query = root.querySelector('[data-cms-search]').value.trim().toLowerCase();
    let records = cache[route].filter(record => !query || Object.values(record).some(value => String(value ?? '').toLowerCase().includes(query)));
    if(route==='courses'){
      const categorySelect=root.querySelector('[data-course-category]');
      const selectedCategory=categorySelect.value;
      const categories=cache.categories.length?cache.categories:[...new Map(cache.courses.map(course=>[String(course.category_id),{id:course.category_id,name:course.category}])).values()];
      categorySelect.innerHTML='<option value="">All categories</option>'+categories.map(category=>`<option value="${esc(category.id)}">${esc(category.name)}</option>`).join('');
      categorySelect.value=selectedCategory;
      const selectedStatus=root.querySelector('[data-course-status]').value,selectedVisibility=root.querySelector('[data-course-visibility]').value;
      records=records.filter(record=>(!selectedStatus||record.status===selectedStatus)&&(!categorySelect.value||String(record.category_id)===categorySelect.value)&&(!selectedVisibility||(selectedVisibility==='visible'?Boolean(record.is_visible):!record.is_visible)));
    }
    root.querySelector('[data-cms-count]').textContent = String(records.length);
    if (!records.length) {
      const filtered=Boolean(query||route==='courses'&&(['[data-course-status]','[data-course-category]','[data-course-visibility]'].some(selector=>root.querySelector(selector).value)));
      table.innerHTML = filtered?emptyState('No matching records','Try adjusting your search or course filters.'):emptyState(`No ${config.label.toLowerCase()} yet`,'Create a record to publish content on the website.',`<button class="admin-button button-light" type="button" data-cms-empty-create>${icon('plus', 15)} Add ${esc(config.singular)}</button>`);
      table.querySelector('[data-cms-empty-create]')?.addEventListener('click', () => openForm(route));
      return;
    }
    table.innerHTML = `<table class="admin-table"><thead><tr>${config.columns.map(([, label]) => `<th scope="col">${esc(label)}</th>`).join('')}<th scope="col" class="actions-heading">ACTIONS</th></tr></thead><tbody>${records.map(record => `<tr data-record-id="${esc(record.id)}">${config.columns.map(([key]) => `<td>${renderCell(key, record)}</td>`).join('')}<td><div class="row-actions"><button type="button" class="icon-button row-action" data-cms-action="preview" data-id="${esc(record.id)}" aria-label="Preview ${esc(config.singular)}">${icon('eye', 16)}</button><button type="button" class="icon-button row-action" data-cms-action="edit" data-id="${esc(record.id)}" aria-label="Edit ${esc(config.singular)}">${icon('edit', 16)}</button><button type="button" class="icon-button row-action" data-cms-action="toggle" data-id="${esc(record.id)}" aria-label="${record.status === 'published' && record.is_visible ? 'Unpublish' : 'Publish'} ${esc(config.singular)}">${icon(record.status === 'published' && record.is_visible ? 'check' : 'arrow', 16)}</button>${route==='courses'?`<button type="button" class="admin-button button-light" data-cms-action="archive" data-id="${esc(record.id)}">Archive</button>`:''}<button type="button" class="icon-button row-action danger-action" data-cms-action="delete" data-id="${esc(record.id)}" aria-label="Delete ${esc(config.singular)}">${icon('trash', 16)}</button></div></td></tr>`).join('')}</tbody></table>`;
    table.querySelectorAll('[data-cms-action]').forEach(button => button.addEventListener('click', () => {
      const record = cache[route].find(item => String(item.id) === button.dataset.id);
      if (!record) return;
      if (button.dataset.cmsAction === 'preview') preview(route, record);
      if (button.dataset.cmsAction === 'edit') openForm(route, record);
      if (button.dataset.cmsAction === 'toggle') toggle(route, record);
      if (button.dataset.cmsAction === 'archive') archiveCourse(record);
      if (button.dataset.cmsAction === 'delete') confirmDelete(route, record);
    }));
  }

  async function archiveCourse(record) {
    if (!window.confirm(`Archive ${record.title}? Enrollments and learning records will be retained.`)) return;
    try {
      await request(`/api/cms/admin/courses/${record.id}/archive`, { method: 'POST', body: '{}' });
      notify('Course archived; student history remains preserved.');
      await load('courses');
    } catch (error) { notify(error.message, 'error'); }
  }

  function renderCell(key, record) {
    const value = record[key];
    if (key === 'price_type') {
      const amount = `${record.fee || ''} ${record.discounted_fee || ''}`.trim().toLowerCase();
      return /^(?:free|(?:\u20b9)?\s*0(?:\.00)?|0)$/i.test(amount) ? statusBadge('Free') : statusBadge('Paid');
    }
    if (key === 'status') return statusBadge(value);
    if (key === 'is_visible') return statusBadge(value ? 'Visible' : 'Hidden');
    if (key === 'is_featured') return value ? 'Featured' : '—';
    if (key === 'image_url' && value) return `<img class="cms-thumbnail" src="${esc(value)}" alt="" loading="lazy">`;
    return `<span class="cms-cell">${esc(Array.isArray(value) ? value.join(', ') : value ?? '—')}</span>`;
  }

  function formValue(route, fieldConfig, record) {
    if (record) {
      const value = record[fieldConfig.name];
      if (fieldConfig.name === 'is_visible' || fieldConfig.name === 'is_featured') return String(Boolean(value));
      if (fieldConfig.name === 'learning_outcomes') return Array.isArray(value) ? value.join('\n') : '';
      if (fieldConfig.name === 'syllabus') return Array.isArray(value) ? value.map(item => `${item.title} | ${item.lessons}`).join('\n') : '';
      if (fieldConfig.name === 'faqs') return Array.isArray(value) ? value.map(item => `${item.q} | ${item.a}`).join('\n') : '';
      return value ?? '';
    }
    if (fieldConfig.name === 'status') return 'draft';
    if (fieldConfig.name === 'is_visible') return 'true';
    if (fieldConfig.name === 'is_featured') return 'false';
    if (fieldConfig.name === 'sort_order') return 0;
    if (fieldConfig.name === 'mode') return ['Online'];
    if (fieldConfig.name === 'page_id') return cache.pages[0]?.id || '';
    if (fieldConfig.name === 'category_id') return cache.categories.find(item => item.status === 'published')?.id || cache.categories[0]?.id || '';
    return '';
  }

  function openForm(route, record = null) {
    const config = configurations[route];
    const isEdit = Boolean(record);
    const formFields = config.fields.map(item => field(item, formValue(route, item, record), { pages: cache.pages, categories: cache.categories })).join('');
    const footer = `<span class="modal-footer-spacer"></span><button class="admin-button button-light" type="button" data-modal-close>Cancel</button><button class="admin-button button-accent" type="submit" form="cms-record-form">${isEdit ? 'Save changes' : `Add ${esc(config.singular)}`}</button>`;
    showModal(modalFrame({
      title: `${isEdit ? 'Edit' : 'Add'} ${config.singular}`,
      subtitle: 'Content is stored in MySQL. Public pages show only published and visible records.',
      body: `<form id="cms-record-form" class="admin-form-grid" novalidate>${formFields}<div class="form-validation" role="alert"></div></form>`,
      footer,
      className: 'form-modal'
    }));
    const form = root.querySelector('#cms-record-form');
    const slugControl = form.elements.namedItem('slug');
    const titleControl = form.elements.namedItem('title') || form.elements.namedItem('name');
    if (slugControl && titleControl && !slugControl.value) {
      titleControl.addEventListener('input', () => {
        slugControl.value = titleControl.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      });
    }
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const validation = form.querySelector('.form-validation');
      validation.textContent = '';
      if (!form.reportValidity()) return;
      const values = readForm(route, form);
      const submit = root.querySelector('[form="cms-record-form"][type="submit"]');
      submit.disabled = true;
      try {
        const path = `/api/cms/admin/${route}${isEdit ? `/${record.id}` : ''}`;
        await request(path, { method: isEdit ? 'PUT' : 'POST', body: JSON.stringify(values) });
        root.querySelector('#admin-modal-root').replaceChildren();
        await load(route);
        notify(`${config.singular[0].toUpperCase()}${config.singular.slice(1)} ${isEdit ? 'updated' : 'created'} successfully.`);
      } catch (error) {
        validation.textContent = error.message;
        if (error.fieldErrors) {
          const firstField = Object.keys(error.fieldErrors)[0];
          validation.textContent = `${error.fieldErrors[firstField]} ${error.message}`;
          form.elements.namedItem(firstField.split('.')[0])?.focus();
        }
        submit.disabled = false;
      }
    });
  }

  function readForm(route, form) {
    const values = {};
    for (const item of configurations[route].fields) {
      const control = form.elements.namedItem(item.name);
      if (!control) continue;
      if (item.type === 'multiselect') values[item.name] = [...control.selectedOptions].map(option => option.value);
      else if (item.name === 'is_visible' || item.name === 'is_featured') values[item.name] = control.value === 'true';
      else if (item.type === 'number') values[item.name] = Number(control.value);
      else values[item.name] = control.value.trim();
    }
    if (route === 'courses') {
      values.learning_outcomes = values.learning_outcomes.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      values.syllabus = values.syllabus.split(/\r?\n/).map(parsePair).filter(item => item.title && item.lessons);
      values.faqs = values.faqs.split(/\r?\n/).map(parsePair).filter(item => item.title && item.lessons).map(item => ({ q: item.title, a: item.lessons }));
    }
    return values;
  }

  function parsePair(line) {
    const separator = line.indexOf('|');
    if (separator < 0) return { title: '', lessons: '' };
    return { title: line.slice(0, separator).trim(), lessons: line.slice(separator + 1).trim() };
  }

  function preview(route, record) {
    const config = configurations[route];
    const entries = config.fields.map(item => {
      const value = record[item.name];
      const output = Array.isArray(value)
        ? value.map(item => typeof item === 'object' ? Object.values(item).join(' — ') : item).join('\n')
        : String(value ?? '—');
      return `<div class="detail-field"><span>${esc(item.label)}</span><strong>${esc(output || '—')}</strong></div>`;
    }).join('');
    showModal(modalFrame({
      title: `${config.singular[0].toUpperCase()}${config.singular.slice(1)} preview`,
      subtitle: 'Preview of the saved CMS fields. Plain text is escaped on public pages.',
      body: `<div class="record-detail-grid">${entries}</div>`,
      footer: '<button class="admin-button button-light" type="button" data-modal-close>Close preview</button>'
    }));
  }

  async function toggle(route, record) {
    const values = { ...record, status: record.status === 'published' && record.is_visible ? 'draft' : 'published', is_visible: true };
    try {
      await request(`/api/cms/admin/${route}/${record.id}`, { method: 'PUT', body: JSON.stringify(values) });
      await load(route);
      notify(`${configurations[route].singular} publication status updated.`);
    } catch (error) {
      notify(error.message, 'error');
    }
  }

  function confirmDelete(route, record) {
    const config = configurations[route];
    showModal(modalFrame({
      title: `Delete ${config.singular}?`,
      subtitle: 'This permanently removes the selected CMS record.',
      body: `<p class="cms-delete-copy"><strong>${esc(record.title || record.heading || record.name || record.slug)}</strong> will be removed. This action cannot be undone.</p>`,
      footer: `<button class="admin-button button-light" type="button" data-modal-close>Cancel</button><span class="modal-footer-spacer"></span><button class="admin-button button-danger" type="button" data-cms-delete-confirm>Delete record</button>`
    }));
    root.querySelector('[data-cms-delete-confirm]').addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await request(`/api/cms/admin/${route}/${record.id}`, { method: 'DELETE' });
        root.querySelector('#admin-modal-root').replaceChildren();
        await load(route);
        notify(`${config.singular[0].toUpperCase()}${config.singular.slice(1)} deleted.`);
      } catch (error) {
        button.disabled = false;
        notify(error.message, 'error');
      }
    });
  }

  function showModal(html) {
    const target = root.querySelector('#admin-modal-root');
    target.innerHTML = html;
    const backdrop = target.querySelector('.modal-backdrop');
    backdrop.querySelector('[role="dialog"]')?.focus();
    backdrop.querySelectorAll('[data-modal-close]').forEach(button => button.addEventListener('click', () => target.replaceChildren()));
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) target.replaceChildren();
    });
  }

  window.AdminCMS = { handles, render, bind };
})();
