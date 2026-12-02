const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const app = require('../backend/app');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
});

test('the admin dashboard requires an authenticated administrator', async () => {
  const response = await fetch(`${baseUrl}/admin/`, { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/auth/admin-login.html');
});

test('the admin dashboard shell remains available to authenticated sessions', async () => {
  const response = await fetch(`${baseUrl}/admin/index.html`, { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/auth/admin-login.html');
});

test('admin styles and modular scripts are served by Express', async () => {
  for (const asset of [
    '/admin/css/admin.css',
    '/admin/js/data.js',
    '/admin/js/components.js',
    '/admin/js/app.js',
    '/admin/js/lms-admin.js',
    '/admin/js/stage10-ops.js',
    '/js/data/courses.js'
  ]) {
    const response = await fetch(`${baseUrl}${asset}`);
    assert.equal(response.status, 200, `${asset} should load`);
  }
});

test('admin LMS includes assignment edit and calendar create, edit, and delete controls', async () => {
  const response = await fetch(`${baseUrl}/admin/js/lms-admin.js`);
  const script = await response.text();
  assert.match(script, /data-edit-assignment/);
  assert.match(script, /method:id\?'PUT':'POST'/);
  assert.match(script, /data-edit-event/);
  assert.match(script, /\/api\/lms\/admin\/events\/\$\{button\.dataset\.deleteEvent\}/);
});

test('course administration exposes filters, analytics, safe archive, and curriculum edits', async () => {
  const [cmsResponse, lmsResponse] = await Promise.all([
    fetch(`${baseUrl}/admin/js/cms.js`),
    fetch(`${baseUrl}/admin/js/lms-admin.js`)
  ]);
  assert.equal(cmsResponse.status, 200);
  assert.equal(lmsResponse.status, 200);
  const cms = await cmsResponse.text();
  const lms = await lmsResponse.text();
  for (const selector of ['data-course-status', 'data-course-category', 'data-course-visibility']) assert.match(cms, new RegExp(selector));
  for (const metric of ['enrollment_count', 'average_progress']) assert.match(cms, new RegExp(metric));
  assert.match(cms, /\/api\/cms\/admin\/courses\/\$\{record\.id\}\/archive/);
  assert.match(lms, /data-edit-module-form/);
  assert.match(lms, /data-edit-lesson-form/);
  assert.match(lms, /\/api\/lms\/admin\/modules\/\$\{form\.dataset\.editModuleForm\}/);
  assert.match(lms, /\/api\/lms\/admin\/lessons\/\$\{lesson\.id\}/);
  assert.match(lms, /data-delete-module/);
  assert.match(lms, /\/api\/lms\/admin\/modules\/\$\{button\.dataset\.deleteModule\}/);
  assert.match(lms, /data-delete-lesson/);
  assert.match(lms, /\/api\/lms\/admin\/lessons\/\$\{button\.dataset\.deleteLesson\}/);
  assert.match(lms, /saved student progress\? This cannot be undone/);
  assert.match(lms, /name="resourceFile" type="file"/);
  assert.match(lms, /\/api\/lms\/admin\/materials/);
});

test('batch administration uses searchable filters and managed roster dialogs', async () => {
  const response = await fetch(`${baseUrl}/admin/js/stage10-ops.js`);
  const script = await response.text();
  assert.equal(response.status, 200);
  for (const marker of ['data-batch-filters', 'name="status"', 'name="course"', 'name="trainer"', 'data-batch-dialog', 'data-roster-dialog', 'data-roster-action', 'data-batch-archive']) {
    assert.ok(script.includes(marker), `Batch UI should include ${marker}.`);
  }
  assert.match(script, /window\.AdminWorkspace\?\.toast/);
  assert.doesNotMatch(script, /prompt\(/);
  const cssResponse = await fetch(`${baseUrl}/admin/css/admin.css`);
  assert.equal(cssResponse.status, 200);
});

test('activity history UI exposes scoped filters, readable audit rows, pagination, and clearing', async () => {
  const response = await fetch(`${baseUrl}/admin/js/stage10-ops.js`);
  const script = await response.text();
  assert.equal(response.status, 200);
  for (const marker of ['name="adminId"', 'name="action"', 'name="module"', 'name="from"', 'name="to"', 'data-activity-clear', 'data-page=', 'timeZoneName', 'Administrator #']) {
    assert.ok(script.includes(marker), `Activity history should include ${marker}.`);
  }
  assert.ok(script.includes("['q','adminId','action','module','from','to']"));
  assert.match(script, /\/api\/admin\/activity\?/);
});

test('CMS write APIs require administrator authentication', async () => {
  const response = await fetch(`${baseUrl}/api/cms/admin/courses`, { method: 'POST' });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), {
    status: 'error',
    message: 'Authentication required.'
  });
});

test('the public website remains available while the admin is protected', async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /data-page="home"/);
  const admin = await fetch(`${baseUrl}/admin/`, { redirect: 'manual' });
  assert.equal(admin.status, 302);
});

test('public enquiry forms bind to the persisted enquiry API', async () => {
  const [home, contact, script] = await Promise.all([
    fetch(`${baseUrl}/`),
    fetch(`${baseUrl}/contact.html`),
    fetch(`${baseUrl}/js/site.js`)
  ]);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /data-page="home"/);
  assert.equal(contact.status, 200);
  assert.match(await contact.text(), /data-page="contact"/);
  const source = await script.text();
  assert.match(source, /data-enquiry-form/);
  assert.match(source, /querySelectorAll\('\[data-enquiry-form\]'\)/);
  assert.match(source, /fetch\('\/api\/public\/enquiries'/);
  assert.doesNotMatch(source, /querySelectorAll\('\[data-demo-form\]'\)/);
});

test('admin enquiry detail panel uses dashboard form styles and preserves an empty follow-up date', () => {
  const ops = fs.readFileSync(path.join(__dirname, '../frontend/admin/js/stage10-ops.js'), 'utf8');
  const styles = fs.readFileSync(path.join(__dirname, '../frontend/admin/css/admin.css'), 'utf8');
  const shell = fs.readFileSync(path.join(__dirname, '../frontend/admin/index.html'), 'utf8');
  assert.match(shell, /\/admin\/css\/admin\.css/);
  assert.match(ops, /class="panel enquiry-detail-card"/);
  assert.match(ops, /class="form-field"[^>]*>Status/);
  assert.match(ops, /name="assignedAdminId"/);
  assert.match(ops, /request\('\/api\/admin\/enquiries\/assignees'\)/);
  assert.doesNotMatch(ops, /name="assignedAdminId" type="number"/);
  assert.match(ops, /name="followUpAt" type="datetime-local" value="\$\{esc\(dateTimeLocal\(e\.follow_up_at\)\)\}"/);
  assert.match(ops, /if\(!value\)return ''/);
  assert.match(ops, /data-enquiry-history class="enquiry-history-form"/);
  assert.match(ops, /class="enquiry-timeline"/);
  assert.match(styles, /\.enquiry-detail-card \.admin-form-grid/);
  assert.match(styles, /\.enquiry-timeline-item/);
  assert.match(styles, /@media\(max-width:760px\)[\s\S]*?\.enquiry-detail-card/);
});

test('student management combines filters and renders responsive enrollment details with dashboard toasts', () => {
  const ops = fs.readFileSync(path.join(__dirname, '../frontend/admin/js/stage10-ops.js'), 'utf8');
  const styles = fs.readFileSync(path.join(__dirname, '../frontend/admin/css/admin.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '../frontend/admin/js/app.js'), 'utf8');
  assert.match(ops, /Object\.fromEntries\(Object\.entries\(values\)\.filter/);
  assert.match(ops, /\['q','status','from','to'\]/);
  assert.match(ops, /name="from"/);
  assert.match(ops, /name="to"/);
  assert.match(ops, /Enrollment history/);
  assert.match(ops, /aria-valuenow=/);
  assert.match(ops, /Student profile updated\./);
  assert.match(ops, /Enquiry changes saved\./);
  assert.match(app, /window\.AdminWorkspace = \{ refreshEnquiryCount, toast \}/);
  assert.match(styles, /\.student-filter-form/);
  assert.match(styles, /\.student-enrollment-card/);
  assert.match(styles, /@media\(max-width:760px\)[\s\S]*?\.student-detail-card/);
});
