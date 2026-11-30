require('dotenv').config({ path: require('node:path').resolve(__dirname, '..', '.env') });

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

const testDatabase = process.env.AUTH_TEST_DB_NAME;

test('database-backed authentication lifecycle (dedicated database only)', {
  skip: testDatabase ? false : 'Set AUTH_TEST_DB_NAME to a dedicated nextgen_academy_test_* database.'
}, async () => {
  assert.match(testDatabase, /^nextgen_academy_test_[a-z0-9_]+$/i, 'Refusing to use a database not explicitly named for tests.');
  process.env.DB_NAME = testDatabase;
  for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM']) delete process.env[key];
  execFileSync(process.execPath, [path.resolve(__dirname, '..', 'scripts', 'migrate.js')], {
    cwd: path.resolve(__dirname, '..'),
    stdio: 'inherit',
    env: process.env
  });

  const bcrypt = require('bcrypt');
  const app = require('../backend/app');
  const { getConnectionPool, closeDatabasePool } = require('../backend/config/database');
  // Model separate clients behind loopback so recovery tests keep independent rate-limit buckets.
  app.set('trust proxy', 'loopback');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let sessionCookie = '';
  let csrfToken = '';
  const csrfTokens = new Set();
  const sessionIds = new Set();
  const marker = crypto.randomBytes(6).toString('hex');
  const studentEmail = `stage6-student-${marker}@example.test`;
  const adminEmail = `stage6-admin-${marker}@example.test`;
  const unverifiedEmail = `stage6-unverified-${marker}@example.test`;
  const oldPassword = 'IntegrationTestPassword123!';
  const newPassword = 'UpdatedIntegrationPassword456!';
  let studentId;
  let adminId;
  let unverifiedId;

  async function request(route, options = {}) {
    const method = options.method || 'GET';
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    if (method !== 'GET' && options.csrf !== false) {
      if (!csrfToken) {
        const csrfResponse = await request('/api/auth/csrf', { csrf: false });
        const csrf = await csrfResponse.json();
        csrfToken = csrf.csrfToken;
        csrfTokens.add(csrfToken);
      }
      headers['X-CSRF-Token'] = csrfToken;
    }
    if (sessionCookie) headers.Cookie = sessionCookie;
    if (options.clientIp) headers['X-Forwarded-For'] = options.clientIp;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${baseUrl}${route}`, {
      ...options,
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      redirect: 'manual'
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) {
      sessionCookie = setCookie.split(';', 1)[0];
      const cookieValue = decodeURIComponent(sessionCookie.slice('nga.sid='.length));
      const signatureSeparator = cookieValue.lastIndexOf('.');
      if (cookieValue.startsWith('s:') && signatureSeparator > 2) {
        sessionIds.add(cookieValue.slice(2, signatureSeparator));
      }
    }
    return response;
  }

  try {
    const connection = getConnectionPool();
    const adminHash = await bcrypt.hash(oldPassword, 4);
    const [adminResult] = await connection.execute(
      'INSERT INTO admins (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
      ['Integration Administrator', adminEmail, adminHash, 'admin']
    );
    adminId = adminResult.insertId;

    let response = await request('/api/auth/student/register', {
      method: 'POST',
      body: { name: 'Invalid Registration', email: 'bad', phone: '123', password: 'short', termsAccepted: true }
    });
    assert.equal(response.status, 400);

    response = await request('/api/auth/student/register', {
      method: 'POST',
      body: { name: "Test O'Learner", email: studentEmail, phone: '+1 202 555 0184', password: oldPassword, termsAccepted: true }
    });
    assert.equal(response.status, 201);
    const registration = await response.json();
    assert.equal(registration.emailVerificationRequired, false);
    studentId = registration.user.id;

    const [storedStudents] = await connection.execute('SELECT password_hash, is_verified FROM students WHERE id = ?', [studentId]);
    assert.match(storedStudents[0].password_hash, /^\$2[aby]\$12\$/);
    assert.notEqual(storedStudents[0].password_hash, oldPassword);
    assert.equal(storedStudents[0].is_verified, 1);
    const [[registrationAudit]] = await connection.execute("SELECT COUNT(*) total FROM admin_activity_logs WHERE action='student.registered' AND entity_type='student' AND entity_id=? AND admin_id IS NULL", [studentId]);
    assert.equal(Number(registrationAudit.total), 1, 'Successful public student registration should produce one non-sensitive audit event.');

    response = await request('/api/auth/student/register', {
      method: 'POST',
      body: { name: 'Duplicate Student', email: studentEmail, phone: '+1 202 555 0184', password: oldPassword, termsAccepted: true }
    });
    assert.equal(response.status, 409);
    const [[duplicateRegistrationAudit]] = await connection.execute("SELECT COUNT(*) total FROM admin_activity_logs WHERE action='student.registered' AND entity_type='student' AND entity_id=?", [studentId]);
    assert.equal(Number(duplicateRegistrationAudit.total), 1, 'Failed duplicate registration must not produce an additional success event.');

    response = await request('/api/auth/student/login', { method: 'POST', body: { email: studentEmail, password: 'incorrect-password' } });
    assert.equal(response.status, 401);
    response = await request('/api/auth/student/login', { method: 'POST', body: { email: studentEmail, password: oldPassword } });
    assert.equal(response.status, 200);
    csrfToken = (await response.json()).csrfToken;
    csrfTokens.add(csrfToken);

    response = await request('/api/auth/student/profile');
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.email, studentEmail);
    response = await request('/api/auth/admin/profile');
    assert.equal(response.status, 403);

    const rawResetToken = crypto.randomBytes(32).toString('hex');
    const resetHash = crypto.createHash('sha256').update(rawResetToken).digest('hex');
    await connection.execute(
      'INSERT INTO password_reset_tokens (student_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE))',
      [studentId, resetHash]
    );
    response = await request('/api/auth/reset-password', {
      method: 'POST',
      body: { token: rawResetToken, type: 'student', password: newPassword }
    });
    assert.equal(response.status, 200);
    response = await request('/api/auth/reset-password', {
      method: 'POST',
      body: { token: rawResetToken, type: 'student', password: oldPassword }
    });
    assert.equal(response.status, 400);
    response = await request('/api/auth/student/profile');
    assert.equal(response.status, 401, 'Password reset invalidates existing authenticated sessions.');
    sessionCookie = '';
    csrfToken = '';

    response = await request('/api/auth/student/login', { method: 'POST', body: { email: studentEmail, password: oldPassword } });
    assert.equal(response.status, 401);
    response = await request('/api/auth/student/login', { method: 'POST', body: { email: studentEmail, password: newPassword } });
    assert.equal(response.status, 200);
    csrfToken = (await response.json()).csrfToken;

    const expiredToken = crypto.randomBytes(32).toString('hex');
    await connection.execute(
      'INSERT INTO password_reset_tokens (student_id, token_hash, expires_at) VALUES (?, ?, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE))',
      [studentId, crypto.createHash('sha256').update(expiredToken).digest('hex')]
    );
    response = await request('/api/auth/reset-password', {
      method: 'POST',
      body: { token: expiredToken, type: 'student', password: oldPassword }
    });
    assert.equal(response.status, 400);

    const unverifiedHash = await bcrypt.hash(oldPassword, 4);
    const [unverifiedResult] = await connection.execute(
      'INSERT INTO students (name, email, phone, password_hash, is_active, is_verified) VALUES (?, ?, ?, ?, 1, 0)',
      ['Unverified Student', unverifiedEmail, '+1 202 555 0185', unverifiedHash]
    );
    unverifiedId = unverifiedResult.insertId;
    const verifyToken = crypto.randomBytes(32).toString('hex');
    await connection.execute(
      'INSERT INTO email_verification_tokens (student_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR))',
      [unverifiedId, crypto.createHash('sha256').update(verifyToken).digest('hex')]
    );
    response = await request('/api/auth/student/login', { method: 'POST', body: { email: unverifiedEmail, password: oldPassword } });
    assert.equal(response.status, 401);
    response = await request('/api/auth/verify-email', {
      method: 'POST',
      body: { token: verifyToken },
      clientIp: '203.0.113.42'
    });
    assert.equal(response.status, 200);
    response = await request('/api/auth/verify-email', {
      method: 'POST',
      body: { token: verifyToken },
      clientIp: '203.0.113.42'
    });
    assert.equal(response.status, 400);

    response = await request('/api/auth/admin/login', { method: 'POST', body: { email: adminEmail, password: oldPassword } });
    assert.equal(response.status, 200);
    csrfToken = (await response.json()).csrfToken;
    csrfTokens.add(csrfToken);
    response = await request('/api/auth/admin/profile');
    assert.equal(response.status, 200);
    response = await request('/api/auth/student/profile');
    assert.equal(response.status, 403);

    response = await request('/api/auth/logout', { method: 'POST' });
    assert.equal(response.status, 204);
    sessionCookie = '';
    csrfToken = '';
    response = await request('/api/auth/me');
    assert.equal((await response.json()).authenticated, false);

    const beforeRecovery = await connection.execute('SELECT COUNT(*) AS count FROM password_reset_tokens WHERE admin_id = ?', [adminId]);
    response = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: adminEmail, type: 'admin' }
    });
    assert.equal(response.status, 503, 'Recovery must report unconfigured email delivery and not claim an email was sent.');
    const [afterRecovery] = await connection.execute('SELECT COUNT(*) AS count FROM password_reset_tokens WHERE admin_id = ?', [adminId]);
    assert.equal(afterRecovery[0].count, beforeRecovery[0][0].count);
  } finally {
    await new Promise(resolve => server.close(resolve));
    try {
      const pool = getConnectionPool();
      const cleanup = [];
      const trackedSessionIds = [...sessionIds];
      if (trackedSessionIds.length) {
        cleanup.push(pool.execute(
          `DELETE FROM sessions WHERE session_id IN (${trackedSessionIds.map(() => '?').join(',')})`,
          trackedSessionIds
        ));
      }
      const trackedCsrfTokens = [...csrfTokens];
      if (trackedCsrfTokens.length) {
        cleanup.push(pool.execute(
          `DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data, '$.csrfToken')) IN (${trackedCsrfTokens.map(() => '?').join(',')})`,
          trackedCsrfTokens
        ));
      }
      const studentIds = [studentId, unverifiedId].filter(Boolean);
      if (studentIds.length) {
        cleanup.push(pool.execute(
          `DELETE FROM admin_activity_logs WHERE action='student.registered' AND entity_type='student' AND entity_id IN (${studentIds.map(() => '?').join(',')}) AND admin_id IS NULL`,
          studentIds
        ));
      }
      if (studentIds.length) {
        cleanup.push(pool.execute(
          `DELETE FROM students WHERE id IN (${studentIds.map(() => '?').join(',')})`,
          studentIds
        ));
      }
      if (adminId) cleanup.push(pool.execute('DELETE FROM admins WHERE id = ?', [adminId]));
      const cleanupResults = await Promise.allSettled(cleanup);
      const cleanupErrors = cleanupResults
        .filter(result => result.status === 'rejected')
        .map(result => result.reason);
      if (cleanupErrors.length) {
        throw new AggregateError(cleanupErrors, 'Authentication integration test cleanup failed.');
      }
    } finally {
      await closeDatabasePool();
    }
  }
});
