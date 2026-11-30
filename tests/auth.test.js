const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../backend/app');
const {
  normalizeEmail,
  validateEmail,
  validatePhone,
  validatePassword,
  validateName
} = require('../backend/auth/validation');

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

test('all Stage 5 authentication pages are served by Express', async () => {
  const pages = [
    '/auth/student-login.html',
    '/auth/student-signup.html',
    '/auth/forgot-password.html',
    '/auth/reset-password.html',
    '/auth/admin-login.html'
  ];
  for (const route of pages) {
    const response = await fetch(`${baseUrl}${route}`);
    assert.equal(response.status, 200, `${route} should load`);
    assert.match(response.headers.get('content-type'), /text\/html/);
  }
});

test('shared authentication styles and script are served', async () => {
  for (const asset of ['/auth/auth.css', '/auth/auth.js']) {
    const response = await fetch(`${baseUrl}${asset}`);
    assert.equal(response.status, 200, `${asset} should load`);
  }
});

test('authentication pages contain required demo forms and navigation', async () => {
  const checks = [
    ['/auth/student-login.html', /id="student-login-form"/, /\/auth\/student-signup\.html/, /\/auth\/forgot-password\.html/],
    ['/auth/student-signup.html', /id="student-signup-form"/, /\/auth\/student-login\.html/, /password-meter/],
    ['/auth/forgot-password.html', /id="forgot-form"/, /\/auth\/student-login\.html/, /Administrator/],
    ['/auth/reset-password.html', /id="reset-form"/, /\/auth\/auth\.js/, /\/auth\/student-login\.html/],
    ['/auth/admin-login.html', /id="admin-login-form"/, /\/auth\/auth\.js/, /public student registration cannot create admin access/],
    ['/auth/verify-email.html', /verification-status/, /\/auth\/auth\.js/]
  ];
  for (const [route, ...patterns] of checks) {
    const response = await fetch(`${baseUrl}${route}`);
    const html = await response.text();
    patterns.forEach(pattern => assert.match(html, pattern));
  }
});

test('public website student login link points to the authentication page', async () => {
  const response = await fetch(`${baseUrl}/`);
  const html = await response.text();
  assert.match(html, /data-page="home"/);

  const responseText = await fetch(`${baseUrl}/js/site.js`).then(value => value.text());
  assert.match(responseText, /href="\/auth\/student-login\.html"/);
});

test('authentication endpoints expose account state and deny anonymous profile access', async () => {
  const me = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { authenticated: false, user: null });
  for (const route of ['/api/auth/student/profile', '/api/auth/admin/profile']) {
    const response = await fetch(`${baseUrl}${route}`);
    assert.equal(response.status, 401);
  }
});

test('mutating authentication requests require a session CSRF token', async () => {
  const response = await fetch(`${baseUrl}/api/auth/student/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Student Name', email: 'student@example.test', phone: '+1 202 555 0111', password: 'longTestPassword123!', termsAccepted: true })
  });
  assert.equal(response.status, 403);
});

test('dashboard and LMS HTML routes deny anonymous requests', async () => {
  for (const [route, destination] of [['/admin/', '/auth/admin-login.html'], ['/lms/', '/auth/student-login.html']]) {
    const response = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), destination);
  }
});

test('server-side auth validators normalize and reject malformed account fields', () => {
  assert.equal(normalizeEmail('  User@Example.Test '), 'user@example.test');
  assert.equal(validateEmail('User@Example.Test'), true);
  assert.equal(validateEmail('user@invalid'), false);
  assert.equal(validateEmail(`a${'x'.repeat(250)}@example.test`), false);
  assert.equal(validatePhone('+1 (202) 555-0184'), true);
  assert.equal(validatePhone('call-me-please'), false);
  assert.equal(validatePhone('+1234567890123456'), false);
  assert.equal(validatePassword('LongPassword123!'), true);
  assert.equal(validatePassword('short'), false);
  assert.equal(validatePassword('é'.repeat(40)), false);
  assert.equal(validateName("Élodie O'Neil"), true);
  assert.equal(validateName('<script>alert(1)</script>'), false);
});
