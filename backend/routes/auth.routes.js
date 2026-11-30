const crypto = require('node:crypto');
const express = require('express');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const { getConnectionPool } = require('../config/database');
const { requireRole, getSessionAccount, destroySession } = require('../middleware/auth');
const { requireCsrf } = require('../middleware/csrf');
const { isEmailConfigured, sendAccountEmail } = require('../services/email.service');
const { recordAdminActivity } = require('../services/admin-activity');
const {
  normalizeEmail,
  validateEmail,
  validatePhone,
  validatePassword,
  validateName
} = require('../auth/validation');

const router = express.Router();
router.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});
const passwordCost = 12;
const resetLifetimeMinutes = 60;
const verificationLifetimeHours = 24;
const recoveryResponseMessage = 'If an active account uses that address, a recovery email attempt was made. This response does not confirm account existence or email delivery.';
const verificationResponseMessage = 'If an unverified account uses that address, a verification email attempt was made. This response does not confirm account existence or email delivery.';
const invalidCredentials = { status: 'error', message: 'Email or password is incorrect.' };

function jsonLimiter(limit, windowMs, message) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => response.status(429).json({ status: 'error', message })
  });
}

const registerLimiter = jsonLimiter(5, 60 * 60 * 1000, 'Too many registration attempts. Please try again later.');
const studentLoginLimiter = jsonLimiter(8, 15 * 60 * 1000, 'Too many sign-in attempts. Please try again later.');
const adminLoginLimiter = jsonLimiter(5, 15 * 60 * 1000, 'Too many sign-in attempts. Please try again later.');
const recoveryLimiter = jsonLimiter(4, 60 * 60 * 1000, 'Too many recovery attempts. Please try again later.');

function requestBody(request) {
  return request.body && typeof request.body === 'object' && !Array.isArray(request.body)
    ? request.body
    : {};
}

function randomToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function csrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

function publicAccount(account, type) {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    type,
    role: type === 'admin' ? account.role : null,
    phone: type === 'student' ? account.phone : undefined,
    avatarUrl: type === 'student' && account.profile_image_file ? '/api/lms/profile/picture' : undefined
  };
}

function regenerateSession(request) {
  return new Promise((resolve, reject) => {
    request.session.regenerate(error => error ? reject(error) : resolve());
  });
}

function saveSession(request) {
  return new Promise((resolve, reject) => {
    request.session.save(error => error ? reject(error) : resolve());
  });
}

function emailLink(path, token, type) {
  const baseUrl = process.env.APP_BASE_URL || 'http://localhost:3000';
  const url = new URL(path, baseUrl);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    const error = new Error('APP_BASE_URL must be an origin without credentials or a path.');
    error.code = 'MAIL_CONFIG_INVALID';
    throw error;
  }
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') {
    const error = new Error('Production account links must use HTTPS.');
    error.code = 'MAIL_CONFIG_INVALID';
    throw error;
  }
  url.searchParams.set('token', token);
  if (type) url.searchParams.set('type', type);
  return url.toString();
}

function htmlEmailLink(url, label) {
  return `<p><a href="${url}">${label}</a></p><p>If you did not request this, you can ignore this message.</p>`;
}

async function sendVerificationEmail(email, token) {
  const link = emailLink('/auth/verify-email.html', token);
  await sendAccountEmail({
    to: email,
    subject: 'Verify your NextGen Academy account',
    text: `Verify your email within ${verificationLifetimeHours} hours: ${link}`,
    html: `<p>Confirm your NextGen Academy email address.</p>${htmlEmailLink(link, 'Verify email')}`
  });
}

async function sendResetEmail(email, token, type) {
  const link = emailLink('/auth/reset-password.html', token, type);
  await sendAccountEmail({
    to: email,
    subject: 'Reset your NextGen Academy password',
    text: `Reset your password within ${resetLifetimeMinutes} minutes: ${link}`,
    html: `<p>A password reset was requested for your NextGen Academy account.</p>${htmlEmailLink(link, 'Reset password')}`
  });
}

function handleError(response, error) {
  if (error.code === 'ER_DUP_ENTRY') {
    return response.status(409).json({ status: 'error', message: 'An account with this email address already exists.' });
  }
  if (['MAIL_NOT_CONFIGURED', 'MAIL_CONFIG_INCOMPLETE', 'MAIL_CONFIG_INVALID'].includes(error.code)) {
    return response.status(503).json({ status: 'error', message: 'Email delivery is not configured. Contact the site administrator.' });
  }
  throw error;
}

router.get('/csrf', (request, response) => {
  request.session.csrfToken ||= csrfToken();
  response.set('Cache-Control', 'no-store');
  response.json({ csrfToken: request.session.csrfToken });
});

router.get('/me', async (request, response, next) => {
  try {
    const user = await getSessionAccount(request);
    response.set('Cache-Control', 'no-store');
    response.json({ authenticated: Boolean(user), user });
  } catch (error) {
    next(error);
  }
});

router.post('/student/register', registerLimiter, requireCsrf, async (request, response, next) => {
  const body = requestBody(request);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const password = body.password;
  const errors = {};
  if (!validateName(name)) errors.name = 'Enter a valid name (2 to 100 characters).';
  if (!validateEmail(email)) errors.email = 'Enter a valid email address.';
  if (!validatePhone(phone)) errors.phone = 'Enter a valid phone number.';
  if (!validatePassword(password)) errors.password = 'Password must be 12 to 72 UTF-8 bytes.';
  if (body.termsAccepted !== true) errors.termsAccepted = 'Accept the terms to register.';
  if (Object.keys(errors).length) {
    return response.status(400).json({ status: 'error', message: 'Please correct the highlighted fields.', fieldErrors: errors });
  }

  let emailVerificationEnabled;
  try {
    emailVerificationEnabled = isEmailConfigured();
  } catch (error) {
    return handleError(response, error);
  }

  try {
    const passwordHash = await bcrypt.hash(password, passwordCost);
    const connection = await getConnectionPool().getConnection();
    const rawToken = emailVerificationEnabled ? randomToken() : null;
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute(
        'INSERT INTO students (name, email, phone, password_hash, is_active, is_verified) VALUES (?, ?, ?, ?, 1, ?)',
        [name, email, phone, passwordHash, emailVerificationEnabled ? 0 : 1]
      );
      await recordAdminActivity(connection, null, 'student.registered', 'student', result.insertId, { source: 'public_registration' });
      if (rawToken) {
        await connection.execute(
          'INSERT INTO email_verification_tokens (student_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? HOUR))',
          [result.insertId, hashToken(rawToken), verificationLifetimeHours]
        );
      }
      if (rawToken) {
        try {
          await sendVerificationEmail(email, rawToken);
        } catch (_emailError) {
          await connection.rollback();
          console.error('Verification email delivery failed.');
          return response.status(503).json({ status: 'error', message: 'Verification email could not be sent. Please try again later.' });
        }
      }
      await connection.commit();
      response.status(201).json({
        status: 'ok',
        message: emailVerificationEnabled
          ? 'Account created. Check your email to verify your address before signing in.'
          : 'Account created. Email verification is disabled until email delivery is configured.',
        emailVerificationRequired: emailVerificationEnabled,
        user: { id: result.insertId, name, email, type: 'student' }
      });
    } catch (error) {
      await connection.rollback();
      if (error.code === 'ER_DUP_ENTRY') return handleError(response, error);
      if (error.code && error.code.startsWith('MAIL_')) return handleError(response, error);
      return next(error);
    } finally {
      connection.release();
    }
  } catch (error) {
    next(error);
  }
});

async function authenticate(request, response, next, type) {
  const body = requestBody(request);
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!validateEmail(email) || password.length === 0 || Buffer.byteLength(password, 'utf8') > 1024) {
    return response.status(401).json(invalidCredentials);
  }

  try {
    const accountQuery = type === 'student'
      ? `SELECT s.id,s.name,s.email,s.password_hash,s.is_active,s.auth_version,s.phone,s.is_verified,pi.file_name AS profile_image_file FROM students s LEFT JOIN lms_student_profile_images pi ON pi.student_id=s.id WHERE s.email=? LIMIT 1`
      : `SELECT id,name,email,password_hash,is_active,auth_version,role FROM admins WHERE email=? LIMIT 1`;
    const [rows] = await getConnectionPool().execute(
      accountQuery,
      [email]
    );
    const account = rows[0];
    const candidateHash = account ? account.password_hash : DUMMY_PASSWORD_HASH;
    const passwordMatches = await bcrypt.compare(password, candidateHash);
    if (!account || !passwordMatches || !account.is_active || (type === 'student' && !account.is_verified)) {
      return response.status(401).json(invalidCredentials);
    }
    await regenerateSession(request);
    request.session.authUser = {
      id: account.id,
      type,
      authVersion: account.auth_version
    };
    request.session.csrfToken = csrfToken();
    request.session.cookie.maxAge = body.rememberMe === true ? 30 * 24 * 60 * 60 * 1000 : 8 * 60 * 60 * 1000;
    await saveSession(request);
    if (type === 'student') {
      await getConnectionPool().execute('INSERT INTO student_login_activity(student_id,last_login_at) VALUES(?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE last_login_at=VALUES(last_login_at)', [account.id]);
    } else {
      await getConnectionPool().execute('INSERT INTO admin_login_activity(admin_id,last_login_at) VALUES(?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE last_login_at=VALUES(last_login_at)', [account.id]);
      await getConnectionPool().execute('INSERT INTO admin_activity_logs(admin_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)', [account.id, 'admin.login', 'admin', account.id, JSON.stringify({})]);
    }
    response.set('Cache-Control', 'no-store');
    response.json({ status: 'ok', user: publicAccount(account, type), csrfToken: request.session.csrfToken });
  } catch (error) {
    next(error);
  }
}

const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), passwordCost);

router.post('/student/login', studentLoginLimiter, requireCsrf, (request, response, next) => {
  authenticate(request, response, next, 'student');
});

router.post('/admin/login', adminLoginLimiter, requireCsrf, (request, response, next) => {
  authenticate(request, response, next, 'admin');
});

router.post('/logout', requireCsrf, async (request, response, next) => {
  try {
    await destroySession(request);
    response.clearCookie('nga.sid', {
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });
    response.status(204).end();
  } catch (error) {
    next(error);
  }
});

router.post('/forgot-password', recoveryLimiter, requireCsrf, async (request, response, next) => {
  const body = requestBody(request);
  const email = normalizeEmail(body.email);
  const type = body.type === 'admin' ? 'admin' : body.type === 'student' ? 'student' : '';
  if (!validateEmail(email) || !type) {
    return response.status(400).json({ status: 'error', message: 'Enter a valid email address.' });
  }
  try {
    if (!isEmailConfigured()) {
      return response.status(503).json({ status: 'error', message: 'Password recovery is unavailable because email delivery is not configured.' });
    }
    const pool = getConnectionPool();
    const table = type === 'student' ? 'students' : 'admins';
    const [accounts] = await pool.execute(`SELECT id, email FROM ${table} WHERE email = ? AND is_active = 1 LIMIT 1`, [email]);
    const account = accounts[0] ? { ...accounts[0], type } : null;
    if (account) {
      const rawToken = randomToken();
      const tokenHash = hashToken(rawToken);
      const idColumn = account.type === 'student' ? 'student_id' : 'admin_id';
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await connection.execute(
          `DELETE FROM password_reset_tokens WHERE ${idColumn} = ? AND used_at IS NULL`,
          [account.id]
        );
        await connection.execute(
          `INSERT INTO password_reset_tokens (${idColumn}, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))`,
          [account.id, tokenHash, resetLifetimeMinutes]
        );
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
      try {
        await sendResetEmail(email, rawToken, account.type);
      } catch (error) {
        await pool.execute('DELETE FROM password_reset_tokens WHERE token_hash = ?', [tokenHash]);
        console.error('Password recovery email delivery failed.');
        if (error.code && error.code.startsWith('MAIL_')) return handleError(response, error);
        response.status(202).json({ status: 'ok', message: recoveryResponseMessage });
        return;
      }
      response.status(202).json({ status: 'ok', message: recoveryResponseMessage });
      return;
    }
    response.status(202).json({ status: 'ok', message: recoveryResponseMessage });
  } catch (error) {
    next(error);
  }
});

router.post('/reset-password', recoveryLimiter, requireCsrf, async (request, response, next) => {
  const body = requestBody(request);
  const token = typeof body.token === 'string' ? body.token : '';
  const type = body.type === 'admin' ? 'admin' : body.type === 'student' ? 'student' : '';
  const password = body.password;
  if (!/^[a-f0-9]{64}$/i.test(token) || !type || !validatePassword(password)) {
    return response.status(400).json({ status: 'error', message: 'The reset link or new password is invalid.' });
  }
  const table = type === 'student' ? 'students' : 'admins';
  const idColumn = type === 'student' ? 'student_id' : 'admin_id';
  const connection = await getConnectionPool().getConnection().catch(next);
  if (!connection) return;
  try {
    const passwordHash = await bcrypt.hash(password, passwordCost);
    await connection.beginTransaction();
    const [tokens] = await connection.execute(
      `SELECT id, ${idColumn} AS account_id FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP() FOR UPDATE`,
      [hashToken(token)]
    );
    const reset = tokens[0];
    if (!reset) {
      await connection.rollback();
      return response.status(400).json({ status: 'error', message: 'The reset link is invalid or has expired.' });
    }
    const [accountResult] = await connection.execute(
      `UPDATE ${table} SET password_hash = ?, auth_version = auth_version + 1, updated_at = UTC_TIMESTAMP() WHERE id = ? AND is_active = 1`,
      [passwordHash, reset.account_id]
    );
    if (!accountResult.affectedRows) {
      await connection.rollback();
      return response.status(400).json({ status: 'error', message: 'The reset link is invalid or has expired.' });
    }
    const [result] = await connection.execute(
      'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ? AND used_at IS NULL',
      [reset.id]
    );
    if (!result.affectedRows) {
      await connection.rollback();
      return response.status(400).json({ status: 'error', message: 'The reset link is invalid or has expired.' });
    }
    await connection.execute(
      `DELETE FROM password_reset_tokens WHERE ${idColumn} = ? AND id <> ?`,
      [reset.account_id, reset.id]
    );
    await connection.commit();
    response.json({ status: 'ok', message: 'Your password has been updated. Sign in with your new password.' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.post('/verify-email', recoveryLimiter, requireCsrf, async (request, response, next) => {
  const token = typeof requestBody(request).token === 'string' ? requestBody(request).token : '';
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return response.status(400).json({ status: 'error', message: 'The verification link is invalid or has expired.' });
  }
  const connection = await getConnectionPool().getConnection().catch(next);
  if (!connection) return;
  try {
    await connection.beginTransaction();
    const [tokens] = await connection.execute(
      'SELECT id, student_id FROM email_verification_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP() FOR UPDATE',
      [hashToken(token)]
    );
    const verification = tokens[0];
    if (!verification) {
      await connection.rollback();
      return response.status(400).json({ status: 'error', message: 'The verification link is invalid or has expired.' });
    }
    const [accountResult] = await connection.execute(
      'UPDATE students SET is_verified = 1, updated_at = UTC_TIMESTAMP() WHERE id = ? AND is_active = 1',
      [verification.student_id]
    );
    if (!accountResult.affectedRows) {
      await connection.rollback();
      return response.status(400).json({ status: 'error', message: 'The verification link is invalid or has expired.' });
    }
    const [result] = await connection.execute(
      'UPDATE email_verification_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ? AND used_at IS NULL',
      [verification.id]
    );
    if (!result.affectedRows) {
      await connection.rollback();
      return response.status(400).json({ status: 'error', message: 'The verification link is invalid or has expired.' });
    }
    await connection.commit();
    response.json({ status: 'ok', message: 'Email verified. You can now sign in.' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

router.post('/resend-verification', recoveryLimiter, requireCsrf, async (request, response, next) => {
  const email = normalizeEmail(requestBody(request).email);
  if (!validateEmail(email)) {
    return response.status(400).json({ status: 'error', message: 'Enter a valid email address.' });
  }
  try {
    if (!isEmailConfigured()) {
      return response.status(503).json({ status: 'error', message: 'Email verification is unavailable because email delivery is not configured.' });
    }
    const [rows] = await getConnectionPool().execute(
      'SELECT id, email FROM students WHERE email = ? AND is_active = 1 AND is_verified = 0 LIMIT 1',
      [email]
    );
    if (rows[0]) {
      const token = randomToken();
      const tokenHash = hashToken(token);
      const connection = await getConnectionPool().getConnection();
      try {
        await connection.beginTransaction();
        await connection.execute('DELETE FROM email_verification_tokens WHERE student_id = ? AND used_at IS NULL', [rows[0].id]);
        await connection.execute(
          'INSERT INTO email_verification_tokens (student_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? HOUR))',
          [rows[0].id, tokenHash, verificationLifetimeHours]
        );
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
      try {
        await sendVerificationEmail(email, token);
      } catch (error) {
        await getConnectionPool().execute('DELETE FROM email_verification_tokens WHERE token_hash = ?', [tokenHash]);
        console.error('Verification email delivery failed.');
        if (error.code && error.code.startsWith('MAIL_')) return handleError(response, error);
        response.status(202).json({ status: 'ok', message: verificationResponseMessage });
        return;
      }
    }
    response.status(202).json({ status: 'ok', message: verificationResponseMessage });
  } catch (error) {
    next(error);
  }
});

router.get('/student/profile', requireRole('student'), (request, response) => {
  response.set('Cache-Control', 'no-store');
  response.json({ status: 'ok', user: request.authUser });
});

router.get('/admin/profile', requireRole('admin'), (request, response) => {
  response.set('Cache-Control', 'no-store');
  response.json({ status: 'ok', user: request.authUser });
});

module.exports = { router, requireCsrf };
