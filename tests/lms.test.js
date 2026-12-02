const assert = require('node:assert/strict');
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

test('the student LMS requires a signed-in student account', async () => {
  const response = await fetch(`${baseUrl}/lms/`, { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/auth/student-login.html');
  const shell = await fetch(`${baseUrl}/lms/index.html`, { redirect: 'manual' });
  assert.equal(shell.status, 302);
  assert.equal(shell.headers.get('location'), '/auth/student-login.html');
});

test('the LMS shell, styles and modular demo datasets are served by Express', async () => {
  const assets = [
    '/lms/css/lms.css',
    '/lms/js/app.js',
    '/lms/js/lms-real.js',
    '/lms/js/components.js',
    '/lms/js/data/helpers.js',
    '/lms/js/data/students.js',
    '/lms/js/data/courses.js',
    '/lms/js/data/modules.js',
    '/lms/js/data/lessons.js',
    '/lms/js/data/assignments.js',
    '/lms/js/data/materials.js',
    '/lms/js/data/live-classes.js',
    '/lms/js/data/announcements.js',
    '/lms/js/data/certificates.js',
    '/lms/js/data/notifications.js',
    '/lms/js/data/calendar-events.js',
    '/lms/assets/materials/java-learning-plan.txt',
    '/lms/assets/materials/python-project-checklist.txt'
  ];
  for (const asset of assets) {
    const response = await fetch(`${baseUrl}${asset}`);
    assert.equal(response.status, 200, `${asset} should load`);
  }
});

test('student LMS connects assignment attachments and profile picture controls to persistent APIs', async () => {
  const [response, stylesheet] = await Promise.all([
    fetch(`${baseUrl}/lms/js/lms-real.js`),
    fetch(`${baseUrl}/lms/css/lms.css`)
  ]);
  const script = await response.text();
  const css = await stylesheet.text();
  assert.match(script, /multipartRequest\(`\/api\/lms\/assignments/);
  assert.match(script, /\/api\/lms\/profile\/picture/);
  assert.match(script, /student\.avatarUrl/);
  assert.match(css, /lms-real-profile-image/);
  assert.match(script, /materials:'\/api\/lms\/materials'/);
  assert.match(script, /href="#\/materials"/);
});

test('lesson material upload and download routes require authentication', async () => {
  for (const [route, method] of [
    ['/api/lms/materials', 'GET'],
    ['/api/lms/materials/1', 'GET'],
    ['/api/lms/admin/materials', 'POST']
  ]) {
    const response = await fetch(`${baseUrl}${route}`, { method });
    assert.equal(response.status, 401, `${method} ${route} should require authentication`);
    assert.deepEqual(await response.json(), {
      status: 'error',
      message: 'Authentication required.'
    });
  }
});

test('LMS API routes require authentication', async () => {
  for (const route of [
    '/api/lms/courses', '/api/lms/dashboard', '/api/lms/assignments', '/api/lms/notes',
    '/api/lms/calendar', '/api/lms/notifications', '/api/lms/certificates', '/api/lms/support',
    '/api/lms/admin/assignments', '/api/lms/admin/submissions', '/api/lms/admin/support', '/api/lms/admin/events'
  ]) {
    const response = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
    assert.equal(response.status, 401, `${route} should require authentication`);
    assert.deepEqual(await response.json(), {
      status: 'error',
      message: 'Authentication required.'
    });
  }
});

test('the public website remains available while admin and LMS routes are protected', async () => {
  for (const [route, expectedStatus, expected] of [['/', 200, 'data-page="home"'], ['/admin/', 302, '/auth/admin-login.html'], ['/lms/', 302, '/auth/student-login.html']]) {
    const response = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
    assert.equal(response.status, expectedStatus, `${route} should have the expected access status`);
    if (expectedStatus === 200) assert.match(await response.text(), new RegExp(expected));
    else assert.equal(response.headers.get('location'), expected);
  }
});
