const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.resolve(__dirname, '../frontend/admin/js/stage10-ops.js'), 'utf8');

function createActivityPage() {
  const requests = [];
  const filterValues = { q: '', adminId: '', action: '', module: '', from: '', to: '' };
  const form = { elements: Object.fromEntries(Object.keys(filterValues).map(key => [key, { value: '' }])) };
  const clear = {};
  const next = { dataset: { page: '2' }, disabled: false };
  const previous = { dataset: { page: '0' }, disabled: true };
  const root = {
    html: '',
    set innerHTML(value) { this.html = value; },
    get innerHTML() { return this.html; },
    querySelector(selector) {
      if (selector === '[data-activity-filters]') return form;
      if (selector === '[data-activity-clear]') return clear;
      return null;
    },
    querySelectorAll(selector) { return selector === '[data-page]' ? [previous, next] : []; }
  };
  const payload = {
    items: [{ id: 1, admin_id: 2, admin_name: 'Admin', action: 'course.updated', entity_type: 'course', entity_id: 5, created_at: '2026-12-28T10:00:00Z' }],
    pagination: { page: 1, limit: 50, total: 1, pages: 2 },
    admins: [{ id: 2, name: 'Admin', email: 'admin@example.test' }],
    actions: ['course.updated'],
    modules: ['course']
  };
  const window = {};
  vm.runInNewContext(source, {
    window,
    location: { hash: '#/activity' },
    URLSearchParams,
    Date,
    Intl,
    fetch: async url => {
      requests.push(String(url));
      return { ok: true, json: async () => payload };
    }
  });
  return { requests, filterValues, form, clear, next, root, page: window.Stage10Ops };
}

test('Activity History initial render and refresh use valid defaults and render timestamps', async () => {
  const app = createActivityPage();
  await app.page.render('activity', app.root);
  assert.equal(app.requests[0], '/api/admin/activity?page=1&limit=50');
  assert.match(app.root.innerHTML, /Activity history/);
  assert.match(app.root.innerHTML, /28 Dec 2026/);

  await app.page.render('activity', app.root);
  assert.equal(app.requests[1], '/api/admin/activity?page=1&limit=50');
  assert.match(app.root.innerHTML, /Administrator #2/);
});

test('Activity History pagination and filters keep the paged request path', async () => {
  const app = createActivityPage();
  await app.page.render('activity', app.root);
  await app.next.onclick();
  assert.equal(app.requests[1], '/api/admin/activity?page=2&limit=50');

  Object.assign(app.form.elements, {
    q: { value: 'trainer' }, adminId: { value: '2' }, action: { value: 'course.updated' },
    module: { value: 'course' }, from: { value: '2026-12-01' }, to: { value: '2026-12-28' }
  });
  app.form.onsubmit({ preventDefault() {}, currentTarget: app.form });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.requests[2], '/api/admin/activity?page=1&limit=50&q=trainer&adminId=2&action=course.updated&module=course&from=2026-12-01&to=2026-12-28');
});
